// Escáner de secretos (recuperación C5 / prueba PR21). Busca los VALORES reales de secrets/ (incluidas las versiones
// anteriores que dejó una rotación y las credenciales de Vault) y patrones de claves en:
//   1. archivos versionados (git ls-files)           2. TODO el historial git (git log -p --all)
//   3. logs de los contenedores fk-* y la auditoría de Vault        4. el contenido de la imagen (dentro de fk-orders)
//   5. carpetas de evidencias y resultados de pruebas
// Nunca imprime un valor: solo la referencia del secreto y dónde apareció.
//   node scripts/escanear-secretos.js [--sin-docker] [--extra <carpeta>]
require("../shared/env");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const D = require("../tests/e3/lib/docker");
const { interpretar } = require("../shared/secrets");

const RAIZ = path.join(__dirname, "..");
const SECRETS = path.resolve(process.env.SECRETS_DIR || path.join(RAIZ, "secrets"));
const PATRONES = [
  ["clave privada PEM", /-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/],
  ["API key de Resend", /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{8,}/],
  ["token de GitHub", /\bgh[pousr]_[A-Za-z0-9]{30,}/],
  ["clave de AWS", /\bAKIA[0-9A-Z]{16}\b/],
  ["token de Vault", /\bhvs\.[A-Za-z0-9_-]{20,}/],
];

// Valores a buscar: cada archivo de secrets/ (vigente y anterior) y secrets/vault/*. En las claves PEM se busca una
// línea interior (64 caracteres base64), que identifica la clave sin depender de los saltos de línea.
function agujas() {
  const lista = [];
  const agregar = (ref, v) => {
    if (!v) return;
    if (/-----BEGIN/.test(v)) {
      const interior = v.split(/\r?\n/).filter((l) => /^[A-Za-z0-9+/=]{60,}$/.test(l));
      if (interior[2]) lista.push({ ref, valor: interior[2] });
      return;
    }
    if (v.length >= 12) lista.push({ ref, valor: v });
  };
  const leerDir = (dir, prefijo = "") => {
    if (!fs.existsSync(dir)) return;
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (fs.statSync(p).isDirectory()) { leerDir(p, `${prefijo}${f}/`); continue; }
      const texto = fs.readFileSync(p, "utf8");
      if (f === "operador.json") { try { const j = JSON.parse(texto); agregar(`${prefijo}${f}:unseal_key`, j.unseal_key); agregar(`${prefijo}${f}:root_token`, j.root_token); } catch { /* */ } continue; }
      const e = interpretar(texto);
      agregar(`${prefijo}${f}`, e.vigente);
      if (e.anterior) agregar(`${prefijo}${f} (versión anterior)`, e.anterior);
    }
  };
  leerDir(SECRETS);
  return lista;
}

function buscar(fuente, texto, lista, hallazgos, conPatrones = true) {
  for (const a of lista) if (texto.includes(a.valor)) hallazgos.push({ fuente, tipo: "valor", ref: a.ref });
  if (conPatrones) for (const [nombre, re] of PATRONES) { const m = re.exec(texto); if (m) hallazgos.push({ fuente, tipo: "patrón", ref: nombre }); }
}

function git(args) {
  const r = spawnSync("git", args, { cwd: RAIZ, encoding: "utf8", maxBuffer: 1024 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : null;
}

async function ejecutar({ docker = true, extra = [] } = {}) {
  const lista = agujas();
  const inf = { inicio: new Date().toISOString(), valoresBuscados: lista.length, referencias: [...new Set(lista.map((a) => a.ref))].length, fuentes: [] };
  // 1. archivos versionados (en todo el repositorio, no solo backend)
  const raizGit = (git(["rev-parse", "--show-toplevel"]) || RAIZ).trim();
  const versionados = (git(["-C", raizGit, "ls-files", "-z"]) || "").split("\0").filter(Boolean);
  const h1 = [];
  for (const f of versionados) {
    const p = path.join(raizGit, f);
    let st; try { st = fs.statSync(p); } catch { continue; }
    if (!st.isFile() || st.size > 20 * 1024 * 1024) continue;
    const buf = fs.readFileSync(p);
    if (buf.includes(0)) { buscar(`git:${f}`, buf.toString("latin1"), lista, h1, false); continue; } // binario: solo valores
    buscar(`git:${f}`, buf.toString("utf8"), lista, h1, !/\.(md|docx?)$/i.test(f) && !/escanear-secretos\.js$/.test(f));
  }
  inf.fuentes.push({ fuente: "archivos versionados", revisados: versionados.length, hallazgos: h1 });
  // 2. historial completo
  const historia = git(["-C", raizGit, "log", "-p", "--all", "--no-color", "--text"]) || "";
  const h2 = [];
  buscar("historial git", historia, lista, h2, false);
  const commits = (git(["-C", raizGit, "rev-list", "--all", "--count"]) || "").trim();
  inf.fuentes.push({ fuente: "historial git (git log -p --all)", revisados: `${commits} commits, ${historia.length} bytes`, hallazgos: h2 });
  // 3-4. contenedores
  if (docker && D.disponible()) {
    const nombres = D.docker(["ps", "-a", "--filter", "name=fk-", "--format", "{{.Names}}"], { permitirFallo: true }).stdout.split(/\r?\n/).filter(Boolean);
    const h3 = [];
    let bytes = 0;
    for (const n of nombres) {
      const t = D.docker(["logs", n], { permitirFallo: true, timeout: 120000 }).salida;
      bytes += t.length;
      buscar(`docker logs ${n}`, t, lista, h3, true);
    }
    const audit = D.docker(["exec", D.c("vault"), "cat", "/vault/logs/audit.log"], { permitirFallo: true, timeout: 120000 });
    if (audit.ok) { bytes += audit.stdout.length; buscar("auditoría de Vault", audit.stdout, lista, h3, false); }
    inf.fuentes.push({ fuente: `logs de ${nombres.length} contenedores${audit.ok ? " + auditoría de Vault" : ""}`, revisados: `${bytes} bytes`, hallazgos: h3 });
    const h4 = [];
    const valores = lista.map((a) => a.valor).join("\n");
    const img = D.docker(["exec", "-i", D.c("orders"), "sh", "-c", "test -d /app/secrets && echo CARPETA_SECRETS; grep -rlF -f /dev/stdin /app --exclude-dir=node_modules 2>/dev/null | head -20"], { input: valores + "\n", permitirFallo: true });
    if (/CARPETA_SECRETS/.test(img.stdout)) h4.push({ fuente: "imagen fukusuke/backend", tipo: "carpeta", ref: "/app/secrets existe" });
    img.stdout.split(/\r?\n/).filter((l) => l.startsWith("/")).forEach((f) => h4.push({ fuente: `imagen:${f}`, tipo: "valor", ref: "algún valor de secrets/" }));
    inf.fuentes.push({ fuente: "contenido de la imagen (dentro de fk-orders, sin node_modules)", revisados: img.ok || img.stdout !== "" ? "/app" : `no disponible (${img.salida.slice(0, 80)})`, hallazgos: h4 });
  }
  // 5. evidencias y resultados (lo que se entrega)
  for (const dir of [path.join(RAIZ, "evidencias"), path.join(RAIZ, "tests", "resultados"), ...extra]) {
    if (!fs.existsSync(dir)) continue;
    const h5 = [];
    let n = 0;
    const recorrer = (d) => {
      for (const f of fs.readdirSync(d)) {
        const p = path.join(d, f);
        const st = fs.statSync(p);
        if (st.isDirectory()) { recorrer(p); continue; }
        if (st.size > 30 * 1024 * 1024) continue;
        n += 1;
        const buf = fs.readFileSync(p);
        buscar(`${path.relative(RAIZ, p)}`, buf.includes(0) ? buf.toString("latin1") : buf.toString("utf8"), lista, h5, !buf.includes(0));
      }
    };
    recorrer(dir);
    inf.fuentes.push({ fuente: `carpeta ${path.relative(RAIZ, dir) || dir}`, revisados: `${n} archivos`, hallazgos: h5 });
  }
  inf.hallazgos = inf.fuentes.reduce((a, f) => a + f.hallazgos.length, 0);
  inf.ok = inf.hallazgos === 0;
  inf.fin = new Date().toISOString();
  return inf;
}

function markdown(inf) {
  return [`# Escaneo de secretos`, "", `${inf.valoresBuscados} valores de ${inf.referencias} referencias de secrets/ (vigentes, anteriores y credenciales de Vault) + patrones de claves. **${inf.ok ? "Sin hallazgos" : `${inf.hallazgos} hallazgo(s)`}**.`, "",
    "| Fuente | Revisado | Hallazgos |", "|---|---|---|", ...inf.fuentes.map((f) => `| ${f.fuente} | ${f.revisados} | ${f.hallazgos.length ? f.hallazgos.map((h) => `${h.fuente} (${h.tipo}: ${h.ref})`).join("; ") : "0"} |`)].join("\n");
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--extra");
  ejecutar({ docker: !args.includes("--sin-docker"), extra: i >= 0 ? [path.resolve(args[i + 1])] : [] }).then((inf) => {
    const dir = path.join(RAIZ, "evidencias", "C5", new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19));
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "escaneo-secretos.json"), JSON.stringify(inf, null, 2));
    fs.writeFileSync(path.join(dir, "escaneo-secretos.md"), markdown(inf));
    console.log(markdown(inf));
    process.exit(inf.ok ? 0 : 1);
  }).catch((e) => { console.error("ERROR:", e.message); process.exit(1); });
}

module.exports = { ejecutar, markdown };
