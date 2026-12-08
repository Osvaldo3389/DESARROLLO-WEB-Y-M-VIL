// Acceso a los contenedores del despliegue E3 para recoger evidencias que la pantalla no muestra:
// logs por identificador de correlación, consultas de persistencia en MySQL/MongoDB, detener/iniciar dependencias.
// Las contraseñas de las bases NO pasan por el equipo: se leen dentro del contenedor desde /run/secrets.
const { execFileSync, spawnSync } = require("child_process");

const PREFIJO = process.env.CONTENEDOR_PREFIJO || "fk-";
const c = (servicio) => (servicio.startsWith(PREFIJO) ? servicio : `${PREFIJO}${servicio}`);

function docker(args, { input, timeout = 60000, permitirFallo = false } = {}) {
  const r = spawnSync("docker", args, { input, encoding: "utf8", timeout, maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0 && !permitirFallo) throw new Error(`docker ${args.slice(0, 3).join(" ")} falló: ${(r.stderr || r.error || "").toString().trim().slice(0, 300)}`);
  return { ok: r.status === 0, salida: (r.stdout || "") + (r.stderr || ""), stdout: r.stdout || "", stderr: r.stderr || "" };
}

// Logs de un contenedor desde una fecha (ISO); si se da cid, solo las líneas de esa solicitud (cid=<8 primeros>)
function logs(servicio, desde, cid) {
  const args = ["logs", c(servicio)];
  if (desde) args.splice(1, 0, "--since", desde);
  const r = docker(args, { permitirFallo: true });
  const lineas = r.salida.split(/\r?\n/).filter(Boolean);
  if (!cid) return lineas;
  const corto = String(cid).slice(0, 8);
  return lineas.filter((l) => l.includes(`cid=${corto}`) || l.includes(cid));
}

// Junta en un texto las líneas de varios contenedores para un mismo cid (cadena gateway → servicio → BD)
function traza(servicios, desde, cid) {
  const partes = [];
  for (const s of servicios) {
    const l = logs(s, desde, cid);
    partes.push(`===== ${c(s)} (${l.length} línea(s) con cid=${String(cid).slice(0, 8)}) =====`, ...l, "");
  }
  return partes.join("\n");
}

// Consulta de persistencia en MySQL (tabla legible). Se ejecuta como root dentro de fk-mysql leyendo su Docker secret.
function sql(consulta) {
  const r = docker(["exec", "-i", c("mysql"), "sh", "-c", 'MYSQL_PWD="$(cat /run/secrets/db-root)" mysql -uroot --default-character-set=utf8mb4 -t'], { input: consulta, permitirFallo: true });
  return `mysql> ${consulta.trim()}\n${r.salida.replace(/^mysql: \[Warning\].*\n?/m, "")}`;
}
// Valor escalar (primera columna de la primera fila)
function sqlValor(consulta) {
  const r = docker(["exec", "-i", c("mysql"), "sh", "-c", 'MYSQL_PWD="$(cat /run/secrets/db-root)" mysql -uroot --default-character-set=utf8mb4 -N -B'], { input: consulta, permitirFallo: true });
  return r.stdout.split(/\r?\n/)[0];
}

// Consulta a MongoDB con la cuenta administradora DENTRO del contenedor fk-mongo (secreto del contenedor)
function mongo(js) {
  const r = docker(["exec", "-i", c("mongo"), "sh", "-c", 'mongosh --quiet -u fk_admin -p "$(cat /run/secrets/mongo-root)" --authenticationDatabase admin'], { input: js, permitirFallo: true });
  return `mongosh> ${js.trim()}\n${r.salida}`;
}

function detener(servicio) { return docker(["stop", "-t", "5", c(servicio)]).ok; }
function iniciar(servicio) { return docker(["start", c(servicio)]).ok; }
function salud(servicio) { return docker(["inspect", "-f", "{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}", c(servicio)], { permitirFallo: true }).stdout.trim(); }
async function esperarSalud(servicio, ms = 60000) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    const s = salud(servicio);
    if (s === "healthy" || s === "running") return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}
// Ejecuta la sonda dentro de un contenedor de la red interna; la credencial entra por stdin (no queda en comandos ni logs)
function sonda(servicio, url, credencial, { metodo = "GET", cid } = {}) {
  const r = docker(["exec", "-i", c(servicio), "node", "scripts/sonda-credencial.js", url, metodo, cid || `sonda-${Date.now()}`], { input: credencial || "", permitirFallo: true });
  try { return JSON.parse(r.stdout.trim().split(/\r?\n/).pop()); } catch { return { status: -1, salida: r.salida.slice(0, 300) }; }
}
function disponible() { return docker(["version", "--format", "{{.Server.Version}}"], { permitirFallo: true }).ok; }
function version() { return docker(["version", "--format", "Docker {{.Server.Version}} ({{.Server.Os}}/{{.Server.Arch}})"], { permitirFallo: true }).stdout.trim(); }

module.exports = { docker, c, logs, traza, sql, sqlValor, mongo, detener, iniciar, salud, esperarSalud, sonda, disponible, version, execFileSync };
