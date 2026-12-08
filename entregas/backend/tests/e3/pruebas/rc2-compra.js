// RC2 — Compra y pago (cambio persistente): PR04, PR05, PR06, PR07, PR08
const { Bloqueo, esperar, firmarWebhook } = require("../lib/comun");

const SQL_PEDIDO = (id) => `SELECT pedido_id, estado, total, creado_en, pagado_en FROM fk_orders.pedidos WHERE pedido_id = '${id}';
SELECT nombre_producto, cantidad, precio_unitario, estado, motivo_anulacion FROM fk_orders.detalles WHERE pedido_id = '${id}';
SELECT pago_id, metodo, estado, monto, transaccion_externa FROM fk_payments.pagos WHERE pedido_id = '${id}';
SELECT folio, pago_id, monto_total, metodo, enviada_por_correo FROM fk_payments.boletas WHERE pedido_id = '${id}';`;

async function compraUi(ctx, P, vp) {
  const { A, D, UI } = ctx;
  const t0 = new Date(Date.now() - 1000).toISOString();
  const { ctx: bctx, page, red, consola } = await UI.contexto(vp);
  const cap = async (nombre, desc, full = false) => P.evidencia("captura", `${vp}-${nombre}.png`, await page.screenshot({ fullPage: full }), `${desc} (${vp})`);
  const out = { vp };
  try {
    await UI.login(page, "cliente", ctx.claves.cliente);
    P.paso(`${vp}: login del cliente en registro.php`, page.url().includes("menu.php"), page.url().replace(A.CONFIG.front, ""));
    await page.waitForSelector("#lista-productos .tarjeta-producto", { timeout: 15000 });
    await page.click(".tarjeta-producto:has-text('California Roll') .btn-agregar");
    await page.click(".tarjeta-producto:has-text('California Roll') .btn-agregar");
    await page.click(".tarjeta-producto:has-text('Bebida Lata') .btn-agregar");
    await page.goto(`${A.CONFIG.front}/carrito.php`);
    await page.waitForSelector("#lista-carrito .item-carrito");
    await page.waitForSelector("#direccion-entrega");
    await cap("01-carrito-borrador", "Carrito (borrador local) antes de crear el pedido");
    await page.click("#btn-continuar");
    await page.waitForSelector("#lista-carrito:has-text('Pedido N°')", { timeout: 15000 });
    await cap("02-pedido-servidor", "Pedido creado en el servidor (S06): total calculado por orders");
    out.totalAntes = await page.textContent("#total-carrito");
    await page.click(".item-carrito:has-text('Bebida Lata') .btn-anular");
    await page.waitForSelector(".item-anulado:has-text('Anulado: Me equivoqué de bebida')", { timeout: 15000 });
    await cap("03-anulacion-motivo", "Anulación de la bebida con motivo (S08, RF3)");
    out.totalUi = (await page.textContent("#total-carrito")).trim();
    await page.click("#btn-continuar");
    await page.waitForURL(/\/pago\.php/, { timeout: 15000 });
    await UI.esperar(async () => (await page.textContent("#total-pago")) !== "$0", 10000);
    await page.click(".opcion-pago:has-text('Servipag')");
    await cap("04-pago", "pago.php: total entregado por el backend y método Servipag");
    await page.click("button:has-text('Confirmar pago')");
    await page.waitForURL(/:8090\/pagar\//, { timeout: 20000 });
    await cap("05-servipag-sandbox", "Simulador de Servipag (doble de prueba del proveedor)");
    await page.click("button:has-text('Pagar')");
    await page.waitForURL(/\/boleta\.php/, { timeout: 20000 });
    await page.waitForSelector("#sello-boleta:has-text('Pago confirmado')", { timeout: 25000 });
    await page.waitForSelector("#emision-boleta:has-text('Cajero Virtual')", { timeout: 10000 });
    await cap("06-boleta", "boleta.php (G01 por GraphQL + S13): pago confirmado y folio", true);
    out.url = page.url();
    const qs = new URL(out.url).searchParams;
    out.pedidoId = qs.get("pedidoId");
    out.pagoId = qs.get("pagoId");
    out.folioUi = (await page.textContent("#folio-boleta")).replace("N°", "").trim();
    out.totalBoletaUi = (await page.textContent("#total-boleta")).trim();
    await page.waitForSelector("#btn-boleta-pdf:not(.d-none)");
    const [descarga] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.click("#btn-boleta-pdf")]);
    const ruta = await descarga.path();
    const pdf = require("fs").readFileSync(ruta);
    out.pdf = { nombre: descarga.suggestedFilename(), bytes: pdf.length, esPdf: pdf.subarray(0, 5).toString() === "%PDF-" };
    P.evidencia("archivo", `${vp}-${descarga.suggestedFilename()}`, pdf, `Boleta descargada en PDF desde boleta.php (S32/R34) (${vp})`, `folio=${out.folioUi}`);
    // persistencia: recargar y abrir en una sesión nueva
    await page.reload();
    await page.waitForSelector("#sello-boleta:has-text('Pago confirmado')", { timeout: 20000 });
    out.folioRecarga = (await page.textContent("#folio-boleta")).replace("N°", "").trim();
    const otra = await UI.contexto(vp);
    try {
      await UI.login(otra.page, "cliente", ctx.claves.cliente);
      await otra.page.goto(out.url);
      await otra.page.waitForSelector("#sello-boleta:has-text('Pago confirmado')", { timeout: 20000 });
      out.folioNuevaSesion = (await otra.page.textContent("#folio-boleta")).replace("N°", "").trim();
      P.evidencia("captura", `${vp}-07-boleta-nueva-sesion.png`, await otra.page.screenshot({ fullPage: true }), `La misma boleta en una sesión nueva (${vp})`, `folio=${out.folioNuevaSesion}`);
    } finally { await otra.ctx.close(); }
    out.red = red;
    out.consola = consola.filter((x) => !/favicon/i.test(x));
  } catch (e) {
    await cap("error", "Pantalla al momento del error").catch(() => {});
    out.error = e.message;
  } finally {
    out.redGuardada = P.evidencia("red", `${vp}-red-navegador.json`, red, `Red del navegador hacia el API Gateway (método, ruta, estado, X-Correlation-Id) (${vp})`);
    await bctx.close();
  }
  if (out.error) { P.paso(`${vp}: recorrido en la interfaz`, false, out.error); return out; }

  // corroboración: API autorizada, BD y logs por cid
  const cli = ctx.nav.cliente;
  const m = cli.marca;
  const ped = await cli.req("GET", `/api/v1/orders/${out.pedidoId}`);
  const bol = await cli.req("GET", `/api/v1/payments/${out.pagoId}/boleta`);
  P.evidencia("red", `${vp}-consulta-posterior.json`, cli.desde(m), `Consulta posterior autorizada del pedido y la boleta (${vp})`, `pedido=${out.pedidoId}`);
  const sql = D.sql(SQL_PEDIDO(out.pedidoId));
  P.evidencia("sql", `${vp}-bd-pedido-pago-boleta.txt`, sql, `Persistencia del pedido, detalle, pago y boleta (${vp})`, `pedido=${out.pedidoId}`);
  const estadoBd = D.sqlValor(`SELECT estado FROM fk_orders.pedidos WHERE pedido_id='${out.pedidoId}';`);
  const pagoBd = D.sqlValor(`SELECT estado FROM fk_payments.pagos WHERE pago_id='${out.pagoId}';`);
  const folioBd = D.sqlValor(`SELECT folio FROM fk_payments.boletas WHERE pago_id='${out.pagoId}';`);
  const totalBd = Number(D.sqlValor(`SELECT total FROM fk_orders.pedidos WHERE pedido_id='${out.pedidoId}';`));
  const motivoBd = D.sqlValor(`SELECT motivo_anulacion FROM fk_orders.detalles WHERE pedido_id='${out.pedidoId}' AND estado='ANULADO';`);
  await esperar(800);
  const cids = (m2) => out.red.filter(m2).map((x) => x.cid).filter(Boolean);
  const cidPedido = cids((x) => x.metodo === "POST" && x.ruta === "/api/v1/orders")[0];
  const cidAnul = cids((x) => x.metodo === "PATCH" && /anulacion/.test(x.ruta))[0];
  const cidPago = cids((x) => x.metodo === "POST" && x.ruta === "/api/v1/payments")[0];
  const cidG01 = cids((x) => x.metodo === "POST" && x.ruta === "/api/v1/graphql")[0];
  if (cidPedido) P.evidencia("log", `${vp}-traza-crear-pedido.txt`, D.traza(["gateway", "auth", "orders", "clients", "inventory"], t0, cidPedido), `Crear pedido: gateway → auth → orders → clients/inventory → BD (${vp})`, `cid=${cidPedido}`);
  if (cidAnul) P.evidencia("log", `${vp}-traza-anulacion.txt`, D.traza(["gateway", "orders"], t0, cidAnul), `Anulación con motivo (${vp})`, `cid=${cidAnul}`);
  if (cidPago) P.evidencia("log", `${vp}-traza-iniciar-pago.txt`, D.traza(["gateway", "payments", "orders"], t0, cidPago), `Iniciar pago: payments obtiene el monto desde orders (${vp})`, `cid=${cidPago}`);
  if (cidG01) P.evidencia("log", `${vp}-traza-boleta-graphql.txt`, D.traza(["gateway", "graphql", "orders", "inventory", "payments"], t0, cidG01), `Boleta G01: agregación orders + inventory + payments (${vp})`, `cid=${cidG01}`);
  const aviso = D.logs("gateway", t0).filter((l) => /webhooks\/servipag|R11/.test(l));
  const avisoPay = D.logs("payments", t0).filter((l) => /webhooks\/servipag|PAGADO|boleta|outbox/i.test(l));
  P.evidencia("log", `${vp}-aviso-servipag.txt`, ["===== fk-gateway (R11) =====", ...aviso, "", "===== fk-payments =====", ...avisoPay].join("\n"), `Aviso firmado de Servipag → gateway → payments → orders (${vp})`, `pago=${out.pagoId}`);
  P.vincular(`pedido=${out.pedidoId}`, `pago=${out.pagoId}`, `folio=${out.folioUi}`, cidPedido && `cid=${cidPedido}`, cidPago && `cid=${cidPago}`, cidG01 && `cid=${cidG01}`);
  const num = (t) => Number(String(t || "").replace(/[^\d]/g, ""));
  const correo = (await ctx.A.correos("cliente@fukusuke.cl")).find((c) => c.subject && c.subject.includes(out.folioUi));
  if (correo) P.evidencia("correo", `${vp}-correo-boleta.json`, { para: correo.to, asunto: correo.subject, recibido: correo.recibido || correo.fecha || null }, `Boleta enviada por correo (bandeja del simulador) (${vp})`, `folio=${out.folioUi}`);
  const okUi = out.folioUi && out.folioUi === out.folioRecarga && out.folioUi === out.folioNuevaSesion && out.pdf.esPdf;
  const okApi = ped.status === 200 && ped.body.estado === "PAGADO" && bol.status === 200 && bol.body.folio === out.folioUi;
  const okBd = estadoBd === "PAGADO" && pagoBd === "APROBADO" && folioBd === out.folioUi && totalBd === ped.body.total && num(out.totalUi) === totalBd && num(out.totalBoletaUi) === totalBd && motivoBd === "Me equivoqué de bebida";
  P.paso(`${vp}: interfaz (folio igual tras recargar y en sesión nueva; PDF)`, okUi, `folio ${out.folioUi} / recarga ${out.folioRecarga} / sesión nueva ${out.folioNuevaSesion}; PDF ${out.pdf.nombre} ${out.pdf.bytes} B`);
  P.paso(`${vp}: API autorizada (R09, R13)`, okApi, `pedido ${ped.status} ${ped.body && ped.body.estado}; boleta ${bol.status} ${bol.body && bol.body.folio}`);
  P.paso(`${vp}: BD (pedidos, detalles, pagos, boletas)`, okBd, `pedido ${estadoBd} total ${totalBd} (UI carrito ${out.totalUi}, UI boleta ${out.totalBoletaUi}); pago ${pagoBd}; boleta ${folioBd}; motivo "${motivoBd}"`);
  P.paso(`${vp}: correo con la boleta (RF8)`, correo ? true : null, correo ? `asunto "${correo.subject}"` : "no visto en la bandeja del simulador (puede haber salido por Resend)");
  P.paso(`${vp}: errores de consola del navegador`, null, out.consola.length ? out.consola.slice(0, 3).join(" / ") : "ninguno");
  out.ok = okUi && okApi && okBd;
  return out;
}

module.exports = {
  async PR04(ctx, P) {
    const res = [];
    for (const vp of ctx.viewports) res.push(await compraUi(ctx, P, vp));
    // pedido pagado de referencia para PR08, PR09, PR11 y PR18 (aunque otra comprobación de PR04 haya fallado)
    const pagado = res.find((r) => r.ok) || res.find((r) => r.pedidoId && r.folioUi);
    if (pagado) ctx.est.compra = pagado;
    return { ok: res.length > 0 && res.every((r) => r.ok), observado: res.map((r) => `${r.vp}: ${r.ok ? `PAGADO, folio ${r.folioUi}, total ${r.totalUi}` : `FALLA ${r.error || ""}`}`).join(" | ") };
  },

  // PR05 — idempotencia de pedido, pago y aviso
  async PR05(ctx, P) {
    const { A, D } = ctx;
    const cli = ctx.nav.cliente;
    const m = cli.marca;
    const prods = (await cli.req("GET", "/api/v1/products?size=50")).body.items;
    const p = prods.find((x) => x.nombre === "California Roll") || prods[0];
    const body = { items: [{ productoId: p.id, cantidad: 1 }], direccionId: ctx.est.dirCliente };
    const clave = A.idem();
    const contar = () => Number(D.sqlValor("SELECT COUNT(*) FROM fk_orders.pedidos;"));
    const antes = contar();
    const r1 = await cli.req("POST", "/api/v1/orders", { body, headers: { "Idempotency-Key": clave } });
    const r2 = await cli.req("POST", "/api/v1/orders", { body, headers: { "Idempotency-Key": clave } });
    const despues = contar();
    const r3 = await cli.req("POST", "/api/v1/orders", { body: { ...body, items: [{ productoId: p.id, cantidad: 2 }] }, headers: { "Idempotency-Key": clave } });
    const r4 = await cli.req("POST", "/api/v1/orders", { body });
    P.paso("Pedido: misma clave → mismo pedidoId (Idempotent-Replayed)", r1.status === 201 && r2.status === 200 && r2.body.pedidoId === r1.body.pedidoId && r2.headers["idempotent-replayed"] === "true",
      `${r1.status} / ${r2.status} ${r2.headers["idempotent-replayed"] ? "replayed" : ""}`);
    P.paso("BD: un solo pedido nuevo", despues === antes + 1, `pedidos ${antes} → ${despues}`);
    P.paso("Misma clave con otro contenido → 409; sin clave → 400", r3.status === 409 && r4.status === 400, `${r3.status} ${r3.body && r3.body.error ? r3.body.error.code : ""} / ${r4.status}`);
    const pedidoId = r1.body.pedidoId;
    const kp = A.idem();
    const pg1 = await cli.req("POST", "/api/v1/payments", { body: { pedidoId, metodo: "SERVIPAG" }, headers: { "Idempotency-Key": kp } });
    const pg2 = await cli.req("POST", "/api/v1/payments", { body: { pedidoId, metodo: "SERVIPAG" }, headers: { "Idempotency-Key": kp } });
    const nPagos = Number(D.sqlValor(`SELECT COUNT(*) FROM fk_payments.pagos WHERE pedido_id='${pedidoId}';`));
    P.paso("Pago: reintento con la misma clave → mismo pagoId; 1 fila", pg1.status === 201 && pg2.status === 201 && pg2.body.pagoId === pg1.body.pagoId && nPagos === 1, `${pg1.status}/${pg2.status}; pagos del pedido ${nPagos}`);
    const tok = /\/pagar\/([0-9a-f]+)/.exec(pg1.body.redirectUrl)[1];
    const ap = await fetch(`${A.CONFIG.servipag}/pagar/${tok}/aprobar`, { method: "POST", headers: { Accept: "application/json" } }).then((x) => x.json());
    await esperar(600);
    const w = firmarWebhook({ transaccionId: ap.transaccionId, referencia: pg1.body.pagoId, monto: r1.body.total, estado: "APROBADO" });
    const anon = new A.Navegador("SERVIPAG (reenvío)");
    const dup = await anon.req("POST", "/api/v1/payments/webhooks/servipag", { raw: w.body, headers: { "X-Signature": w.header }, sinCsrf: true });
    const nBoletas = Number(D.sqlValor(`SELECT COUNT(*) FROM fk_payments.boletas WHERE pago_id='${pg1.body.pagoId}';`));
    P.paso("Aviso aprobado y reenviado → 200 sin segunda boleta", ap.avisoStatus === 200 && dup.status === 200 && nBoletas === 1, `aviso ${ap.avisoStatus}; reenvío ${dup.status}; boletas ${nBoletas}`);
    P.evidencia("red", "intercambios.json", [...cli.desde(m), { quien: "SERVIPAG sandbox", accion: "aprobar", respuesta: ap }, ...anon.desde(0)], "Solicitudes y respuestas (pedido, pago, aviso)", `pedido=${pedidoId}`);
    P.evidencia("sql", "bd-conteos.txt", D.sql(`SELECT COUNT(*) AS pedidos_con_la_clave FROM fk_orders.pedidos WHERE idempotency_key='${clave}';\n${SQL_PEDIDO(pedidoId)}`), "Persistencia: 1 pedido con la clave, 1 pago, 1 boleta", `pedido=${pedidoId}`);
    await esperar(500);
    P.evidencia("log", "traza-reintento-pedido.txt", D.traza(["gateway", "orders"], ctx.desde, r2.cid), "Reintento: orders responde el pedido previo", `cid=${r2.cid}`);
    P.evidencia("log", "traza-aviso-duplicado.txt", D.traza(["gateway", "payments"], ctx.desde, dup.cid), "Aviso repetido sin efectos", `cid=${dup.cid}`);
    P.vincular(`pedido=${pedidoId}`, `pago=${pg1.body.pagoId}`, `cid=${r2.cid}`, `cid=${dup.cid}`);
    ctx.est.pedidoPagadoApi = { pedidoId, pagoId: pg1.body.pagoId, total: r1.body.total };
    ctx.est.cidEscritura = r1.cid; // escritura (R06 201) que PR18 busca en la bitácora
    return { ok: P.pasos.every((s) => s.ok !== false), observado: P.pasos.map((s) => `${s.texto}: ${s.detalle}`).join(" | ") };
  },

  // PR06 — validaciones y datos alterados
  async PR06(ctx, P) {
    const { A, D } = ctx;
    const cli = ctx.nav.cliente;
    const m = cli.marca;
    const prods = (await cli.req("GET", "/api/v1/products?size=50")).body.items;
    const p1 = prods.find((x) => x.nombre === "California Roll") || prods[0];
    const p2 = prods.find((x) => /Bebida Lata/.test(x.nombre)) || prods[1];
    const dir = ctx.est.dirCliente;
    const antes = Number(D.sqlValor("SELECT COUNT(*) FROM fk_orders.pedidos;"));
    const c0 = await cli.req("POST", "/api/v1/orders", { body: { items: [{ productoId: p1.id, cantidad: 0 }], direccionId: dir }, headers: { "Idempotency-Key": A.idem() } });
    const c21 = await cli.req("POST", "/api/v1/orders", { body: { items: [{ productoId: p1.id, cantidad: 21 }], direccionId: dir }, headers: { "Idempotency-Key": A.idem() } });
    const inex = await cli.req("POST", "/api/v1/orders", { body: { items: [{ productoId: A.idem(), cantidad: 1 }], direccionId: dir }, headers: { "Idempotency-Key": A.idem() } });
    const despues = Number(D.sqlValor("SELECT COUNT(*) FROM fk_orders.pedidos;"));
    P.paso("Cantidad 0 → 400; 21 → 400; producto inexistente → 409; sin filas nuevas", c0.status === 400 && c21.status === 400 && inex.status === 409 && antes === despues,
      `${c0.status} / ${c21.status} / ${inex.status} ${inex.body && inex.body.error ? inex.body.error.code : ""}; pedidos ${antes} → ${despues}`);
    const r = await cli.req("POST", "/api/v1/orders", { body: { items: [{ productoId: p1.id, cantidad: 2, precio: 1 }, { productoId: p2.id, cantidad: 1, precio: 1 }], total: 3, direccionId: dir },
      headers: { "Idempotency-Key": A.idem() } });
    const esperado = p1.precio * 2 + p2.precio;
    P.paso("Precio y total enviados por el navegador se ignoran", r.status === 201 && r.body.total === esperado, `${r.status}; total ${r.body.total} (esperado ${esperado}; enviado 3)`);
    const pago = await cli.req("POST", "/api/v1/payments", { body: { pedidoId: r.body.pedidoId, metodo: "SERVIPAG", monto: 1 }, headers: { "Idempotency-Key": A.idem() } });
    const montoBd = Number(D.sqlValor(`SELECT monto FROM fk_payments.pagos WHERE pago_id='${pago.body.pagoId}';`));
    P.paso("El monto del pago lo obtiene payments desde orders (monto enviado = 1 se ignora)", pago.status === 201 && montoBd === esperado, `${pago.status}; monto en BD ${montoBd}`);
    const anon = new A.Navegador("ATACANTE");
    const sinFirma = await anon.req("POST", "/api/v1/payments/webhooks/servipag", { raw: JSON.stringify({ transaccionId: `SP-FALSO-${Date.now()}`, referencia: pago.body.pagoId, monto: esperado, estado: "APROBADO" }), sinCsrf: true });
    const w = firmarWebhook({ transaccionId: `SP-ALTERADO-${Date.now()}`, referencia: pago.body.pagoId, monto: 1, estado: "APROBADO" });
    const montoMalo = await anon.req("POST", "/api/v1/payments/webhooks/servipag", { raw: w.body, headers: { "X-Signature": w.header }, sinCsrf: true });
    const ped = await cli.req("GET", `/api/v1/orders/${r.body.pedidoId}`);
    const boletas = Number(D.sqlValor(`SELECT COUNT(*) FROM fk_payments.boletas WHERE pedido_id='${r.body.pedidoId}';`));
    P.paso("Aviso sin firma → 401; aviso firmado con monto alterado → 409; pedido PENDIENTE_PAGO y sin boleta",
      sinFirma.status === 401 && montoMalo.status === 409 && ped.body.estado === "PENDIENTE_PAGO" && boletas === 0,
      `${sinFirma.status} / ${montoMalo.status} ${montoMalo.body && montoMalo.body.error ? montoMalo.body.error.code : ""}; pedido ${ped.body.estado}; boletas ${boletas}`);
    P.evidencia("red", "intercambios.json", [...cli.desde(m), ...anon.desde(0)], "Solicitudes inválidas y avisos alterados con sus respuestas", `pedido=${r.body.pedidoId}`);
    P.evidencia("sql", "bd-pedido-alterado.txt", D.sql(SQL_PEDIDO(r.body.pedidoId)), "El pedido sigue PENDIENTE_PAGO, pago PENDIENTE y sin boleta", `pedido=${r.body.pedidoId}`);
    await esperar(500);
    P.evidencia("log", "traza-monto-alterado.txt", D.traza(["gateway", "payments"], ctx.desde, montoMalo.cid), "payments rechaza el aviso con monto distinto (MONTO_DISTINTO)", `cid=${montoMalo.cid}`);
    P.vincular(`pedido=${r.body.pedidoId}`, `cid=${montoMalo.cid}`, `cid=${sinFirma.cid}`);
    ctx.est.pedidoPendiente = { pedidoId: r.body.pedidoId };
    return { ok: P.pasos.every((s) => s.ok !== false), observado: P.pasos.map((s) => `${s.texto}: ${s.detalle}`).join(" | ") };
  },

  // PR07 — orders detenido al iniciar el pago (UI) y recuperación
  async PR07(ctx, P) {
    const { A, D, UI } = ctx;
    const vp = ctx.viewports[0];
    const cli = ctx.nav.cliente;
    const prods = (await cli.req("GET", "/api/v1/products?size=50")).body.items;
    const { ctx: bctx, page, red } = await UI.contexto(vp);
    let pedidoId;
    try {
      await UI.login(page, "cliente", ctx.claves.cliente);
      await page.waitForSelector("#lista-productos .tarjeta-producto", { timeout: 15000 });
      await page.click(".tarjeta-producto:has-text('Gyozas') .btn-agregar").catch(async () => page.click(".tarjeta-producto .btn-agregar"));
      await page.goto(`${A.CONFIG.front}/carrito.php`);
      await page.waitForSelector("#direccion-entrega");
      await page.click("#btn-continuar");
      await page.waitForSelector("#lista-carrito:has-text('Pedido N°')", { timeout: 15000 });
      await page.click("#btn-continuar");
      await page.waitForURL(/\/pago\.php/, { timeout: 15000 });
      await UI.esperar(async () => (await page.textContent("#total-pago")) !== "$0", 10000);
      const post = red.find((x) => x.metodo === "POST" && x.ruta === "/api/v1/orders");
      pedidoId = post && post.cuerpo && post.cuerpo.pedidoId;
      if (!pedidoId) throw new Bloqueo("no se pudo crear el pedido previo desde la interfaz");
      P.vincular(`pedido=${pedidoId}`);
      await page.click(".opcion-pago:has-text('Servipag')");
      D.detener("orders");
      P.paso("docker stop fk-orders con pago.php abierto", true, D.salud("orders"));
      await page.click("button:has-text('Confirmar pago')");
      await page.waitForSelector("#mensaje-pago:not(.d-none)", { timeout: 15000 });
      const msg = (await page.textContent("#mensaje-pago")).trim();
      P.evidencia("captura", `${vp}-mensaje-orders-detenido.png`, await page.screenshot(), "pago.php muestra el error con orders detenido");
      const intento = red.filter((x) => x.metodo === "POST" && x.ruta === "/api/v1/payments").pop();
      const pagosBd = Number(D.sqlValor(`SELECT COUNT(*) FROM fk_payments.pagos WHERE pedido_id='${pedidoId}';`));
      // comprensible = dice que no se pudo y que se intente después, sin detalles internos (servicio, host, puerto)
      const interno = /dependencia|orders|payments|inventory|:\d{2,5}|127\.0\.0\.1|localhost|\bhttp/i.test(msg);
      P.paso("POST R10 → 503; sin fila en fk_payments.pagos", intento && intento.status === 503 && pagosBd === 0, `${intento ? intento.status : "-"}; pagos ${pagosBd}`);
      P.paso("Mensaje comprensible para el cliente y sin detalles internos", /no (fue posible|está disponible|pudimos|se pudo)|intenta/i.test(msg) && !interno, `"${msg}"${interno ? " (expone detalles internos)" : ""}`);
      P.vincular(intento && `cid=${intento.cid}`);
      await esperar(500);
      if (intento) P.evidencia("log", "traza-pago-sin-orders.txt", D.traza(["gateway", "payments"], ctx.desde, intento.cid), "payments no puede obtener el monto desde orders → 503", `cid=${intento.cid}`);
      P.evidencia("sql", "bd-sin-pago.txt", D.sql(`SELECT COUNT(*) AS pagos_del_pedido FROM fk_payments.pagos WHERE pedido_id='${pedidoId}';`), "Sin efecto en pagos mientras orders no está", `pedido=${pedidoId}`);
    } finally {
      D.iniciar("orders");
    }
    const sano = await D.esperarSalud("orders", 60000);
    P.paso("docker start fk-orders y salud", sano, D.salud("orders"));
    try {
      await page.click("button:has-text('Confirmar pago')");
      await page.waitForURL(/:8090\/pagar\//, { timeout: 20000 });
      await page.click("button:has-text('Pagar')");
      await page.waitForURL(/\/boleta\.php/, { timeout: 20000 });
      const ok = await page.waitForSelector("#sello-boleta:has-text('Pago confirmado')", { timeout: 25000 }).then(() => true).catch(() => false);
      P.evidencia("captura", `${vp}-boleta-tras-recuperar.png`, await page.screenshot({ fullPage: true }), "El mismo pedido se paga después de reiniciar orders");
      const estado = D.sqlValor(`SELECT estado FROM fk_orders.pedidos WHERE pedido_id='${pedidoId}';`);
      P.paso("Reintento desde la misma pantalla → pago aprobado y pedido PAGADO", ok && estado === "PAGADO", `sello ${ok ? "Pago confirmado" : "no"}; BD ${estado}`);
      P.evidencia("sql", "bd-despues.txt", D.sql(SQL_PEDIDO(pedidoId)), "Pedido y pago después de la recuperación", `pedido=${pedidoId}`);
    } finally {
      P.evidencia("red", `${vp}-red-navegador.json`, red, "Red del navegador durante la prueba");
      await bctx.close();
    }
    return { ok: P.pasos.every((s) => s.ok !== false), observado: P.pasos.map((s) => `${s.texto}: ${s.detalle}`).join(" | ") };
  },

  // PR08 — GraphQL: agregación, fallo parcial, permisos y límites
  async PR08(ctx, P) {
    const { A, D, UI } = ctx;
    const compra = ctx.est.compra || ctx.est.pedidoPagadoApi;
    if (!compra) throw new Bloqueo("no hay pedido pagado de PR04/PR05");
    const cli = ctx.nav.cliente;
    const m = cli.marca;
    const vars = { operationName: "ResumenPedido", variables: { pedidoId: compra.pedidoId } };
    const g1 = await cli.req("POST", "/api/v1/graphql", { body: vars });
    const d = g1.body && g1.body.data && g1.body.data.resumenPedido;
    const folioBd = D.sqlValor(`SELECT folio FROM fk_payments.boletas WHERE pedido_id='${compra.pedidoId}';`);
    const totalBd = Number(D.sqlValor(`SELECT total FROM fk_orders.pedidos WHERE pedido_id='${compra.pedidoId}';`));
    P.paso("G01 agrega orders (estado/total) + inventory (productos) + payments (folio), igual a la BD",
      g1.status === 200 && d && d.total === totalBd && d.pago && d.pago.folioBoleta === folioBd && d.items.every((i) => i.producto && i.producto.nombre) && !g1.body.errors,
      `${g1.status}; total ${d && d.total} (BD ${totalBd}); folio ${d && d.pago && d.pago.folioBoleta} (BD ${folioBd}); llamadas a inventory ${g1.body && g1.body.extensions ? g1.body.extensions.llamadasInventario : "-"}`);
    D.detener("inventory");
    let parcial;
    let uiAviso = null;
    try {
      parcial = await cli.req("POST", "/api/v1/graphql", { body: vars });
      const dp = parcial.body && parcial.body.data && parcial.body.data.resumenPedido;
      const marcado = parcial.status === 200 && dp && dp.items.every((i) => i.producto === null) && (parcial.body.errors || []).some((e) => e.extensions && e.extensions.code === "INVENTORY_UNAVAILABLE");
      P.paso("Con inventory detenido: respuesta parcial MARCADA (producto null + error INVENTORY_UNAVAILABLE)", marcado,
        `${parcial.status}; errores ${(parcial.body.errors || []).map((e) => e.extensions && e.extensions.code).join(",") || "ninguno"}`);
      if (compra.url) {
        const { ctx: bctx, page } = await UI.contexto(ctx.viewports[0]);
        try {
          await UI.login(page, "cliente", ctx.claves.cliente);
          await page.goto(compra.url);
          // PROTO-1.1: si la boleta no carga se registra como paso fallido con su captura (no interrumpe la prueba)
          const cargo = await page.waitForSelector("#sello-boleta:has-text('Pago confirmado')", { timeout: 20000 }).then(() => true).catch(() => false);
          if (cargo) await UI.esperar(async () => (await page.locator("#aviso-parcial:not(.d-none)").count()) > 0, 8000);
          uiAviso = await page.locator("#aviso-parcial:not(.d-none)").count() > 0 ? (await page.textContent("#aviso-parcial")).trim() : null;
          P.evidencia("captura", "ui-boleta-inventory-detenido.png", await page.screenshot({ fullPage: true }), "boleta.php con inventory detenido: debe avisar que faltan datos");
          P.paso("La boleta carga en la interfaz con inventory detenido", cargo, cargo ? "sello 'Pago confirmado' visible" : `no cargó en 20 s: "${(await page.textContent("#items-boleta")).replace(/\s+/g, " ").trim().slice(0, 80)}"`);
          P.paso("La interfaz no presenta la boleta parcial como completa (aviso visible)", !!uiAviso, uiAviso || "sin aviso visible");
        } finally { await bctx.close(); }
      }
    } finally { D.iniciar("inventory"); }
    await D.esperarSalud("inventory", 60000);
    const q1 = await cli.req("POST", "/api/v1/graphql", { body: { query: "{ __schema { types { name } } }" } });
    const profunda = `query ResumenPedido($pedidoId: ID!) { resumenPedido(pedidoId: $pedidoId) { items { producto { id nombre } } pago { pagoId } } }`;
    const q2 = await cli.req("POST", "/api/v1/graphql", { body: { operationName: "ResumenPedido", query: profunda, variables: { pedidoId: compra.pedidoId } } });
    const q3 = await cli.req("POST", "/api/v1/graphql", { body: { operationName: "ColaDespacho", variables: { first: 1000 } } });
    P.paso("Consulta libre/introspección y consulta distinta a la registrada → 400 OPERATION_NOT_ALLOWED", q1.status === 400 && q2.status === 400,
      `${q1.status} ${q1.body && q1.body.errors ? q1.body.errors[0].extensions.code : ""} / ${q2.status}`);
    P.paso("G02 (cola de despacho) como CLIENTE → 403", q3.status === 403, `${q3.status}`);
    const desp = ctx.nav.despacho;
    const md = desp.marca;
    const lim = await desp.req("POST", "/api/v1/graphql", { body: { operationName: "ColaDespacho", variables: { first: 1000 } } });
    const limRechazo = lim.body && lim.body.errors && lim.body.errors[0].extensions.code === "BAD_REQUEST" && !lim.body.data;
    P.paso("G02 con first=1000 (límite configurado 50) → error BAD_REQUEST sin datos", limRechazo, `${lim.status} ${lim.body && lim.body.errors ? lim.body.errors[0].extensions.code + " · " + lim.body.errors[0].message : ""}; data ${JSON.stringify(lim.body && lim.body.data)}`);
    const ajeno = ctx.nav.clienteB ? await ctx.nav.clienteB.req("POST", "/api/v1/graphql", { body: vars }) : null;
    if (ajeno) P.paso("G01 de un pedido ajeno → NOT_FOUND sin datos", ajeno.body && ajeno.body.data && ajeno.body.data.resumenPedido === null && ajeno.body.errors[0].extensions.code === "NOT_FOUND",
      `${ajeno.status} ${ajeno.body.errors ? ajeno.body.errors[0].extensions.code : ""}`);
    P.evidencia("red", "graphql.json", [...cli.desde(m), ...desp.desde(md), ...(ajeno ? ctx.nav.clienteB.historial.slice(-1) : [])], "Consultas GraphQL y respuestas (completa, parcial, rechazadas)", `pedido=${compra.pedidoId}`);
    await esperar(600);
    P.evidencia("log", "traza-g01.txt", D.traza(["gateway", "graphql", "orders", "inventory", "payments"], ctx.desde, g1.cid), "G01 completa", `cid=${g1.cid}`);
    P.evidencia("log", "traza-g01-parcial.txt", D.traza(["gateway", "graphql", "orders", "payments"], ctx.desde, parcial.cid), "G01 con inventory detenido", `cid=${parcial.cid}`);
    P.vincular(`pedido=${compra.pedidoId}`, `cid=${g1.cid}`, `cid=${parcial.cid}`);
    return { ok: P.pasos.every((s) => s.ok !== false), observado: P.pasos.map((s) => `${s.texto}: ${s.detalle}`).join(" | ") };
  },
};
