// Ejecutor del protocolo de validación E3. Corre en el equipo del operador contra el despliegue docker-compose.e3.yml.
//
//   node tests/e3/ejecutar.js --run RUN02 [--solo PR01,PR04] [--viewports escritorio,movil] [--ejecutor "Nombre"]
//   (e3-probar.bat RUN02)
//
// Cada ejecución queda en evidencias/<RUN>/: registro.md (ficha de la ejecución y de cada prueba), resultados.json,
// indice.csv (evidencias numeradas <RUN>-E001… con su prueba, tipo, archivo y vínculo) y una carpeta por prueba.
// Estados: aprobada, fallida (el sistema no cumple el criterio), bloqueada (no se pudo ejecutar: falta una condición
// previa o el script falló) y no ejecutada. El resultado observado se registra antes de interpretarlo.
require("../../shared/env");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const A = require("./lib/api");
const D = require("./lib/docker");
const UI = require("./lib/ui");
const { Ejecucion } = require("./lib/evidencia");
const { Bloqueo, secreto, esperar } = require("./lib/comun");
const PROTO = require("./protocolo");
const IMPL = Object.assign({}, require("./pruebas/rc1-carta"), require("./pruebas/rc2-compra"), require("./pruebas/rc3-acceso"),
  require("./pruebas/flujos"), require("./pruebas/secretos"));

const RAIZ = path.join(__dirname, "..", "..");
const EVID = path.join(RAIZ, "evidencias");
const ORDEN = ["PR01", "PR02", "PR03", "PR13", "PR04", "PR05", "PR06", "PR07", "PR08", "PR09", "PR10", "PR11", "PR12",
  "PR14", "PR15", "PR16", "PR17", "PR18", "PR22", "PR19", "PR20", "PR21"];

const args = process.argv.slice(2);
const opcion = (n, def) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : def; };
function siguienteRun() {
  const usados = fs.existsSync(EVID) ? fs.readdirSync(EVID).filter((d) => /^RUN\d+$/.test(d)).map((d) => Number(d.slice(3))) : [];
  return `RUN${String((usados.length ? Math.max(...usados) : 0) + 1).padStart(2, "0")}`;
}
const RUN = (opcion("--run") || siguienteRun()).toUpperCase();
const SOLO = opcion("--solo") ? opcion("--solo").split(",").map((x) => x.trim().toUpperCase()) : null;
const VIEWPORTS = (opcion("--viewports", "escritorio,movil")).split(",").map((x) => x.trim());
const git = (a) => { const r = spawnSync("git", a, { cwd: RAIZ, encoding: "utf8" }); return r.status === 0 ? r.stdout.trim() : ""; };

(async () => {
  if (fs.existsSync(path.join(EVID, RUN)) && !args.includes("--sobrescribir")) {
    console.error(`${RUN} ya existe en evidencias/. Los resultados previos no se sobrescriben: usa otro --run.`);
    process.exit(2);
  }
  const commit = git(["rev-parse", "--short", "HEAD"]) || "sin git";
  const sucio = git(["status", "--porcelain", "--untracked-files=no", "--", "."]) ? " + cambios sin commit" : "";
  const zona = "America/Santiago";
  const ahora = new Date();
  const contexto = {
    version: `${commit}${sucio} (rama ${git(["rev-parse", "--abbrev-ref", "HEAD"]) || "-"})`,
    protocolo: PROTO.VERSION,
    inicioLocal: ahora.toLocaleString("es-CL", { timeZone: zona }),
    inicioIso: ahora.toISOString(),
    zona,
    ejecutor: opcion("--ejecutor") || process.env.E3_EJECUTOR || git(["config", "user.name"]) || os.userInfo().username,
    entorno: `${os.type()} ${os.release()} (${os.hostname()}) · ${D.version() || "Docker no disponible"} · docker-compose.e3.yml (proyecto fukusuke-e3) · secretos: ${process.env.SECRET_PROVIDER || "vault"} · Node ${process.version}`,
    navegador: "—",
    viewports: VIEWPORTS.map((v) => `${v} ${UI.VIEWPORTS[v].viewport.width}×${UI.VIEWPORTS[v].viewport.height}${UI.VIEWPORTS[v].isMobile ? " (emulación móvil de Chromium, no dispositivo físico)" : ""}`).join("; "),
    datos: "Estado inicial restaurado con e3-restaurar.bat: carta real del local (11 productos), cuentas del local y un cliente de prueba (seed); los clientes y pedidos que crea la ejecución son ficticios",
    dependencias: "Servicios propios reales en contenedores (gateway, auth, inventory, orders, clients, payments, analytics, audit, graphql, MySQL, MongoDB, Vault). Dobles de prueba declarados: simulador de Servipag y simulador de correo",
  };
  const ej = new Ejecucion({ run: RUN, raiz: EVID, contexto });
  console.log(`\n=== ${RUN} · protocolo ${PROTO.VERSION} · versión ${contexto.version} ===\n`);

  // ---- preparación (precondiciones comunes) ----
  const ctx = { ej, run: RUN, A, D, UI, viewports: VIEWPORTS, est: {}, nav: {}, claves: {}, desde: new Date(Date.now() - 2000).toISOString() };
  let bloqueoGeneral = null;
  try {
    if (!D.disponible()) throw new Bloqueo("Docker no responde");
    const g = await fetch(`${A.CONFIG.api}/health`, { signal: AbortSignal.timeout(5000) }).then((r) => r.status).catch(() => 0);
    if (g !== 200) throw new Bloqueo(`el API Gateway no responde en ${A.CONFIG.api}`);
    ctx.claves = { cliente: secreto("seed-cliente-base-password"), admin: secreto("seed-admin-password"), despacho: secreto("seed-despacho-password"), dueno: secreto("seed-dueno-password") };
    for (const [k, u] of [["cliente", "cliente"], ["admin", "admin"], ["despacho", "despacho"], ["dueno", "dueno"]]) {
      ctx.nav[k] = new A.Navegador(k.toUpperCase());
      await ctx.nav[k].login(u, ctx.claves[k]);
    }
    const me = await ctx.nav.cliente.req("GET", "/api/v1/clients/me");
    ctx.est.dirCliente = me.body.direcciones[0].direccionId;
  } catch (e) {
    bloqueoGeneral = e.message;
    console.error(`PREPARACIÓN BLOQUEADA: ${e.message}`);
  }
  // El personal tiene SESIÓN ÚNICA (regla de negocio): cuando una prueba entra por la interfaz con la misma cuenta, la
  // sesión de la API se cierra. ctx.sesion(rol) vuelve a iniciarla antes de usarla.
  ctx.sesion = async (...roles) => {
    for (const k of roles) { ctx.nav[k] = new A.Navegador(k.toUpperCase()); await ctx.nav[k].login(k, ctx.claves[k]); }
  };
  // segundo cliente (dueño de otro recurso) si PR13 no lo dejó creado
  ctx.clienteB = async () => {
    if (ctx.nav.clienteB) return ctx.nav.clienteB;
    const { enlaceVerificacion } = require("./pruebas/flujos");
    const suf = Date.now() % 100000000;
    const email = `e3b.${RUN.toLowerCase()}.${suf}@example.com`;
    const usuario = `e3b${suf}`;
    const nav = new A.Navegador("CLIENTE B");
    const r = await nav.req("POST", "/api/v1/clients", { body: { run: A.runValido(30000000 + (suf % 9000000)), nombre: "Cliente B (prueba E3)", email, usuario, password: "ClaveSegura2026",
      telefono: "+56 9 5555 0000", fechaNacimiento: "1995-05-05", sexo: "M", direccion: { calle: "5 de Abril", numero: "10", comuna: "Maipú", provincia: "Santiago", region: "Metropolitana" } } });
    if (r.status !== 201) throw new Bloqueo(`no se pudo registrar el cliente B (${r.status})`);
    const enl = await enlaceVerificacion(A, email);
    if (!enl) throw new Bloqueo("no llegó el correo de verificación del cliente B");
    await nav.req("POST", "/api/v1/clients/email-verification", { body: { token: enl.token } });
    await nav.login(usuario, "ClaveSegura2026");
    ctx.nav.clienteB = nav;
    return nav;
  };

  const lista = ORDEN.filter((id) => !SOLO || SOLO.includes(id));
  for (const id of ORDEN) {
    const meta = PROTO.PRUEBAS.find((p) => p.id === id);
    const P = ej.prueba(meta);
    if (!lista.includes(id)) { P.terminar("no_ejecutada", null, "no seleccionada en esta ejecución (--solo)"); continue; }
    if (bloqueoGeneral) { P.terminar("bloqueada", null, `preparación: ${bloqueoGeneral}`); continue; }
    if (meta.ui && (args.includes("--sin-ui"))) { P.terminar("no_ejecutada", null, "ejecución sin interfaz (--sin-ui)"); continue; }
    const t0 = Date.now();
    process.stdout.write(`${id} ${meta.titulo.slice(0, 70).padEnd(70)} `);
    try {
      const r = await IMPL[id](ctx, P);
      P.terminar(r.ok ? "aprobada" : "fallida", r.observado, r.ok ? null : "el resultado observado no cumple el criterio");
    } catch (e) {
      P.paso("Ejecución interrumpida", false, e.message);
      P.terminar("bloqueada", P.pasos.map((s) => `${s.texto}: ${s.detalle}`).join(" | "), `${e instanceof Bloqueo ? "condición previa" : "error del script"}: ${e.message}`);
    }
    console.log(`${P.estado.toUpperCase().padEnd(12)} ${Math.round((Date.now() - t0) / 1000)} s`);
    if (P.estado !== "aprobada") P.pasos.filter((s) => s.ok === false).forEach((s) => console.log(`      ✘ ${s.texto}: ${String(s.detalle).slice(0, 160)}`));
    if (contexto.navegador === "—" && meta.ui) contexto.navegador = UI.versionNavegador();
    await esperar(300);
  }
  await UI.cerrarNavegador();
  const datos = ej.guardar();
  const r = datos.resumen;
  console.log(`\n${RUN}: ${r.aprobada} aprobadas · ${r.fallida} fallidas · ${r.bloqueada} bloqueadas · ${r.no_ejecutada} no ejecutadas (de ${datos.pruebas.length})`);
  console.log(`Registro: evidencias/${RUN}/registro.md · índice: evidencias/${RUN}/indice.csv`);
  process.exit(r.fallida || r.bloqueada ? 1 : 0);
})().catch(async (e) => { console.error("El ejecutor terminó con error:", e); await UI.cerrarNavegador().catch(() => {}); process.exit(3); });
