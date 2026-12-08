// Verificación de MÍNIMO PRIVILEGIO del despliegue E3 (recuperación C5 / prueba PR20). Corre en el equipo del operador.
//
//   node scripts/verificar-minimo-privilegio.js        (o e3-minimo-privilegio.bat)
//
//  1. Vault: cada servicio entra con SU AppRole y lee SUS referencias (200); una referencia de otro servicio → 403;
//     escribir en su propia referencia → 403 (solo lectura).
//  2. Contenedores: en /run/secrets cada servicio tiene solo su role-id y secret-id de Vault (ningún secreto de la
//     aplicación en archivos) y ninguna variable de entorno con contraseñas o tokens.
//  3. MySQL: cada usuario fk_<servicio> tiene permisos solo en su esquema y no puede leer el de otro.
//  4. MongoDB: analytics_svc no lee fk_auditoria y audit_svc no lee fk_analytics.
//  5. Red: el contenedor del frontend no resuelve ni alcanza a los servicios internos; puertos publicados.
// Resultado: objeto con cada comprobación (ok/esperado/observado) y evidencias/C5/<fecha>/minimo-privilegio.{json,md}.
require("../shared/env");
const fs = require("fs");
const path = require("path");
const D = require("../tests/e3/lib/docker");
const { SERVICIOS, SOLO_ARRANQUE } = require("../shared/mapa-secretos");
const { interpretar } = require("../shared/secrets");

const RAIZ = path.join(__dirname, "..");
const SECRETS = path.resolve(process.env.SECRETS_DIR || path.join(RAIZ, "secrets"));
const VAULT = (process.env.VAULT_ADDR_OPERADOR || "http://127.0.0.1:8200").replace(/\/$/, "");
const leer = (f) => fs.readFileSync(f, "utf8").trim();
const MYSQL_SVC = ["auth", "inventory", "orders", "clients", "payments"];

async function vault() {
  const filas = [];
  for (const s of Object.keys(SERVICIOS)) {
    const propias = SERVICIOS[s].filter((r) => !SOLO_ARRANQUE(r));
    const ajenas = [...new Set(Object.values(SERVICIOS).flat())].filter((r) => !SOLO_ARRANQUE(r) && !SERVICIOS[s].includes(r));
    let token = null;
    try {
      const r = await fetch(`${VAULT}/v1/auth/approle/login`, { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(5000),
        body: JSON.stringify({ role_id: leer(path.join(SECRETS, "vault", `${s}-role-id`)), secret_id: leer(path.join(SECRETS, "vault", `${s}-secret-id`)) }) });
      const j = await r.json();
      token = j.auth && j.auth.client_token;
      if (!token) throw new Error(`login ${r.status}`);
    } catch (e) { filas.push({ servicio: s, ok: false, observado: `no pudo iniciar sesión AppRole: ${e.message}` }); continue; }
    const get = async (ref) => (await fetch(`${VAULT}/v1/secret/data/fukusuke/${ref}`, { headers: { "X-Vault-Token": token }, signal: AbortSignal.timeout(5000) })).status;
    const propiasR = {};
    for (const ref of propias) propiasR[ref] = await get(ref);
    const muestraAjenas = ajenas.filter((r) => /jwt-private|rut-encryption|webhook|gw-orders|payments-orders|db-payments|mongo-audit|audit-ip/.test(r)).slice(0, 4);
    const ajenasR = {};
    for (const ref of muestraAjenas) ajenasR[ref] = await get(ref);
    const escribir = (await fetch(`${VAULT}/v1/secret/data/fukusuke/${propias[0]}`, { method: "POST", headers: { "X-Vault-Token": token, "Content-Type": "application/json" },
      body: JSON.stringify({ data: { value: "intento-de-escritura" } }), signal: AbortSignal.timeout(5000) })).status;
    await fetch(`${VAULT}/v1/auth/token/revoke-self`, { method: "POST", headers: { "X-Vault-Token": token } }).catch(() => {});
    // resend-api-key es opcional (solo si se configuró Resend): 404 = no existe, no es falta de permiso
    const okPropias = Object.entries(propiasR).every(([ref, st]) => st === 200 || (ref === "resend-api-key" && st === 404));
    const okAjenas = Object.values(ajenasR).every((st) => st === 403);
    filas.push({ servicio: s, ok: okPropias && okAjenas && escribir === 403, propias: propiasR, ajenas: ajenasR, escribirPropia: escribir,
      observado: `propias ${Object.values(propiasR).filter((x) => x === 200).length}/${propias.length} → 200; ajenas ${Object.entries(ajenasR).map(([k, v]) => `${k}=${v}`).join(", ")}; escribir ${escribir}` });
  }
  return filas;
}

function contenedores() {
  const filas = [];
  for (const s of Object.keys(SERVICIOS)) {
    const ls = D.docker(["exec", D.c(s), "ls", "-1", "/run/secrets"], { permitirFallo: true });
    const archivos = ls.ok ? ls.stdout.split(/\r?\n/).filter(Boolean).sort() : [];
    const env = D.docker(["inspect", "-f", "{{range .Config.Env}}{{println .}}{{end}}", D.c(s)], { permitirFallo: true }).stdout.split(/\r?\n/).filter(Boolean);
    const sospechosas = env.filter((e) => /(PASSWORD|PASS|TOKEN|SECRET|KEY)=/i.test(e) && !/_FILE=|SECRET_PROVIDER=|SECRETS_TTL_MS=|SECRETS_DIR=/i.test(e)).map((e) => e.split("=")[0]);
    const ok = ls.ok && archivos.join(",") === "vault-role-id,vault-secret-id" && sospechosas.length === 0;
    filas.push({ servicio: s, ok, archivos, variablesSospechosas: sospechosas, observado: ls.ok ? `/run/secrets: ${archivos.join(", ") || "(vacío)"}; variables con credenciales: ${sospechosas.join(", ") || "ninguna"}` : `no se pudo inspeccionar: ${ls.salida.slice(0, 120)}` });
  }
  return filas;
}

function mysql() {
  const filas = [];
  for (const s of MYSQL_SVC) {
    const grants = D.docker(["exec", "-i", D.c("mysql"), "sh", "-c", `MYSQL_PWD="$(cat /run/secrets/db-root)" mysql -uroot -N -B -e "SHOW GRANTS FOR 'fk_${s}'@'%'"`], { permitirFallo: true }).stdout.trim();
    const otro = MYSQL_SVC[(MYSQL_SVC.indexOf(s) + 1) % MYSQL_SVC.length];
    const pwd = interpretar(fs.readFileSync(path.join(SECRETS, `db-${s}`), "utf8")).vigente;
    const cruzado = D.docker(["exec", "-i", D.c("mysql"), "sh", "-c", `read P; MYSQL_PWD="$P" mysql -ufk_${s} -N -B -e "SELECT COUNT(*) FROM fk_${otro}.${otro === "auth" ? "cuentas" : otro === "inventory" ? "productos" : otro === "orders" ? "pedidos" : otro === "clients" ? "clientes" : "pagos"}" 2>&1`],
      { input: pwd + "\n", permitirFallo: true }).salida.trim().replace(/^mysql: \[Warning\].*\n?/m, "");
    const soloPropio = grants.split(/\r?\n/).filter((g) => /GRANT/.test(g) && !/USAGE/.test(g)).every((g) => g.includes(`\`fk_${s}\`.*`));
    const ok = soloPropio && /denied/i.test(cruzado);
    const linea = cruzado.split(/\r?\n/).find((l) => /ERROR|denied/i.test(l)) || cruzado.split(/\r?\n/)[0];
    filas.push({ servicio: s, ok, grants: grants.split(/\r?\n/), cruzado: { esquema: `fk_${otro}`, respuesta: linea }, observado: `permisos solo en fk_${s}: ${soloPropio}; SELECT en fk_${otro}: ${linea.slice(0, 110)}` });
  }
  return filas;
}

function mongo() {
  const filas = [];
  for (const [svc, propia, ajena] of [["analytics", "fk_analytics", "fk_auditoria"], ["audit", "fk_auditoria", "fk_analytics"]]) {
    const pwd = interpretar(fs.readFileSync(path.join(SECRETS, `mongo-${svc}`), "utf8")).vigente;
    const js = `try { db.getSiblingDB("${propia}").eventos.findOne(); print("PROPIA:permitido") } catch (e) { print("PROPIA:" + e.codeName) }
try { db.getSiblingDB("${ajena}").eventos.findOne(); print("AJENA:permitido") } catch (e) { print("AJENA:" + e.codeName) }`;
    const r = D.docker(["exec", "-i", D.c("mongo"), "sh", "-c", `read P; mongosh --quiet -u ${svc}_svc -p "$P" --authenticationDatabase ${propia} --eval '${js.replace(/'/g, "\"")}'`], { input: pwd + "\n", permitirFallo: true }).salida;
    const propiaR = (/PROPIA:(\w+)/.exec(r) || [])[1];
    const ajenaR = (/AJENA:(\w+)/.exec(r) || [])[1];
    filas.push({ servicio: `${svc}_svc`, ok: propiaR === "permitido" && ajenaR === "Unauthorized", observado: `${propia}: ${propiaR || "?"}; ${ajena}: ${ajenaR || r.slice(0, 120)}` });
  }
  return filas;
}

function red() {
  const sonda = D.docker(["exec", D.c("frontend"), "php", "-r", 'foreach (["orders:8082","payments:8084","mysql:3306","vault:8200"] as $h) { $c = @fsockopen(explode(":",$h)[0], (int)explode(":",$h)[1], $e, $s, 2); echo $h, "=", $c ? "ALCANZABLE" : "SIN ACCESO", "\\n"; }'], { permitirFallo: true }).stdout.trim();
  const puertos = D.docker(["ps", "--filter", "name=fk-", "--format", "{{.Names}}\t{{.Ports}}"], { permitirFallo: true }).stdout.trim();
  const publicos = puertos.split(/\r?\n/).filter((l) => /->/.test(l)).map((l) => l.split("\t")[0]);
  const permitidos = ["fk-frontend", "fk-gateway", "fk-servipag", "fk-correo", "fk-vault"];
  return [
    { servicio: "fk-frontend → internos", ok: sonda && !/ALCANZABLE/.test(sonda), observado: sonda.replace(/\n/g, "; ") },
    { servicio: "puertos publicados", ok: publicos.every((p) => permitidos.includes(p)) && !/fk-vault\t.*0\.0\.0\.0:8200/.test(puertos), observado: puertos.replace(/\t/g, " ").replace(/\n/g, "; ") },
  ];
}

async function ejecutar() {
  const inf = { inicio: new Date().toISOString(), vault: await vault(), contenedores: contenedores(), mysql: mysql(), mongo: mongo(), red: red() };
  inf.ok = ["vault", "contenedores", "mysql", "mongo", "red"].every((k) => inf[k].length && inf[k].every((f) => f.ok));
  inf.fin = new Date().toISOString();
  return inf;
}

function markdown(inf) {
  const tabla = (titulo, filas) => [`## ${titulo}`, "", "| Sujeto | Resultado | Observado |", "|---|---|---|", ...filas.map((f) => `| ${f.servicio} | ${f.ok ? "✔" : "✘"} | ${String(f.observado).replace(/\|/g, "/")} |`), ""];
  return [`# Verificación de mínimo privilegio`, "", `Inicio ${inf.inicio} · fin ${inf.fin} · **${inf.ok ? "APROBADA" : "FALLIDA"}**`, "",
    ...tabla("1. Vault: AppRole por servicio", inf.vault), ...tabla("2. Contenedores: /run/secrets y variables de entorno", inf.contenedores),
    ...tabla("3. MySQL: un usuario por esquema", inf.mysql), ...tabla("4. MongoDB: un usuario por base", inf.mongo), ...tabla("5. Red", inf.red)].join("\n");
}

if (require.main === module) {
  ejecutar().then((inf) => {
    const dir = path.join(RAIZ, "evidencias", "C5", new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19));
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "minimo-privilegio.json"), JSON.stringify(inf, null, 2));
    fs.writeFileSync(path.join(dir, "minimo-privilegio.md"), markdown(inf));
    console.log(markdown(inf));
    process.exit(inf.ok ? 0 : 1);
  }).catch((e) => { console.error("ERROR:", e.message); process.exit(1); });
}

module.exports = { ejecutar, markdown };
