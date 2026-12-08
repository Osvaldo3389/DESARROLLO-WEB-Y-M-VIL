// DEMOSTRACIÓN C5 (recuperación E2) y prueba PR19 (E3): rotación de una credencial interna con continuidad del pago.
//
//   node scripts/prueba-rotacion.js [payments-orders-token] [--gracia 25]      (o e3-rotacion.bat)
//
// 1. El operador lee la versión vigente (v1) del secreto en Vault (token fk-operador; nunca se imprime el valor).
// 2. Un ciclo continuo de COMPRA + PAGO Servipag corre en segundo plano (cliente de prueba) durante toda la prueba.
// 3. Se rota el secreto (scripts/rotar-secreto.js): versión nueva v2, la anterior aceptada solo durante la gracia;
//    SIGHUP primero al verificador (orders) y después al llamador (payments).
// 4. Sondas DESDE fk-payments a orders (/internal/orders/:id) con v1 y con v2: durante la gracia ambas 200;
//    vencida la gracia v1 → 401 ("revocada") y v2 → 200.
// 5. Se recogen los logs de orders/payments y la auditoría de Vault, y se comprueba que ningún valor aparece en ellos.
// Resultado: evidencias/C5/<fecha>/rotacion.json y rotacion.md (o lo que pida quien llama, p. ej. la prueba PR19).
require("../shared/env");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const A = require("../tests/e3/lib/api");
const D = require("../tests/e3/lib/docker");
const { interpretar, huella } = require("../shared/secrets");
const { ROTABLES } = require("../shared/mapa-secretos");

const RAIZ = path.join(__dirname, "..");
const SECRETS = path.resolve(process.env.SECRETS_DIR || path.join(RAIZ, "secrets"));
const PROVEEDOR = process.env.ROTAR_PROVEEDOR || process.env.SECRET_PROVIDER || "file";
const VAULT = (process.env.VAULT_ADDR_OPERADOR || "http://127.0.0.1:8200").replace(/\/$/, "");
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const ahora = () => new Date().toLocaleTimeString("es-CL", { hour12: false, timeZone: "America/Santiago" });

async function leerOperador(ref) {
  if (PROVEEDOR === "vault") {
    const token = fs.readFileSync(path.join(SECRETS, "vault", "operador-token"), "utf8").trim();
    const r = await fetch(`${VAULT}/v1/secret/data/fukusuke/${ref}`, { headers: { "X-Vault-Token": token }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`Vault respondió ${r.status} al leer ${ref}`);
    const j = await r.json();
    return { vigente: j.data.data.value, version: j.data.metadata.version };
  }
  const e = interpretar(fs.readFileSync(path.join(SECRETS, ref), "utf8"));
  return { vigente: e.vigente, version: e.version };
}

function auditoriaVault(ref, desde) {
  if (PROVEEDOR !== "vault") return { disponible: false, motivo: "proveedor de archivos (sin Vault)" };
  const r = D.docker(["exec", D.c("vault"), "cat", "/vault/logs/audit.log"], { permitirFallo: true, timeout: 60000 });
  if (!r.ok) return { disponible: false, motivo: r.salida.slice(0, 200) };
  const eventos = [];
  for (const linea of r.stdout.split(/\r?\n/)) {
    if (!linea.includes(ref)) continue;
    let j; try { j = JSON.parse(linea); } catch { continue; }
    if (j.type !== "response" || !j.request || !String(j.request.path || "").endsWith(`fukusuke/${ref}`)) continue;
    if (Date.parse(j.time) < Date.parse(desde)) continue;
    const meta = (j.auth && j.auth.metadata) || {};
    eventos.push({ hora: j.time, operacion: j.request.operation, quien: meta.role_name ? `AppRole ${meta.role_name}` : (j.auth && j.auth.display_name) || "-",
      politicas: (j.auth && j.auth.policies) || [], error: j.error || null });
  }
  const porQuien = {};
  eventos.forEach((e) => { const k = `${e.quien} (${e.operacion}${e.error ? ", error" : ""})`; porQuien[k] = (porQuien[k] || 0) + 1; });
  return { disponible: true, eventos: eventos.length, porQuien, muestra: eventos.slice(0, 12) };
}

async function ejecutar({ ref = "payments-orders-token", gracia = 25, decir = console.log } = {}) {
  if (!ROTABLES[ref]) throw new Error(`${ref} no es una credencial interna rotable`);
  const { llamador, verificador } = ROTABLES[ref];
  const inicio = new Date(Date.now() - 1000).toISOString();
  const informe = { ref, llamador, verificador, proveedor: PROVEEDOR, gracia, inicio, ciclos: [], sondas: {}, criterios: {} };
  const v1 = await leerOperador(ref);
  informe.v1 = { version: v1.version, huella: huella(v1.vigente) };
  decir(`[${ahora()}] ${ref}: versión vigente v${v1.version || "-"} huella ${informe.v1.huella} (${llamador} llama, ${verificador} verifica)`);

  const cli = new A.Navegador("CLIENTE (ciclo de pagos)");
  const clave = interpretar(fs.readFileSync(path.join(SECRETS, "seed-cliente-base-password"), "utf8")).vigente;
  await cli.login("cliente", clave);
  const me = await cli.req("GET", "/api/v1/clients/me");
  const direccionId = me.body.direcciones[0].direccionId;

  let fase = "antes";
  let parar = false;
  const bucle = (async () => {
    let n = 0;
    while (!parar) {
      n += 1;
      const t0 = Date.now();
      const f = fase;
      let r;
      try { r = await A.comprarYPagar(cli, { direccionId }); } catch (e) { r = { ok: false, error: e.message }; }
      const c = { n, fase: f, inicio: new Date(t0).toISOString(), ms: Date.now() - t0, ok: !!r.ok, pedido: r.pedidoId ? r.pedidoId.slice(0, 8) : null, pedidoId: r.pedidoId || null,
        folio: r.folio || null, motivo: r.ok ? null : r.error || `paso ${r.paso || "?"}: ${r.estado || (r.ped && r.ped.status) || (r.pago && r.pago.status) || ""}` };
      informe.ciclos.push(c);
      decir(`  ciclo ${String(n).padStart(2)} [${f.padEnd(7)}] ${c.ok ? "OK   " : "FALLA"} pedido ${c.pedido || "-"} folio ${c.folio || "-"} (${c.ms} ms)${c.motivo ? " " + c.motivo : ""}`);
      await esperar(Math.max(0, 2600 - (Date.now() - t0))); // ≤ 23 pedidos por minuto (límite R06: 30/min por usuario)
    }
  })();
  const okEn = (f) => informe.ciclos.filter((c) => c.fase === f && c.ok).length;
  const esperarCiclos = async (f, n, ms = 60000) => { const fin = Date.now() + ms; while (okEn(f) < n && Date.now() < fin) await esperar(300); };

  await esperarCiclos("antes", 2);
  // ---- rotación ----
  fase = "rotacion";
  const rot = spawnSync(process.execPath, [path.join(__dirname, "rotar-secreto.js"), ref, "--gracia", String(gracia), "--json"], { encoding: "utf8", env: process.env });
  if (rot.status !== 0) { parar = true; await bucle; throw new Error(`la rotación falló: ${rot.stderr || rot.stdout}`); }
  informe.rotacion = JSON.parse(rot.stdout.trim().split(/\r?\n/).pop());
  fase = "gracia";
  decir(`[${ahora()}] ROTADO: v${informe.rotacion.versionAnterior || "-"} (${informe.rotacion.huellaAnterior}) -> v${informe.rotacion.version} (${informe.rotacion.huellaNueva}); anterior aceptada hasta ${informe.rotacion.graciaHasta}`);
  const v2 = await leerOperador(ref);
  informe.v2 = { version: v2.version, huella: huella(v2.vigente) };
  const pedidoRef = (informe.ciclos.find((c) => c.ok && c.pedidoId) || {}).pedidoId;
  const url = `http://${verificador}:${{ orders: 8082, inventory: 8081, clients: 8083, payments: 8084, auth: 8086, analytics: 8085, audit: 8087, graphql: 4000 }[verificador]}/internal/orders/${pedidoRef}`;
  await esperar(2500);
  informe.sondas.gracia = { anterior: D.sonda(llamador, url, v1.vigente, { cid: "rotacion-gracia-v1" }), nueva: D.sonda(llamador, url, v2.vigente, { cid: "rotacion-gracia-v2" }), hora: new Date().toISOString() };
  decir(`[${ahora()}] sonda en gracia desde fk-${llamador}: anterior -> ${informe.sondas.gracia.anterior.status}, nueva -> ${informe.sondas.gracia.nueva.status}`);
  await esperarCiclos("gracia", 2);
  const fin = Date.parse(informe.rotacion.graciaHasta) + 2500;
  while (Date.now() < fin) await esperar(300);
  fase = "despues";
  informe.sondas.despues = { anterior: D.sonda(llamador, url, v1.vigente, { cid: "rotacion-despues-v1" }), nueva: D.sonda(llamador, url, v2.vigente, { cid: "rotacion-despues-v2" }), hora: new Date().toISOString() };
  decir(`[${ahora()}] sonda con la gracia vencida: anterior -> ${informe.sondas.despues.anterior.status} (${informe.sondas.despues.anterior.mensaje || ""}), nueva -> ${informe.sondas.despues.nueva.status}`);
  await esperarCiclos("despues", 2);
  parar = true;
  await bucle;
  await esperar(1000);

  // ---- logs y auditoría ----
  const filtro = /ROTADO|ANTERIOR|SIGHUP|RECHAZADO|revocada|rotacion-|releyó|AppRole/i;
  informe.logs = {
    [verificador]: D.logs(verificador, inicio).filter((l) => filtro.test(l)),
    [llamador]: D.logs(llamador, inicio).filter((l) => filtro.test(l)),
  };
  informe.auditoriaVault = auditoriaVault(ref, inicio);
  const textos = [...D.logs(verificador, inicio), ...D.logs(llamador, inicio), ...D.logs("gateway", inicio)].join("\n") +
    (PROVEEDOR === "vault" ? D.docker(["exec", D.c("vault"), "cat", "/vault/logs/audit.log"], { permitirFallo: true }).stdout : "");
  informe.valoresEnLogs = { v1: textos.split(v1.vigente).length - 1, v2: textos.split(v2.vigente).length - 1, bytesRevisados: textos.length };

  // ---- criterios ----
  const fases = ["antes", "rotacion", "gracia", "despues"].map((f) => ({ f, ok: okEn(f), fallas: informe.ciclos.filter((c) => c.fase === f && !c.ok).length }));
  const fallasTotales = informe.ciclos.filter((c) => !c.ok).length;
  informe.criterios = {
    versionNueva: !!(informe.rotacion.version && informe.v2.huella !== informe.v1.huella && (PROVEEDOR !== "vault" || informe.v2.version === informe.v1.version + 1)),
    graciaAmbas: informe.sondas.gracia.anterior.status === 200 && informe.sondas.gracia.nueva.status === 200,
    anteriorRechazada: informe.sondas.despues.anterior.status === 401 && /revocada/i.test(informe.sondas.despues.anterior.mensaje || ""),
    nuevaAceptada: informe.sondas.despues.nueva.status === 200,
    continuidad: fallasTotales === 0 && fases.filter((x) => x.f !== "rotacion").every((x) => x.ok >= 2),
    sinValoresEnLogs: informe.valoresEnLogs.v1 === 0 && informe.valoresEnLogs.v2 === 0,
    logRechazoRevocada: informe.logs[verificador].some((l) => /ANTERIOR.*gracia venció|revocada/i.test(l)),
  };
  informe.fases = fases;
  informe.ok = Object.values(informe.criterios).every(Boolean);
  informe.fin = new Date().toISOString();
  return informe;
}

function markdown(inf) {
  const s = (x) => `${x.status} ${x.codigo || ""} ${x.mensaje ? `(${x.mensaje})` : ""}`.trim();
  return [`# Rotación de ${inf.ref} con continuidad del pago`, "",
    `- Proveedor de secretos: **${inf.proveedor}**; llamador **${inf.llamador}**, verificador **${inf.verificador}**; gracia ${inf.gracia} s`,
    `- Inicio ${inf.inicio} · fin ${inf.fin}`,
    `- Versión anterior: v${inf.v1.version || "-"} (huella ${inf.v1.huella}) → nueva: v${inf.v2.version || "-"} (huella ${inf.v2.huella}); anterior aceptada hasta ${inf.rotacion.graciaHasta}`,
    `- Recarga: verificador "${inf.rotacion.recargaVerificador}", llamador "${inf.rotacion.recargaLlamador}"`, "",
    "| Sonda desde el contenedor llamador | Credencial anterior | Credencial nueva |", "|---|---|---|",
    `| Durante la gracia | ${s(inf.sondas.gracia.anterior)} | ${s(inf.sondas.gracia.nueva)} |`,
    `| Gracia vencida | ${s(inf.sondas.despues.anterior)} | ${s(inf.sondas.despues.nueva)} |`, "",
    "| Fase | Ciclos compra + pago OK | Fallas |", "|---|---|---|", ...inf.fases.map((f) => `| ${f.f} | ${f.ok} | ${f.fallas} |`), "",
    `Valores del secreto encontrados en logs (orders, payments, gateway${inf.proveedor === "vault" ? ", auditoría de Vault" : ""}): v1 ${inf.valoresEnLogs.v1}, v2 ${inf.valoresEnLogs.v2} (${inf.valoresEnLogs.bytesRevisados} bytes revisados).`, "",
    "## Criterios", ...Object.entries(inf.criterios).map(([k, v]) => `- ${v ? "✔" : "✘"} ${k}`), "", `**Resultado: ${inf.ok ? "APROBADA" : "FALLIDA"}**`, "",
    "## Ciclos", "| # | Fase | Resultado | Pedido | Folio | ms |", "|---|---|---|---|---|---|",
    ...inf.ciclos.map((c) => `| ${c.n} | ${c.fase} | ${c.ok ? "OK" : `FALLA ${c.motivo}`} | ${c.pedido || "-"} | ${c.folio || "-"} | ${c.ms} |`), "",
    "## Logs (líneas de secretos, rotación y rechazos)", ...Object.entries(inf.logs).flatMap(([k, v]) => [`### fk-${k}`, "```", ...v.slice(-40), "```"]), "",
    "## Auditoría de Vault (lecturas del secreto, valores en HMAC)", "```", JSON.stringify(inf.auditoriaVault, null, 2), "```"].join("\n");
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const ref = args.find((a) => !a.startsWith("--")) || "payments-orders-token";
  const i = args.indexOf("--gracia");
  const gracia = i >= 0 ? Number(args[i + 1]) : 25;
  ejecutar({ ref, gracia }).then((inf) => {
    const dir = path.join(RAIZ, "evidencias", "C5", new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19));
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "rotacion.json"), JSON.stringify(inf, null, 2));
    fs.writeFileSync(path.join(dir, "rotacion.md"), markdown(inf));
    console.log(`\n${inf.ok ? "APROBADA" : "FALLIDA"}: ${Object.entries(inf.criterios).map(([k, v]) => `${k}=${v ? "sí" : "NO"}`).join(", ")}`);
    console.log(`Informe: ${path.relative(RAIZ, dir)}${path.sep}rotacion.md`);
    process.exit(inf.ok ? 0 : 1);
  }).catch((e) => { console.error("ERROR:", e.message); process.exit(1); });
}

module.exports = { ejecutar, markdown };
