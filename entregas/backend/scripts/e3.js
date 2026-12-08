// Operación del despliegue E3 (lo usan los .bat e3-*.bat; funciona igual en Windows, macOS y Linux).
//
//   node scripts/e3.js desplegar        secretos de desarrollo, Vault en modo servidor (inicializar/deshacer sellado,
//                                      AppRoles), build y arranque de todos los contenedores; espera la salud
//   node scripts/e3.js restaurar        estado inicial de DATOS (borra los volúmenes de MySQL y MongoDB y vuelve a
//                                      cargar la carta y las cuentas del local); Vault y sus versiones se conservan
//   node scripts/e3.js probar [RUNxx] [--solo PR01,PR04]   protocolo de validación con evidencias (Playwright)
//   node scripts/e3.js rotacion | privilegios | escanear  pruebas de secretos (C5) por separado
//   node scripts/e3.js estado | detener [borrar]
// Todo lo que se muestra queda también en .run/e3.log.
require("../shared/env");
const fs = require("fs");
const path = require("path");
const { spawnSync, spawn } = require("child_process");
const { SERVICIOS } = require("../shared/mapa-secretos");

const RAIZ = path.join(__dirname, "..");
const COMPOSE = ["compose", "-f", "docker-compose.e3.yml"];
const PROYECTO = "fukusuke-e3";
fs.mkdirSync(path.join(RAIZ, ".run"), { recursive: true });
const LOG = fs.createWriteStream(path.join(RAIZ, ".run", "e3.log"), { flags: "a" });
const decir = (m) => { console.log(m); LOG.write(m + "\n"); };
const ENV = { ...process.env, SECRET_PROVIDER: "vault", ROTAR_PROVEEDOR: "vault", VAULT_ADDR_OPERADOR: "http://127.0.0.1:8200", CONTENEDOR_PREFIJO: "fk-" };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// Ejecuta un comando mostrando su salida en pantalla y en el log
function correr(cmd, args, { permitirFallo = false, env = ENV } = {}) {
  return new Promise((resolve, reject) => {
    decir(`> ${cmd} ${args.join(" ")}`);
    const p = spawn(cmd, args, { cwd: RAIZ, env, shell: process.platform === "win32" && (cmd === "npx" || cmd.endsWith(".cmd")) });
    const pasar = (d) => { process.stdout.write(d); LOG.write(d); };
    p.stdout.on("data", pasar);
    p.stderr.on("data", pasar);
    p.on("error", (e) => (permitirFallo ? resolve(1) : reject(e)));
    p.on("close", (code) => (code === 0 || permitirFallo ? resolve(code) : reject(new Error(`${cmd} ${args.slice(0, 4).join(" ")} terminó con código ${code}`))));
  });
}
const salida = (cmd, args) => { const r = spawnSync(cmd, args, { cwd: RAIZ, encoding: "utf8", env: ENV }); return r.status === 0 ? r.stdout.trim() : ""; };

async function preparar() {
  if (!fs.existsSync(path.join(RAIZ, "node_modules", "express"))) await correr(process.platform === "win32" ? "npm.cmd" : "npm", ["install"]);
  await correr(process.execPath, ["scripts/gen-secrets.js"]); // no pisa los existentes
  // credenciales AppRole: el archivo debe existir antes de crear los contenedores (Vault lo completa al iniciar)
  const dv = path.join(RAIZ, "secrets", "vault");
  fs.mkdirSync(dv, { recursive: true });
  for (const s of Object.keys(SERVICIOS)) for (const t of ["role-id", "secret-id"]) {
    const f = path.join(dv, `${s}-${t}`);
    if (!fs.existsSync(f)) fs.writeFileSync(f, "pendiente\n", { mode: 0o600 });
  }
}

async function esperarSalud(ms = 240000) {
  const fin = Date.now() + ms;
  let ultimo = "";
  while (Date.now() < fin) {
    const lineas = salida("docker", ["ps", "-a", "--filter", `label=com.docker.compose.project=${PROYECTO}`, "--format", "{{.Names}}|{{.Status}}"]).split(/\r?\n/).filter(Boolean);
    const pend = lineas.filter((l) => !/fk-db-init/.test(l) && !/\(healthy\)|^fk-(frontend|servipag|correo)\|Up/.test(l));
    const db = lineas.find((l) => /fk-db-init/.test(l));
    if (db && /Exited \((?!0)/.test(db)) throw new Error(`db-init falló: ${db}. Revisa: docker logs fk-db-init`);
    const resumen = `${lineas.length - pend.length}/${lineas.length} listos`;
    if (resumen !== ultimo) { decir(`  ${resumen}${pend.length ? ` (esperando: ${pend.map((l) => l.split("|")[0]).join(", ")})` : ""}`); ultimo = resumen; }
    if (lineas.length >= 15 && pend.length === 0) return true;
    await esperar(3000);
  }
  throw new Error("los contenedores no quedaron sanos a tiempo; revisa docker ps y los logs (e3-logs.bat)");
}

async function desplegar() {
  decir(`\n=== Despliegue E3 (${new Date().toLocaleString("es-CL")}) ===`);
  await preparar();
  // libera nombres y puertos de la demo modular (fk-*) y del despliegue de la E2 (443, 8090, 8025)
  // (--profile "*": también los contenedores de los perfiles productos/cuentas/pedidos de la demo)
  await correr("docker", ["compose", "-f", "docker-compose.demo.yml", "--profile", "*", "down", "--remove-orphans"], { permitirFallo: true });
  await correr("docker", ["compose", "-f", "docker-compose.yml", "--profile", "*", "down", "--remove-orphans"], { permitirFallo: true });
  const restos = salida("docker", ["ps", "-a", "--filter", "label=com.docker.compose.project=fukusuke-demo", "-q"]).split(/\s+/).filter(Boolean);
  if (restos.length) await correr("docker", ["rm", "-f", ...restos], { permitirFallo: true });
  await correr("docker", [...COMPOSE, "up", "-d", "vault", "mysql", "mongo"]);
  await correr(process.execPath, ["scripts/vault-servidor.js", "iniciar"]);
  await correr("docker", [...COMPOSE, "up", "-d", "--build"]);
  await esperarSalud();
  await correr(process.execPath, ["scripts/vault-servidor.js", "estado"], { permitirFallo: true });
  decir("\nListo. Página: http://localhost:8080 · API Gateway: http://localhost:8000 · Servipag (sandbox): http://localhost:8090 · Correo de prueba: http://localhost:8025");
  decir("Cuentas: npm run cuentas (o CUENTAS.txt). Pruebas: e3-probar.bat RUN01 · Rotación (C5): e3-rotacion.bat");
}

async function restaurar() {
  decir(`\n=== Restaurar estado inicial de datos (${new Date().toLocaleString("es-CL")}) ===`);
  await correr("docker", [...COMPOSE, "down"], { permitirFallo: true }); // sin -v: el volumen de Vault se conserva
  for (const v of ["e3-mysql-data", "e3-mongo-data"]) await correr("docker", ["volume", "rm", "-f", `${PROYECTO}_${v}`], { permitirFallo: true });
  await desplegar();
}

async function probar(args) {
  let pw = null;
  try { pw = require("playwright"); } catch { pw = null; }
  if (!pw) { await correr(process.platform === "win32" ? "npm.cmd" : "npm", ["install"]); pw = require("playwright"); }
  if (!fs.existsSync(pw.chromium.executablePath())) await correr("npx", ["playwright", "install", "chromium"]);
  await correr(process.execPath, ["tests/e3/ejecutar.js", ...(args[0] && /^RUN\d+$/i.test(args[0]) ? ["--run", args[0]] : []), ...args.filter((a) => !/^RUN\d+$/i.test(a))], { permitirFallo: true });
}

async function detener(args) {
  await correr("docker", [...COMPOSE, "down", ...(args.includes("borrar") ? ["-v"] : [])], { permitirFallo: true });
  if (args.includes("borrar")) { fs.rmSync(path.join(RAIZ, "secrets", "vault", "operador.json"), { force: true }); fs.rmSync(path.join(RAIZ, "secrets", "vault", "operador-token"), { force: true }); }
}

const [accion = "desplegar", ...resto] = process.argv.slice(2);
const ACCIONES = {
  desplegar, restaurar, probar: () => probar(resto), detener: () => detener(resto),
  rotacion: () => correr(process.execPath, ["scripts/prueba-rotacion.js", ...resto], { permitirFallo: true }),
  privilegios: () => correr(process.execPath, ["scripts/verificar-minimo-privilegio.js"], { permitirFallo: true }),
  escanear: () => correr(process.execPath, ["scripts/escanear-secretos.js"], { permitirFallo: true }),
  estado: async () => { await correr("docker", ["ps", "--filter", `label=com.docker.compose.project=${PROYECTO}`, "--format", "table {{.Names}}\t{{.Status}}\t{{.Ports}}"], { permitirFallo: true }); await correr(process.execPath, ["scripts/vault-servidor.js", "estado"], { permitirFallo: true }); },
};
if (!ACCIONES[accion]) { console.error(`Acción desconocida: ${accion}. Usa: ${Object.keys(ACCIONES).join(" | ")}`); process.exit(2); }
ACCIONES[accion]().then(() => { LOG.end(); }).catch((e) => { decir(`\nERROR: ${e.message}`); LOG.end(); process.exitCode = 1; });
