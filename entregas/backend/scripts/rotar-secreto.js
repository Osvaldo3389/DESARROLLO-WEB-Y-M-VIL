// Rotación de una credencial INTERNA sin cortar el servicio (recuperación C5 de la E2 / E3).
//
//   node scripts/rotar-secreto.js <referencia> [--gracia 120] [--revocar-anterior] [--sin-recarga] [--json]
//
// Pasos (credencial de servicio a servicio, por ejemplo payments-orders-token: payments llama, orders verifica):
//   1. Genera un valor nuevo (32 bytes aleatorios) y lo escribe como versión NUEVA en el administrador de secretos
//      (Vault KV v2: value = nuevo, previous = valor anterior, previous_until = ahora + gracia). Vault numera la versión.
//   2. Recarga primero al VERIFICADOR (SIGHUP a fk-<verificador>): desde ahí acepta la nueva y, solo durante la gracia,
//      la anterior. Después recarga al LLAMADOR (SIGHUP a fk-<llamador>), que pasa a enviar la nueva.
//   3. Al vencer la gracia el verificador rechaza la anterior por sí solo. --revocar-anterior la retira de inmediato
//      (escribe otra versión sin "previous").
// Nunca imprime valores: solo referencia, versión y huella (8 primeros hex de SHA-256).
// Proveedor: SECRET_PROVIDER=vault (despliegue E3, Vault en http://127.0.0.1:8200 con secrets/vault/operador-token)
// o archivo (carpeta ./secrets). En ambos casos la copia de ./secrets queda al día (la usan las pruebas).
require("../shared/env");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");
const { ROTABLES } = require("../shared/mapa-secretos");
const { interpretar, huella } = require("../shared/secrets");

const args = process.argv.slice(2);
const ref = args.find((a) => !a.startsWith("--"));
const opcion = (n, def) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : def; };
const GRACIA = Number(opcion("--gracia", "120"));
const REVOCAR = args.includes("--revocar-anterior");
const SIN_RECARGA = args.includes("--sin-recarga");
const JSON_OUT = args.includes("--json");
const PROVEEDOR = opcion("--proveedor", process.env.ROTAR_PROVEEDOR || process.env.SECRET_PROVIDER || "file");
const ADDR = (process.env.VAULT_ADDR_OPERADOR || "http://127.0.0.1:8200").replace(/\/$/, "");
const DIR = path.resolve(process.env.SECRETS_DIR || path.join(__dirname, "..", "secrets"));
const PREFIJO_CONTENEDOR = process.env.CONTENEDOR_PREFIJO || "fk-";
const decir = (m) => { if (!JSON_OUT) console.log(m); };

if (!ref || !ROTABLES[ref]) {
  console.error(`Uso: node scripts/rotar-secreto.js <referencia> [--gracia 120] [--revocar-anterior]\nRotables: ${Object.keys(ROTABLES).join(", ")}`);
  process.exit(2);
}
const { llamador, verificador } = ROTABLES[ref];

// ---------- lectura/escritura según proveedor ----------
const tokenOperador = () => fs.readFileSync(path.join(DIR, "vault", "operador-token"), "utf8").trim();
async function vault(metodo, ruta, body) {
  const r = await fetch(`${ADDR}/v1/${ruta}`, { method: metodo, headers: { "X-Vault-Token": tokenOperador(), "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(8000) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`Vault ${metodo} ${ruta} -> ${r.status} ${j && j.errors ? j.errors.join("; ") : ""}`);
  return j;
}
async function leer() {
  if (PROVEEDOR === "vault") {
    const j = await vault("GET", `secret/data/fukusuke/${ref}`);
    const d = j.data.data;
    return { vigente: d.value, anterior: d.previous || null, anteriorHasta: d.previous_until || null, version: j.data.metadata.version };
  }
  return interpretar(fs.readFileSync(path.join(DIR, ref), "utf8"));
}
async function escribir(e) {
  let version = (e.version || 0) + 1;
  if (PROVEEDOR === "vault") {
    const data = { value: e.vigente };
    if (e.anterior) { data.previous = e.anterior; data.previous_until = e.anteriorHasta; }
    const j = await vault("POST", `secret/data/fukusuke/${ref}`, { data });
    version = j.data.version;
  }
  // copia local (fuente de Docker secrets en modo archivo; la usan también las pruebas)
  const contenido = e.anterior ? JSON.stringify({ vigente: e.vigente, anterior: e.anterior, anteriorHasta: e.anteriorHasta, version }) : e.vigente;
  const f = path.join(DIR, ref);
  // se reescribe EN EL MISMO archivo (mismo inodo) para que el bind mount de Docker secrets vea el cambio
  const fd = fs.openSync(f, "r+");
  fs.ftruncateSync(fd, 0);
  fs.writeSync(fd, contenido + "\n", 0);
  fs.closeSync(fd);
  return version;
}

function recargar(servicio) {
  if (SIN_RECARGA) return "omitida";
  try {
    execFileSync("docker", ["kill", "-s", "HUP", `${PREFIJO_CONTENEDOR}${servicio}`], { stdio: "pipe" });
    return "SIGHUP enviado";
  } catch {
    return "sin contenedor (se toma la nueva versión al vencer la caché, SECRETS_TTL_MS)";
  }
}
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const antes = await leer();
  const salida = { ref, proveedor: PROVEEDOR, llamador, verificador, inicio: new Date().toISOString() };
  if (REVOCAR) {
    if (!antes.anterior) decir(`${ref}: no tiene versión anterior vigente; nada que revocar`);
    salida.version = await escribir({ vigente: antes.vigente, version: antes.version });
    salida.huellaVigente = huella(antes.vigente);
    salida.huellaRevocada = antes.anterior ? huella(antes.anterior) : null;
    salida.recargaVerificador = recargar(verificador);
    decir(`[${new Date().toLocaleTimeString("es-CL", { hour12: false })}] ${ref}: versión anterior (huella ${salida.huellaRevocada}) REVOCADA -> v${salida.version}; ${verificador}: ${salida.recargaVerificador}`);
  } else {
    const nuevo = crypto.randomBytes(32).toString("base64url");
    const hasta = new Date(Date.now() + GRACIA * 1000).toISOString();
    salida.versionAnterior = antes.version;
    salida.huellaAnterior = huella(antes.vigente);
    salida.version = await escribir({ vigente: nuevo, anterior: antes.vigente, anteriorHasta: hasta, version: antes.version });
    salida.huellaNueva = huella(nuevo);
    salida.graciaHasta = hasta;
    decir(`[${new Date().toLocaleTimeString("es-CL", { hour12: false })}] ${ref} (${llamador} -> ${verificador}) rotado en ${PROVEEDOR}: ` +
      `v${antes.version || "-"} huella ${salida.huellaAnterior} -> v${salida.version} huella ${salida.huellaNueva}; la anterior se acepta hasta ${hasta} (${GRACIA} s)`);
    salida.recargaVerificador = recargar(verificador);
    decir(`  1) verificador ${verificador}: ${salida.recargaVerificador} (acepta nueva + anterior en gracia)`);
    await pausa(1500);
    salida.recargaLlamador = recargar(llamador);
    decir(`  2) llamador ${llamador}: ${salida.recargaLlamador} (desde ahora envía la nueva)`);
  }
  salida.fin = new Date().toISOString();
  if (JSON_OUT) console.log(JSON.stringify(salida));
})().catch((e) => { console.error("ERROR:", e.message); process.exit(1); });
