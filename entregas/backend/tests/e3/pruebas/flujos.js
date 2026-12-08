// Flujos del inventario fuera de los recorridos críticos: PR13–PR18 y PR22
const { Bloqueo, esperar } = require("../lib/comun");

const resumen = (P) => P.pasos.map((s) => `${s.texto}: ${s.detalle}`).join(" | ");
const todoOk = (P) => P.pasos.every((s) => s.ok !== false);
const hoy = (d = 0) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);

async function enlaceVerificacion(A, email, ms = 10000) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    const c = (await A.correos(email)).find((x) => /verificar=/.test(x.text || ""));
    if (c) return { correo: c, token: /verificar=([A-Za-z0-9_-]+)/.exec(c.text)[1], url: (/(https?:\/\/\S+verificar=[A-Za-z0-9_-]+)/.exec(c.text) || [])[1] };
    await esperar(400);
  }
  return null;
}

module.exports = {
  enlaceVerificacion,

  // PR13 — registro + verificación de correo desde la interfaz
  async PR13(ctx, P) {
    const { A, D, UI } = ctx;
    const res = [];
    for (const vp of ctx.viewports) {
      const sufijo = `${Date.now() % 100000000}`;
      const email = `e3.${ctx.run.toLowerCase()}.${vp}.${sufijo}@example.com`;
      const usuario = `e3${vp.slice(0, 3)}${sufijo}`.slice(0, 28);
      const run = A.runValido(40000000 + (Number(sufijo) % 9000000));
      const { ctx: bctx, page, red } = await UI.contexto(vp);
      try {
        await page.goto(`${A.CONFIG.front}/registro.php`);
        await page.click("button[data-bs-target='#tab-registro']");
        // RUN inválido: el servidor lo rechaza y la pantalla lo informa
        const llenar = async (runTxt) => {
          await page.fill("#reg-run", runTxt);
          await page.fill("#reg-nombre", "Valentina Soto (prueba E3)");
          await page.fill("#reg-direccion", "Av. Pajaritos 2450");
          await UI.esperar(async () => (await page.getAttribute("#reg-provincia", "readonly")) !== null, 8000);
          await page.selectOption("#reg-comuna", "Maipú");
          await page.fill("#reg-nacimiento", "1998-07-15");
          await page.selectOption("#reg-sexo", "F");
          await page.fill("#correo-registro", email);
          await page.fill("#reg-usuario", usuario);
          await page.fill("#reg-telefono", "+56 9 8765 4321");
          await page.fill("#reg-password", "ClaveSegura2026");
        };
        await llenar("12.345.678-0");
        await page.click("#tab-registro button.btn-principal");
        await page.waitForSelector("#mensaje-validacion.alerta-error", { timeout: 10000 });
        const msgRun = (await page.textContent("#mensaje-validacion")).trim();
        P.evidencia("captura", `${vp}-01-run-invalido.png`, await page.screenshot(), `RUN inválido: mensaje del servidor en registro.php (${vp})`);
        P.paso(`${vp}: RUN inválido → mensaje en pantalla`, /run/i.test(msgRun), msgRun.slice(0, 90));
        await llenar(run);
        await page.click("#tab-registro button.btn-principal");
        await page.waitForSelector("#mensaje-validacion:has-text('Te enviamos un correo')", { timeout: 15000 });
        await page.locator("#mensaje-validacion").scrollIntoViewIfNeeded();
        P.evidencia("captura", `${vp}-02-registro-enviado.png`, await page.screenshot(), `Registro aceptado: correo de verificación enviado (${vp})`);
        const post = red.find((x) => x.metodo === "POST" && x.ruta === "/api/v1/clients" && x.status === 201);
        const nav = new A.Navegador(`CLIENTE nuevo (${vp})`);
        const sinVerificar = await nav.req("POST", "/api/v1/auth/login", { body: { usuario, password: "ClaveSegura2026" } });
        const enlace = await enlaceVerificacion(A, email);
        if (!enlace) throw new Error("el correo de verificación no llegó a la bandeja del simulador");
        P.evidencia("correo", `${vp}-03-correo.json`, { para: enlace.correo.to, asunto: enlace.correo.subject, enlace: "[token enmascarado]" }, `Correo de verificación en la bandeja (${vp})`);
        await page.goto(`${A.CONFIG.front}/registro.php?verificar=${enlace.token}`);
        await page.waitForSelector("#panel-verificacion:has-text('Correo confirmado')", { timeout: 15000 });
        P.evidencia("captura", `${vp}-04-correo-confirmado.png`, await page.screenshot(), `Enlace abierto: cuenta activada (${vp})`);
        const reuso = await nav.req("POST", "/api/v1/clients/email-verification", { body: { token: enlace.token } });
        await UI.login(page, usuario, "ClaveSegura2026");
        const entro = page.url().includes("menu.php");
        P.evidencia("captura", `${vp}-05-login.png`, await page.screenshot(), `Login con el nombre de usuario (${vp})`);
        const dup = await nav.req("POST", "/api/v1/clients", { body: { run, nombre: "Duplicado", email: `dup.${email}`, usuario: `${usuario}d`.slice(0, 29), password: "ClaveSegura2026", telefono: "+56 9 5555 1234",
          fechaNacimiento: "1999-03-21", sexo: "F", direccion: { calle: "Av. Pajaritos", numero: "2020", comuna: "Maipú", provincia: "Santiago", region: "Metropolitana" } } });
        const bd = D.sql(`SELECT c.email, c.nombre, LEFT(HEX(c.run_cifrado), 24) AS run_cifrado_hex, c.run_hash IS NOT NULL AS tiene_hash FROM fk_clients.clientes c WHERE c.email='${email}';
SELECT email, usuario, rol, email_verificado, estado FROM fk_auth.cuentas WHERE email='${email}';`);
        const verificado = D.sqlValor(`SELECT email_verificado FROM fk_auth.cuentas WHERE email='${email}';`);
        const runPlano = D.sqlValor(`SELECT COUNT(*) FROM fk_clients.clientes WHERE email='${email}' AND (run_cifrado LIKE '%${run.slice(0, 5)}%');`);
        P.evidencia("sql", `${vp}-bd-cliente.txt`, bd, `Persistencia del cliente (RUN cifrado) y de la cuenta verificada (${vp})`, `email=${email}`);
        P.evidencia("red", `${vp}-red.json`, [...red, ...nav.desde(0)], `Red del navegador y llamadas de verificación (${vp})`);
        if (post) { await esperar(600); P.evidencia("log", `${vp}-traza-registro.txt`, D.traza(["gateway", "clients", "auth"], ctx.desde, post.cid), `Registro: gateway → clients → auth (cuenta) → correo (${vp})`, `cid=${post.cid}`); P.vincular(`cid=${post.cid}`); }
        const ok = post && sinVerificar.status === 403 && reuso.status === 410 && entro && dup.status === 409 && verificado === "1" && runPlano === "0";
        P.paso(`${vp}: registro 201 → login sin verificar 403 → enlace OK → reutilizado 410 → login OK; RUN duplicado 409; BD verificada y RUN cifrado`, ok,
          `${post ? post.status : "-"}; ${sinVerificar.status}; ${reuso.status}; login ${entro}; dup ${dup.status}; email_verificado=${verificado}; RUN en claro: ${runPlano}`);
        res.push(ok);
        if (ok && !ctx.nav.clienteB) { await nav.login(usuario, "ClaveSegura2026"); ctx.nav.clienteB = nav; ctx.est.clienteB = { email, usuario }; }
      } catch (e) {
        P.evidencia("captura", `${vp}-error.png`, await page.screenshot().catch(() => Buffer.alloc(0)), `Pantalla al fallar (${vp})`);
        P.paso(`${vp}: recorrido de registro`, false, e.message);
        res.push(false);
      } finally { await bctx.close(); }
    }
    return { ok: res.every(Boolean), observado: resumen(P) };
  },

  // PR14 — despacho en vivo por gRPC desde la interfaz
  async PR14(ctx, P) {
    const { A, D, UI } = ctx;
    const vp = ctx.viewports[0];
    const t0 = new Date(Date.now() - 1000).toISOString();
    const { ctx: bctx, page, red } = await UI.contexto(vp);
    await page.addInitScript(() => { window.print = () => {}; }); // el diálogo de impresión no se abre en pruebas
    try {
      await UI.login(page, "despacho", ctx.claves.despacho);
      await page.goto(`${A.CONFIG.front}/despacho.php`);
      const vivo = await UI.esperar(async () => /En vivo/.test(await page.textContent("#estado-vivo")), 15000);
      P.paso("despacho.php conectada en vivo (R42 → gRPC StreamKitchenOrders → SSE)", vivo, (await page.textContent("#estado-vivo")).trim());
      P.evidencia("captura", "01-cola-en-vivo.png", await page.screenshot(), "Cola de cocina conectada en vivo");
      const compra = await A.comprarYPagar(ctx.nav.cliente, { direccionId: ctx.est.dirCliente });
      if (!compra.ok) throw new Error(`no se pudo pagar el pedido de prueba: ${compra.paso || compra.estado}`);
      const corto = compra.pedidoId.slice(0, 8).toUpperCase();
      P.vincular(`pedido=${compra.pedidoId}`);
      const t = Date.now();
      const llego = await UI.esperar(async () => (await page.locator(`.tarjeta-despacho:has-text('${corto}')`).count()) > 0, 10000);
      P.paso("El pedido pagado aparece sin recargar (evento NUEVO)", llego, `${llego ? `${Date.now() - t} ms después del pago` : "no apareció en 10 s"}; pedido ${corto}`);
      const tarjeta = page.locator(`.tarjeta-despacho:has-text('${corto}')`);
      if (llego) await tarjeta.scrollIntoViewIfNeeded();
      P.evidencia("captura", "02-pedido-nuevo.png", await page.screenshot(), "La tarjeta del pedido nuevo llega por gRPC/SSE (aviso arriba y tarjeta en la cola)", `pedido=${compra.pedidoId}`);
      const malo = await ctx.nav.despacho.req("PATCH", `/api/v1/orders/${compra.pedidoId}/estado`, { body: { estado: "ENTREGADO" } });
      P.paso("Transición inválida PAGADO → ENTREGADO → 409", malo.status === 409, `${malo.status}`);
      const pasos = [["Tomar e imprimir orden", "En preparación", "EN_PREPARACION"], ["Entregar a chofer", "En camino", "EN_CAMINO"]];
      for (const [boton, etiqueta, estado] of pasos) {
        await page.click(`.tarjeta-despacho:has-text('${corto}') button:has-text('${boton}')`);
        const ok = await UI.esperar(async () => (await page.locator(`.tarjeta-despacho:has-text('${corto}') .estado-badge:has-text('${etiqueta}')`).count()) > 0, 10000);
        const bd = D.sqlValor(`SELECT estado FROM fk_orders.pedidos WHERE pedido_id='${compra.pedidoId}';`);
        P.paso(`Botón "${boton}" → ${estado} en pantalla y en la BD`, ok && bd === estado, `pantalla ${ok}; BD ${bd}`);
        await tarjeta.scrollIntoViewIfNeeded().catch(() => {});
        P.evidencia("captura", `03-${estado.toLowerCase()}.png`, await page.screenshot(), `Estado ${estado} reflejado en la cola`);
      }
      await page.click(`.tarjeta-despacho:has-text('${corto}') button:has-text('Marcar entregado')`);
      const salio = await UI.esperar(async () => (await page.locator(`.tarjeta-despacho:has-text('${corto}')`).count()) === 0, 10000);
      const bdFin = D.sqlValor(`SELECT estado FROM fk_orders.pedidos WHERE pedido_id='${compra.pedidoId}';`);
      P.paso("Marcar entregado → sale de la cola (SALE_DE_COLA) y queda ENTREGADO", salio && bdFin === "ENTREGADO", `sale ${salio}; BD ${bdFin}`);
      P.evidencia("captura", "04-entregado.png", await page.screenshot(), "El pedido entregado sale de la cola");
      P.evidencia("sql", "bd-pedido-y-ordenes.txt", D.sql(`SELECT pedido_id, estado, pagado_en FROM fk_orders.pedidos WHERE pedido_id='${compra.pedidoId}';\nSELECT * FROM fk_orders.ordenes_despacho WHERE pedido_id='${compra.pedidoId}';`), "Persistencia de estados y orden de despacho", `pedido=${compra.pedidoId}`);
      await esperar(600);
      P.evidencia("log", "orders-grpc.txt", D.logs("orders", t0).filter((l) => /gRPC|StreamKitchenOrders|NUEVO|CAMBIO_ESTADO|SALE_DE_COLA/.test(l)).join("\n"), "fk-orders: servidor gRPC (snapshot, NUEVO, CAMBIO_ESTADO, SALE_DE_COLA)");
      P.evidencia("log", "gateway-grpc.txt", D.logs("gateway", t0).filter((l) => /gRPC|R42|kitchen/.test(l)).join("\n"), "fk-gateway: cliente gRPC y reenvío SSE al navegador");
    } finally {
      P.evidencia("red", "red-navegador.json", red, "Red del navegador (R42 y R18)");
      await bctx.close();
    }
    return { ok: todoOk(P), observado: resumen(P) };
  },

  // PR15 — reporte de ventas con la venta nueva y exportación
  async PR15(ctx, P) {
    await ctx.sesion("despacho", "dueno"); // sesión única del personal (ver ejecutar.js)
    const { A, D, UI } = ctx;
    const { dueno, despacho } = ctx.nav;
    const m = dueno.marca;
    const desde = hoy(-1); const hasta = hoy(1);
    const esperadoN = Number(D.sqlValor(`SELECT COUNT(*) FROM fk_orders.pedidos WHERE pagado_en IS NOT NULL AND DATE(pagado_en) BETWEEN '${desde}' AND '${hasta}';`));
    const esperadoT = Number(D.sqlValor(`SELECT COALESCE(SUM(total),0) FROM fk_orders.pedidos WHERE pagado_en IS NOT NULL AND DATE(pagado_en) BETWEEN '${desde}' AND '${hasta}';`));
    let r; const t = Date.now();
    for (let i = 0; i < 40; i++) {
      r = await dueno.req("GET", `/api/v1/reports/sales?desde=${desde}&hasta=${hasta}`);
      if (r.status === 200 && r.body.cantidadPedidos === esperadoN && r.body.totalVentas === esperadoT) break;
      await esperar(1000);
    }
    const fresco = r.status === 200 && r.body.cantidadPedidos === esperadoN && r.body.totalVentas === esperadoT;
    P.paso("R19 coincide con los pedidos pagados en fk_orders (frescura de la ingesta por outbox)", fresco,
      `${r.status}: ${r.body.cantidadPedidos} pedidos / $${r.body.totalVentas}; BD ${esperadoN} / $${esperadoT}; ${Math.round((Date.now() - t) / 1000)} s de espera`);
    const sinPII = !/@|\brun\b|calle/i.test(JSON.stringify(r.body));
    P.paso("Reporte sin datos personales", sinPII, sinPII ? "sin correo, RUN ni dirección" : "CONTIENE datos personales");
    const r2 = await despacho.req("GET", `/api/v1/reports/sales?desde=${desde}&hasta=${hasta}`);
    const r3 = await dueno.req("GET", "/api/v1/reports/sales?desde=2024-01-01&hasta=2026-12-08");
    P.paso("DESPACHO → 403; rango > 366 días → 400", r2.status === 403 && r3.status === 400, `${r2.status} / ${r3.status}`);
    P.evidencia("mongo", "mongo-ventas.txt", D.mongo(`db = db.getSiblingDB("fk_analytics"); printjson(db.getCollectionNames()); db.getCollectionNames().forEach(c => print(c + ": " + db[c].countDocuments()));`), "MongoDB fk_analytics: colecciones y documentos (ingesta desde orders)");
    P.evidencia("sql", "bd-pagados.txt", D.sql(`SELECT COUNT(*) AS pedidos_pagados, SUM(total) AS total FROM fk_orders.pedidos WHERE pagado_en IS NOT NULL AND DATE(pagado_en) BETWEEN '${desde}' AND '${hasta}';`), "Referencia en la base transaccional");
    const { ctx: bctx, page } = await UI.contexto(ctx.viewports[0]);
    try {
      await UI.login(page, "dueno", ctx.claves.dueno);
      await page.goto(`${A.CONFIG.front}/admin.php#reporte`);
      await page.waitForSelector("#tab-reporte.show.active", { timeout: 15000 });
      await page.fill("#rep-desde", desde); await page.fill("#rep-hasta", hasta);
      await page.click("#tab-reporte button:has-text('Consultar')");
      await page.waitForSelector("#reporte .tarjeta-info", { timeout: 15000 });
      await page.waitForTimeout(1200);
      P.evidencia("captura", "ui-reporte.png", await page.screenshot({ fullPage: true }), "admin.php → Reporte de ventas (dueño)");
      const textoUi = await page.textContent("#reporte");
      const enUi = textoUi.replace(/\./g, "").includes(String(esperadoT));
      P.paso("La pantalla muestra el total del reporte", enUi, enUi ? `incluye $${esperadoT}` : `no se encontró ${esperadoT} en la pestaña`);
      for (const f of ["pdf", "xlsx"]) {
        const [d] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.click(`#btn-rep-${f}`)]);
        const buf = require("fs").readFileSync(await d.path());
        const okF = f === "pdf" ? buf.subarray(0, 5).toString() === "%PDF-" : buf.subarray(0, 2).toString() === "PK";
        P.evidencia("archivo", d.suggestedFilename(), buf, `Reporte descargado desde la interfaz (${f.toUpperCase()})`);
        P.paso(`Descarga ${f.toUpperCase()} (R33)`, okF, `${d.suggestedFilename()} ${buf.length} B`);
      }
    } finally { await bctx.close(); }
    P.evidencia("red", "intercambios.json", [...dueno.desde(m), ...despacho.historial.slice(-1)], "Consultas al reporte (incluye esperas de consistencia)");
    P.vincular(`cid=${r.cid}`);
    return { ok: todoOk(P), observado: resumen(P) };
  },

  // PR16 — privilegios editables sin escalamiento
  async PR16(ctx, P) {
    await ctx.sesion("admin", "dueno"); // sesión única del personal (ver ejecutar.js)
    const { D } = ctx;
    const { admin, dueno } = ctx.nav;
    const m1 = admin.marca; const m2 = dueno.marca;
    const roles = await admin.req("GET", "/api/v1/roles");
    const permisosDueno = roles.body.roles.find((r) => r.rol === "DUENO").permisos;
    const yaTiene = permisosDueno.includes("clientes.ver");
    const base = permisosDueno.filter((x) => x !== "clientes.ver");
    const antes = await dueno.req("GET", "/api/v1/clients?size=1");
    const escalar = await dueno.req("PUT", "/api/v1/roles/DUENO/permisos", { body: { permisos: [...base, "clientes.ver"] } });
    const dar = await admin.req("PUT", "/api/v1/roles/DUENO/permisos", { body: { permisos: [...base, "clientes.ver"] } });
    const enBd = D.sqlValor("SELECT COUNT(*) FROM fk_auth.rol_permisos WHERE rol='DUENO' AND permiso='clientes.ver';");
    await dueno.req("POST", "/api/v1/auth/refresh", { body: {} });
    const con = await dueno.req("GET", "/api/v1/clients?size=5");
    const quitar = await admin.req("PUT", "/api/v1/roles/DUENO/permisos", { body: { permisos: yaTiene ? [...base, "clientes.ver"] : base } });
    const enBd2 = D.sqlValor("SELECT COUNT(*) FROM fk_auth.rol_permisos WHERE rol='DUENO' AND permiso='clientes.ver';");
    await dueno.req("POST", "/api/v1/auth/refresh", { body: {} });
    const despues = await dueno.req("GET", "/api/v1/clients?size=1");
    const enmascarado = con.status === 200 && con.body.items.every((c) => !c.run || /\*/.test(c.run));
    P.paso("Dueño sin clientes.ver → 403 y no puede dárselo (403)", antes.status === 403 && escalar.status === 403, `${antes.status} / ${escalar.status}`);
    P.paso("ADMIN se lo da → fila en fk_auth.rol_permisos; dueño ve clientes (RUN enmascarado)", dar.status === 200 && enBd === "1" && enmascarado, `${dar.status}; BD ${enBd}; lista ${con.status} (${con.body && con.body.items ? con.body.items.length : 0} filas, RUN enmascarado ${enmascarado})`);
    P.paso("ADMIN lo quita → fila eliminada; dueño vuelve a 403", quitar.status === 200 && enBd2 === "0" && despues.status === 403, `${quitar.status}; BD ${enBd2}; ${despues.status}`);
    P.evidencia("red", "intercambios.json", [...admin.desde(m1), ...dueno.desde(m2)], "Cambios de privilegios y su efecto");
    P.evidencia("sql", "bd-rol-permisos.txt", D.sql("SELECT rol, permiso FROM fk_auth.rol_permisos WHERE rol='DUENO' ORDER BY permiso;"), "Permisos del rol DUENO al terminar (restaurados)");
    await esperar(600);
    P.evidencia("log", "traza-escalamiento.txt", D.traza(["gateway", "auth"], ctx.desde, escalar.cid), "Auth rechaza el autoescalamiento del dueño", `cid=${escalar.cid}`);
    P.vincular(`cid=${escalar.cid}`, `cid=${dar.cid}`, `cid=${quitar.cid}`);
    return { ok: todoOk(P), observado: resumen(P) };
  },

  // PR17 — depósito confirmado por el personal
  async PR17(ctx, P) {
    await ctx.sesion("admin"); // sesión única del personal (ver ejecutar.js)
    const { A, D } = ctx;
    const { cliente, admin } = ctx.nav;
    const m1 = cliente.marca; const m2 = admin.marca;
    const prods = (await cliente.req("GET", "/api/v1/products?size=50")).body.items;
    const p = prods.find((x) => /Temaki/.test(x.nombre)) || prods[2];
    const op = `OP-${ctx.run}-${Date.now() % 1000000}`;
    const ped = await cliente.req("POST", "/api/v1/orders", { body: { items: [{ productoId: p.id, cantidad: 1 }], direccionId: ctx.est.dirCliente }, headers: { "Idempotency-Key": A.idem() } });
    const pago = await cliente.req("POST", "/api/v1/payments", { body: { pedidoId: ped.body.pedidoId, metodo: "DEPOSITO" }, headers: { "Idempotency-Key": A.idem() } });
    const pend = await admin.req("GET", "/api/v1/payments/pendientes");
    const c1 = await cliente.req("POST", `/api/v1/payments/${pago.body.pagoId}/confirmacion`, { body: { numeroOperacion: op, fechaDeposito: hoy() } });
    const c2 = await admin.req("POST", `/api/v1/payments/${pago.body.pagoId}/confirmacion`, { body: { numeroOperacion: op, fechaDeposito: hoy() } });
    const ped2 = await cliente.req("POST", "/api/v1/orders", { body: { items: [{ productoId: p.id, cantidad: 2 }], direccionId: ctx.est.dirCliente }, headers: { "Idempotency-Key": A.idem() } });
    const pago2 = await cliente.req("POST", "/api/v1/payments", { body: { pedidoId: ped2.body.pedidoId, metodo: "DEPOSITO" }, headers: { "Idempotency-Key": A.idem() } });
    const c3 = await admin.req("POST", `/api/v1/payments/${pago2.body.pagoId}/confirmacion`, { body: { numeroOperacion: op, fechaDeposito: hoy() } });
    await esperar(500);
    const estado = D.sqlValor(`SELECT estado FROM fk_orders.pedidos WHERE pedido_id='${ped.body.pedidoId}';`);
    P.paso("Pago DEPOSITO pendiente con instrucciones y visible para el ADMIN", pago.status === 201 && !!pago.body.instruccionesDeposito && pend.body.some((x) => x.pagoId === pago.body.pagoId), `${pago.status}; pendientes ${pend.body.length}`);
    P.paso("CLIENTE no confirma (403); ADMIN confirma (200, folio)", c1.status === 403 && c2.status === 200 && /^B-\d{6}$/.test(c2.body.folioBoleta), `${c1.status} / ${c2.status} ${c2.body.folioBoleta || ""}`);
    P.paso("Pedido PAGADO en la BD; N° de operación repetido → 422", estado === "PAGADO" && c3.status === 422, `BD ${estado}; repetido ${c3.status}`);
    P.evidencia("red", "intercambios.json", [...cliente.desde(m1), ...admin.desde(m2)], "Pago por depósito y confirmación", `pedido=${ped.body.pedidoId}`);
    P.evidencia("sql", "bd-deposito.txt", D.sql(`SELECT pago_id, metodo, estado, monto FROM fk_payments.pagos WHERE pedido_id IN ('${ped.body.pedidoId}','${ped2.body.pedidoId}');
SELECT numero_operacion, pago_id, fecha_deposito FROM fk_payments.depositos_confirmados WHERE numero_operacion='${op}';
SELECT pedido_id, estado FROM fk_orders.pedidos WHERE pedido_id IN ('${ped.body.pedidoId}','${ped2.body.pedidoId}');`), "Persistencia del depósito confirmado", `pedido=${ped.body.pedidoId}`);
    P.evidencia("log", "traza-confirmacion.txt", D.traza(["gateway", "auth", "payments", "orders"], ctx.desde, c2.cid), "Confirmación: payments aprueba y orders marca PAGADO", `cid=${c2.cid}`);
    P.vincular(`pedido=${ped.body.pedidoId}`, `cid=${c2.cid}`);
    return { ok: todoOk(P), observado: resumen(P) };
  },

  // PR18 — bitácora con el mismo identificador de correlación
  async PR18(ctx, P) {
    await ctx.sesion("admin"); // sesión única del personal (ver ejecutar.js)
    const { D } = ctx;
    const { admin } = ctx.nav;
    const cEscritura = ctx.est.cidEscritura;
    const cRechazo = ctx.est.cid403;
    if (!cEscritura || !cRechazo) throw new Bloqueo("faltan los cid de PR04/PR05 (escritura) o PR10 (rechazo)");
    let a = null; let b = null;
    for (let i = 0; i < 20 && !(a && b); i++) {
      const ra = await admin.req("GET", `/api/v1/audit?correlationId=${cEscritura}`);
      const rb = await admin.req("GET", `/api/v1/audit?correlationId=${cRechazo}`);
      a = ra.body && ra.body.items && ra.body.items[0]; b = rb.body && rb.body.items && rb.body.items[0];
      if (!(a && b)) await esperar(500);
    }
    P.paso("La escritura (crear pedido) está en R32 con su cid, ruta, estado y rol", a && a.ruta === "R06" && a.status === 201 && a.actor && a.actor.rol === "CLIENTE", a ? `${a.ruta} ${a.status} ${a.resultado} rol ${a.actor.rol}` : "no registrada");
    P.paso("El rechazo 403 está en R32 como RECHAZADO", b && b.status === 403 && b.resultado === "RECHAZADO", b ? `${b.ruta} ${b.status} ${b.resultado} ${b.motivo}` : "no registrado");
    const mg = D.mongo(`db = db.getSiblingDB("fk_auditoria"); db.eventos.find({ correlationId: { $in: ["${cEscritura}", "${cRechazo}"] } }).forEach(d => printjson(d));`);
    const sinPII = !/@|calle|"password"|"cookie"|"email"/i.test(mg);
    P.paso("En MongoDB fk_auditoria con los mismos cid y sin datos personales (IP en hash)", /ipHash/.test(mg) && sinPII, sinPII ? "sin correo, dirección, contraseña ni cookies" : "CONTIENE datos personales");
    P.evidencia("mongo", "mongo-auditoria.txt", mg, "Documentos de fk_auditoria.eventos de esos cid", `cid=${cEscritura}`);
    P.evidencia("red", "intercambios.json", admin.historial.slice(-2), "Consulta de la bitácora por correlationId (R32)");
    P.vincular(`cid=${cEscritura}`, `cid=${cRechazo}`);
    return { ok: todoOk(P), observado: resumen(P) };
  },

  // PR22 — validaciones y mensajes en móvil y escritorio
  async PR22(ctx, P) {
    const { A, UI } = ctx;
    for (const vp of ctx.viewports) {
      const { ctx: bctx, page, red } = await UI.contexto(vp);
      try {
        await page.goto(`${A.CONFIG.front}/registro.php`);
        await page.fill("#login-email", "cliente");
        await page.fill("#login-password", "clave-incorrecta-e3");
        await page.click("#tab-login button.btn-principal");
        await page.waitForSelector("#mensaje-login:not(.d-none)", { timeout: 10000 });
        const msg = (await page.textContent("#mensaje-login")).trim();
        const r = red.find((x) => x.ruta === "/api/v1/auth/login");
        P.evidencia("captura", `${vp}-login-erroneo.png`, await page.screenshot(), `Login con clave errónea (${vp})`, r && `cid=${r.cid}`);
        P.paso(`${vp}: clave errónea → mensaje y sin sesión`, r && r.status === 401 && msg.length > 5 && page.url().includes("registro.php"), `${r ? r.status : "-"}: "${msg.slice(0, 70)}"`);
        if (vp === "movil") {
          const toggler = page.locator(".navbar-toggler");
          const visibleAntes = await page.locator("#menuPrincipal").isVisible();
          await toggler.click();
          await page.waitForTimeout(600);
          const visibleDespues = await page.locator("#menuPrincipal").isVisible();
          P.evidencia("captura", `${vp}-menu-abierto.png`, await page.screenshot(), "Menú colapsado abierto con el botón (móvil)");
          P.paso("móvil: el menú colapsado se abre con el botón", !visibleAntes && visibleDespues, `antes ${visibleAntes}; después ${visibleDespues}`);
        }
        await page.goto(`${A.CONFIG.front}/carrito.php`);
        const vacio = await page.waitForSelector("#carrito-vacio:not(.d-none)", { timeout: 10000 }).then(() => true).catch(() => false);
        P.evidencia("captura", `${vp}-carrito-vacio.png`, await page.screenshot(), `Carrito vacío (${vp})`);
        P.paso(`${vp}: carrito vacío avisa`, vacio, vacio ? "Tu carrito está vacío" : "sin aviso");
        await page.goto(`${A.CONFIG.front}/registro.php`);
        await page.click("button[data-bs-target='#tab-registro']");
        await page.click("#tab-registro button.btn-principal");
        await page.waitForTimeout(300);
        const invalidos = await page.$$eval("#tab-registro form :invalid", (els) => els.map((e) => e.id).filter(Boolean));
        P.evidencia("captura", `${vp}-registro-vacio.png`, await page.screenshot(), `Registro vacío: el navegador marca los obligatorios (${vp})`);
        const post = red.some((x) => x.metodo === "POST" && x.ruta === "/api/v1/clients");
        P.paso(`${vp}: registro vacío no se envía y marca campos obligatorios`, invalidos.length >= 8 && !post, `${invalidos.length} campos inválidos; envío al servidor: ${post}`);
      } finally { await bctx.close(); }
    }
    return { ok: todoOk(P), observado: resumen(P) };
  },
};
