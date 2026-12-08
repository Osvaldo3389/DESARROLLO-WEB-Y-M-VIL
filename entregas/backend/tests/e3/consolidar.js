// Consolida las ejecuciones y calcula los indicadores de la Etapa 6.
//   node tests/e3/consolidar.js --final RUN02,RUN04 --base RUN01
// Regla de consolidación (definida antes de resumir): en la versión final una prueba distinta cuenta como
//   aprobada      si quedó aprobada en TODAS las ejecuciones finales;
//   intermitente  si quedó aprobada en unas y fallida/bloqueada en otras (se cuenta como NO aprobada y como ejecutada);
//   fallida       si falló en todas las que se ejecutó; bloqueada / no ejecutada si nunca se ejecutó.
// No se suman ejecuciones de versiones distintas: la línea base (RUN01) se informa aparte.
// Salida: evidencias/resumen.json y evidencias/README.md (índice del paquete de evidencias).
const fs = require("fs");
const path = require("path");
const PROTO = require("./protocolo");
const { INCIDENCIAS } = require("./bitacora");

const RAIZ = path.join(__dirname, "..", "..");
const EVID = path.join(RAIZ, "evidencias");
const args = process.argv.slice(2);
const op = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const FINAL = op("--final", "RUN02,RUN04").split(",");
const BASE = op("--base", "RUN01").split(",").filter(Boolean);
// Ejecuciones que se informan pero no cuentan (desviación de procedimiento declarada en <RUN>/NOTA.md)
const EXCLUIDAS = op("--excluidas", "RUN03").split(",").filter(Boolean);

// Límites de validez que impiden dar un requisito por COMPLETAMENTE demostrado aunque sus pruebas aprueben
const LIMITES = {
  "RF4/CU6": "Servipag es un doble de prueba: se demuestra el contrato simulado (firma HMAC, monto, idempotencia), no la interoperabilidad con el proveedor real.",
  "RF11": "El proveedor de correo es un simulador: se demuestra el flujo de verificación por enlace, no la entrega en buzones reales.",
  "RF8": "La boleta por correo se verifica en la bandeja del simulador; pantalla y PDF sí con servicios reales.",
};

const leer = (run) => { const f = path.join(EVID, run, "resultados.json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };

function consolidar(runs) {
  const datos = runs.map(leer).filter(Boolean);
  const porPrueba = {};
  for (const p of PROTO.PRUEBAS) {
    const est = datos.map((d) => (d.pruebas.find((x) => x.id === p.id) || {}).estado || "no_ejecutada");
    let c;
    if (est.every((e) => e === "aprobada")) c = "aprobada";
    else if (est.some((e) => e === "aprobada")) c = "intermitente";
    else if (est.some((e) => e === "fallida")) c = "fallida";
    else if (est.some((e) => e === "bloqueada")) c = "bloqueada";
    else c = "no_ejecutada";
    porPrueba[p.id] = { estados: Object.fromEntries(datos.map((d, i) => [d.run, est[i]])), consolidado: c };
  }
  return { runs: datos.map((d) => d.run), datos, porPrueba };
}

function indicadores(cons) {
  const pruebas = PROTO.PRUEBAS;
  const reqConPrueba = PROTO.REQUISITOS.filter((r) => pruebas.some((p) => p.req.includes(r.id)));
  const c = Object.values(cons.porPrueba).map((x) => x.consolidado);
  const n = (e) => c.filter((x) => x === e).length;
  const ejecutadas = n("aprobada") + n("fallida") + n("intermitente");
  const requisitos = PROTO.REQUISITOS.map((r) => {
    const ps = pruebas.filter((p) => p.req.includes(r.id));
    const ok = ps.filter((p) => cons.porPrueba[p.id].consolidado === "aprobada").length;
    let resultado = ok === ps.length && ps.length ? "Demostrado en el entorno evaluado" : ok ? "Parcialmente demostrado" : "No demostrado";
    if (resultado.startsWith("Demostrado") && LIMITES[r.id]) resultado = "Parcialmente demostrado";
    return { id: r.id, texto: r.texto, pruebas: ps.map((p) => p.id), aprobadas: ok, resultado, limite: LIMITES[r.id] || null };
  });
  const demostrados = requisitos.filter((r) => r.resultado.startsWith("Demostrado")).length;
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
  return {
    coberturaDiseno: { num: reqConPrueba.length, den: PROTO.REQUISITOS.length, pct: pct(reqConPrueba.length, PROTO.REQUISITOS.length) },
    ejecucionPlan: { num: ejecutadas, den: pruebas.length, pct: pct(ejecutadas, pruebas.length), bloqueadas: n("bloqueada"), noEjecutadas: n("no_ejecutada") },
    aprobacionObservada: { num: n("aprobada"), den: ejecutadas, pct: pct(n("aprobada"), ejecutadas), intermitentes: n("intermitente"), fallidas: n("fallida") },
    logroDemostrado: { num: demostrados, den: PROTO.REQUISITOS.length, pct: pct(demostrados, PROTO.REQUISITOS.length),
      parciales: requisitos.filter((r) => r.resultado.startsWith("Parcial")).length, noDemostrados: requisitos.filter((r) => r.resultado.startsWith("No")).length },
    requisitos,
  };
}

const final = consolidar(FINAL);
const base = consolidar(BASE);
const ind = indicadores(final);
const indBase = base.datos.length ? indicadores(base) : null;
// commits de la evaluación (desde la versión inicial de la línea base) para la bitácora de contribuciones
const { spawnSync } = require("child_process");
const gl = spawnSync("git", ["log", "--format=%h|%an|%ad|%s", "--date=format:%d-%m-%Y %H:%M", `${op("--desde", "ec75ee7")}..HEAD`], { cwd: RAIZ, encoding: "utf8" });
const commits = (gl.stdout || "").split(/\r?\n/).filter(Boolean).map((l) => { const [hash, autor, fecha, ...m] = l.split("|"); return { hash, autor, fecha, mensaje: m.join("|") }; });
const resumen = { generado: new Date().toISOString(), protocolo: PROTO.VERSION, commits, final: { runs: final.runs, porPrueba: final.porPrueba, indicadores: ind },
  base: { runs: base.runs, porPrueba: base.porPrueba, indicadores: indBase },
  ejecuciones: [...base.datos, ...final.datos, ...EXCLUIDAS.map(leer).filter(Boolean)].sort((a, b) => a.run.localeCompare(b.run)).map((d) => ({ run: d.run, contexto: d.contexto, inicio: d.inicio, fin: d.fin, resumen: d.resumen,
    evidencias: d.pruebas.reduce((a, p) => a + p.evidencias.length, 0),
    rol: final.runs.includes(d.run) ? "final" : base.runs.includes(d.run) ? "linea base" : "excluida",
    nota: EXCLUIDAS.includes(d.run) && fs.existsSync(path.join(EVID, d.run, "NOTA.md")) ? fs.readFileSync(path.join(EVID, d.run, "NOTA.md"), "utf8") : null })) };
fs.writeFileSync(path.join(EVID, "resumen.json"), JSON.stringify(resumen, null, 2));

// ---- índice del paquete de evidencias ----
const E = { aprobada: "✔ aprobada", fallida: "✘ fallida", bloqueada: "■ bloqueada", no_ejecutada: "— no ejecutada", intermitente: "± intermitente" };
const todas = [...base.runs, ...final.runs];
const l = ["# Paquete de evidencias — Evaluación Unidad 3 (Fukusuke Sushi-Delivery)", "",
  `Protocolo ${PROTO.VERSION} (\`tests/e3/protocolo.js\`). Línea base: ${base.runs.join(", ") || "—"} · versión final: ${final.runs.join(" y ")}.`,
  "Cada ejecución tiene su carpeta con `registro.md` (ficha de la ejecución y de cada prueba: contexto, preparación, esperado,",
  "observado, fuentes, vinculación y seguimiento), `resultados.json` e `indice.csv` (evidencias numeradas `RUNxx-E###` con prueba, tipo,",
  "archivo y el identificador que las vincula: `cid=` X-Correlation-Id, pedido, pago o folio). Los resultados originales no se modifican",
  "ni se mezclan entre versiones. Datos ficticios; cookies, tokens y contraseñas enmascarados.", "",
  "| Ejecución | Rol | Versión | Inicio (America/Santiago) | Ejecutor | Resultado | Evidencias |", "|---|---|---|---|---|---|---|",
  ...resumen.ejecuciones.map((x) => `| [${x.run}](${x.run}/registro.md) | ${x.rol === "excluida" ? `excluida ([NOTA](${x.run}/NOTA.md))` : x.rol} | ${x.contexto.version} | ${x.contexto.inicioLocal} | ${x.contexto.ejecutor} | ${x.resumen.aprobada} aprob. · ${x.resumen.fallida} fall. · ${x.resumen.bloqueada} bloq. · ${x.resumen.no_ejecutada} no ejec. | ${x.evidencias} |`),
  ...(EXCLUIDAS.length ? ["", `${EXCLUIDAS.join(", ")} se lanzó sin restaurar el estado inicial (desviación de procedimiento): se conserva sin modificar, pero no entra en la consolidación ni en los indicadores.`] : []),
  "", "Entorno de todas las ejecuciones: " + (resumen.ejecuciones[0] ? resumen.ejecuciones[0].contexto.entorno : "—") + ".",
  resumen.ejecuciones[0] ? `Navegador: ${resumen.ejecuciones[resumen.ejecuciones.length - 1].contexto.navegador}. Viewports: ${resumen.ejecuciones[0].contexto.viewports}.` : "", "",
  "## Resultado por prueba", "", `| Prueba | Criterio | Título | ${todas.join(" | ")} | Final consolidado |`, `|---|---|---|${todas.map(() => "---").join("|")}|---|`,
  ...PROTO.PRUEBAS.map((p) => `| ${p.id} | ${p.ca} | ${p.titulo} | ${todas.map((r) => E[(final.porPrueba[p.id].estados[r] || (base.porPrueba[p.id] && base.porPrueba[p.id].estados[r])) || "no_ejecutada"]).join(" | ")} | ${E[final.porPrueba[p.id].consolidado]} |`),
  "", "## Indicadores (versión final)", "",
  `- Cobertura del diseño: ${ind.coberturaDiseno.num}/${ind.coberturaDiseno.den} requisitos con criterio y prueba = ${ind.coberturaDiseno.pct} % (mide planificación, no logro).`,
  `- Ejecución del plan: ${ind.ejecucionPlan.num}/${ind.ejecucionPlan.den} pruebas distintas con resultado aprobado o fallido = ${ind.ejecucionPlan.pct} %; bloqueadas ${ind.ejecucionPlan.bloqueadas}, no ejecutadas ${ind.ejecucionPlan.noEjecutadas}.`,
  `- Aprobación observada: ${ind.aprobacionObservada.num}/${ind.aprobacionObservada.den} = ${ind.aprobacionObservada.pct} % (intermitentes ${ind.aprobacionObservada.intermitentes}, fallidas ${ind.aprobacionObservada.fallidas}); regla: aprobada solo si aprobó en ${final.runs.join(" y ")}.`,
  `- Logro demostrado: ${ind.logroDemostrado.num}/${ind.logroDemostrado.den} requisitos = ${ind.logroDemostrado.pct} % (parciales ${ind.logroDemostrado.parciales}, no demostrados ${ind.logroDemostrado.noDemostrados}).`,
  "Los porcentajes no equivalen a probabilidad de éxito en producción.", "",
  "## Incidencias", "", "| ID | Origen | Síntoma | Corrección | Nueva ejecución | Estado |", "|---|---|---|---|---|---|",
  ...INCIDENCIAS.map((i) => `| ${i.id} | ${i.origen} | ${i.sintoma} | ${i.correccion} (${i.version}) | ${i.nueva} | ${i.estado} |`),
  "", "## Recuperación C5 (secretos)", "",
  "PR19 (rotación con continuidad del pago), PR20 (mínimo privilegio) y PR21 (escaneo de secretos) se ejecutan en cada RUN; sus informes legibles",
  "están en `RUNxx/PR19/*rotacion.md`, `RUNxx/PR20/*minimo-privilegio.md` y `RUNxx/PR21/*escaneo-secretos.md`.", ""];
fs.writeFileSync(path.join(EVID, "README.md"), l.join("\n"));
console.log(`Final ${final.runs.join("+")}: ${JSON.stringify(ind.aprobacionObservada)} · logro ${ind.logroDemostrado.num}/${ind.logroDemostrado.den}`);
