// Ciclo de vida de los secretos (F13, RNF2 — recuperación C5): PR19, PR20, PR21
const rotacion = require("../../../scripts/prueba-rotacion");
const privilegio = require("../../../scripts/verificar-minimo-privilegio");
const escaner = require("../../../scripts/escanear-secretos");

module.exports = {
  async PR19(ctx, P) {
    const lineas = [];
    const inf = await rotacion.ejecutar({ ref: "payments-orders-token", gracia: 25, decir: (m) => lineas.push(m) });
    P.evidencia("salida", "consola.txt", lineas.join("\n"), "Salida de la prueba de rotación (ciclos, rotación y sondas)");
    P.evidencia("informe", "rotacion.json", inf, "Informe completo: versiones y huellas, sondas, ciclos, logs y auditoría de Vault");
    P.evidencia("informe", "rotacion.md", rotacion.markdown(inf), "Resumen legible de la rotación");
    const c = inf.criterios;
    P.paso("Versión nueva en el administrador de secretos (huella distinta)", c.versionNueva, `v${inf.v1.version || "-"} ${inf.v1.huella} → v${inf.v2.version || "-"} ${inf.v2.huella} (${inf.proveedor})`);
    P.paso("Durante la gracia orders acepta la anterior y la nueva", c.graciaAmbas, `anterior ${inf.sondas.gracia.anterior.status}, nueva ${inf.sondas.gracia.nueva.status}`);
    P.paso("Vencida la gracia: anterior → 401 'revocada' (y queda en el log); nueva → 200", c.anteriorRechazada && c.nuevaAceptada && c.logRechazoRevocada,
      `anterior ${inf.sondas.despues.anterior.status} ${inf.sondas.despues.anterior.mensaje || ""}; nueva ${inf.sondas.despues.nueva.status}; línea en log ${c.logRechazoRevocada}`);
    P.paso("Ciclo continuo de compra + pago sin fallas antes, durante y después", c.continuidad, inf.fases.map((f) => `${f.f}: ${f.ok} OK / ${f.fallas} fallas`).join("; "));
    P.paso("Ningún valor del secreto en logs ni en la auditoría de Vault", c.sinValoresEnLogs, `v1 ${inf.valoresEnLogs.v1}, v2 ${inf.valoresEnLogs.v2} en ${inf.valoresEnLogs.bytesRevisados} bytes`);
    if (inf.auditoriaVault && inf.auditoriaVault.disponible) P.paso("Auditoría de Vault: quién leyó el secreto", null, Object.entries(inf.auditoriaVault.porQuien).map(([k, v]) => `${k}: ${v}`).join("; "));
    P.vincular(`secreto=${inf.ref}`, "cid=rotacion-gracia-v1", "cid=rotacion-despues-v1", ...inf.ciclos.filter((x) => x.folio).slice(0, 3).map((x) => `folio=${x.folio}`));
    return { ok: inf.ok, observado: P.pasos.map((s) => `${s.texto}: ${s.detalle}`).join(" | ") };
  },

  async PR20(ctx, P) {
    const inf = await privilegio.ejecutar();
    P.evidencia("informe", "minimo-privilegio.json", inf, "Resultado por servicio: Vault, /run/secrets, MySQL, MongoDB y red");
    P.evidencia("informe", "minimo-privilegio.md", privilegio.markdown(inf), "Tablas de mínimo privilegio");
    for (const k of ["vault", "contenedores", "mysql", "mongo", "red"]) {
      const malas = inf[k].filter((f) => !f.ok);
      P.paso(`${k}: ${inf[k].length} comprobaciones`, malas.length === 0 && inf[k].length > 0, malas.length ? `FALLAN: ${malas.map((f) => `${f.servicio} (${f.observado})`).join("; ")}` : "todas correctas");
    }
    return { ok: inf.ok, observado: P.pasos.map((s) => `${s.texto}: ${s.detalle}`).join(" | ") };
  },

  async PR21(ctx, P) {
    const inf = await escaner.ejecutar({ docker: true, extra: [] });
    P.evidencia("informe", "escaneo-secretos.json", inf, "Hallazgos por fuente (sin valores)");
    P.evidencia("informe", "escaneo-secretos.md", escaner.markdown(inf), "Resumen del escaneo");
    for (const f of inf.fuentes) P.paso(`${f.fuente}`, f.hallazgos.length === 0, `${f.revisados}; hallazgos ${f.hallazgos.length}${f.hallazgos.length ? `: ${f.hallazgos.slice(0, 5).map((h) => `${h.fuente} (${h.ref})`).join("; ")}` : ""}`);
    P.paso("Valores buscados", null, `${inf.valoresBuscados} valores de ${inf.referencias} referencias + ${5} patrones`);
    return { ok: inf.ok, observado: P.pasos.map((s) => `${s.texto}: ${s.detalle}`).join(" | ") };
  },
};
