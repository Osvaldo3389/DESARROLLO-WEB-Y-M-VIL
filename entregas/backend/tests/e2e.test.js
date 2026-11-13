// Pruebas de integración y seguridad contra el backend levantado (a través del API Gateway).
// Ejecutar con el sistema levantado (npm run start:bg):  npm test
const { describe, it, after } = require("node:test");
const assert = require("node:assert/strict");
const { execSync } = require("child_process");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const jwt = require("jsonwebtoken");
const H = require("./helpers");

const ROOT = path.join(__dirname, "..");
const pass = (ref) => H.secreto(ref);
const estado = {};

describe("Fukusuke backend — integración y seguridad", { concurrency: false }, () => {
  const anon = new H.Navegador("VISITANTE");
  const clienteA = new H.Navegador("CLIENTE A");
  const clienteB = new H.Navegador("CLIENTE B");
  const admin = new H.Navegador("ADMIN");
  const despacho = new H.Navegador("DESPACHO");
  const dueno = new H.Navegador("DUENO");

  after(async () => { H.guardar(); (await H.db()).end(); await H.cerrarMongo(); });

  it("preparación: sesiones del personal y del cliente demo", async () => {
    const [[{ demo }]] = await (await H.db()).query("SELECT COUNT(*) AS demo FROM fk_auth.cuentas WHERE email = 'cliente001@example.com'");
    assert.ok(demo, "Faltan los datos ficticios de prueba: ejecuta  npm run seed:demo  antes de  npm test");
    await admin.login("admin@fukusuke.cl", pass("seed-admin-password"));
    await despacho.login("despacho@fukusuke.cl", pass("seed-despacho-password"));
    await dueno.login("dueno@fukusuke.cl", pass("seed-dueno-password"));
    await clienteB.login("cliente001@example.com", pass("seed-cliente-password"));
    const r = await anon.req("GET", "/api/v1/products?size=50");
    estado.productos = r.body.items;
    assert.equal(r.status, 200);
  });

  it("V1 — acceso anónimo a la carta devuelve solo campos públicos", async () => {
    const r = await anon.req("GET", "/api/v1/products?categoria=rolls");
    const campos = Object.keys(r.body.items[0]).sort().join(",");
    const ok = r.status === 200 && !("disponible" in r.body.items[0]);
    H.registrar("V1", "Acceso anónimo a la carta", "200, solo campos públicos", `${r.status}; campos: ${campos}`, ok);
    assert.ok(ok);
  });

  it("T02 — registro con RUN válido (201), duplicado (409) e inválido (400)", async () => {
    const email = `qa.${Date.now()}@example.com`;
    estado.nuevoEmail = email;
    const run = H.runValido(20000000 + (Date.now() % 7000000));
    const base = { run, nombre: "Prueba Integración", email, password: "ClaveSegura2026", telefono: "+56 9 5555 1234",
      fechaNacimiento: "1999-03-21", sexo: "F", direccion: { calle: "Av. Pajaritos", numero: "2020", comuna: "Maipú", provincia: "Santiago", region: "Metropolitana" } };
    const r1 = await anon.req("POST", "/api/v1/clients", { body: base });
    const r2 = await anon.req("POST", "/api/v1/clients", { body: { ...base, email: `otro.${email}` } });
    const r3 = await anon.req("POST", "/api/v1/clients", { body: { ...base, run: "12.345.678-0", email: `x.${email}` } });
    const ok = r1.status === 201 && r1.body.estado === "PENDIENTE_VERIFICACION" && r1.body.entregaCorreo === "sandbox" && !("run" in r1.body) && r2.status === 409 && r3.status === 400;
    H.registrar("T02", "Registro (RF5/RF6)", "201; RUN duplicado 409; RUN inválido 400", `${r1.status} / ${r2.status} / ${r3.status}`, ok);
    assert.ok(ok);
  });

  it("T03 — verificación de correo: enlace válido (200), reutilizado (410) y vencido (410)", async () => {
    const correo = await H.correoDe(estado.nuevoEmail);
    const token = /verificar=([A-Za-z0-9_-]+)/.exec(correo.text)[1];
    const sinVerificar = await clienteA.req("POST", "/api/v1/auth/login", { body: { email: estado.nuevoEmail, password: "ClaveSegura2026" } });
    const r1 = await anon.req("POST", "/api/v1/clients/email-verification", { body: { token } });
    const r2 = await anon.req("POST", "/api/v1/clients/email-verification", { body: { token } });
    // segundo registro con token vencido (se adelanta la fecha de expiración en la BD de prueba)
    const email2 = `qa2.${Date.now()}@example.com`;
    await anon.req("POST", "/api/v1/clients", { body: { run: H.runValido(30000000 + (Date.now() % 9000000)), nombre: "Prueba Vencida", email: email2, password: "ClaveSegura2026",
      telefono: "+56 9 5555 9999", fechaNacimiento: "2000-01-01", sexo: "M", direccion: { calle: "5 de Abril", numero: "10", comuna: "Maipú", provincia: "Santiago", region: "Metropolitana" } } });
    const token2 = /verificar=([A-Za-z0-9_-]+)/.exec((await H.correoDe(email2)).text)[1];
    await (await H.db()).query("UPDATE fk_clients.tokens_verificacion SET expira_en = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 HOUR) WHERE token_hash = SHA2(?, 256)", [token2]);
    const r3 = await anon.req("POST", "/api/v1/clients/email-verification", { body: { token: token2 } });
    const ok = sinVerificar.status === 403 && r1.status === 200 && r2.status === 410 && r3.status === 410;
    H.registrar("T03", "Verificación de correo (RF11)", "login sin verificar 403; enlace 200; reutilizado 410; vencido 410",
      `${sinVerificar.status}; ${r1.status}; ${r2.status}; ${r3.status}`, ok);
    assert.ok(ok);
    await clienteA.login(estado.nuevoEmail, "ClaveSegura2026");
    const me = await clienteA.req("GET", "/api/v1/clients/me");
    estado.dirA = me.body.direcciones[0].direccionId;
    estado.runEnmascarado = me.body.run;
  });

  it("V2 — operación protegida sin sesión → 401 en el gateway (no llega a orders)", async () => {
    const r = await anon.req("POST", "/api/v1/orders", { body: { items: [], direccionId: estado.dirA } });
    await H.espera(200);
    const llego = execSync(`grep -c "${r.correlationId}" ${ROOT}/.run/logs/orders.log || true`).toString().trim();
    const ok = r.status === 401 && llego === "0";
    H.registrar("V2", "Operación protegida sin sesión", "401; orders no recibe la solicitud", `${r.status}; registros en orders: ${llego}`, ok);
    assert.ok(ok);
  });

  it("T04 — el total lo calcula el servidor; precios enviados por el navegador se ignoran", async () => {
    const [p1, p2] = [estado.productos.find((p) => p.nombre === "California Roll"), estado.productos.find((p) => p.nombre === "Bebida Lata 350cc")];
    const r = await clienteA.req("POST", "/api/v1/orders", { body: { items: [{ productoId: p1.id, cantidad: 2, precio: 1 }, { productoId: p2.id, cantidad: 1, precio: 1 }], total: 3, direccionId: estado.dirA },
      headers: { "Idempotency-Key": crypto.randomUUID() } });
    const esperado = p1.precio * 2 + p2.precio;
    estado.pedidoA = r.body;
    const ok = r.status === 201 && r.body.total === esperado && r.body.estado === "PENDIENTE_PAGO";
    H.registrar("T04", "Crear pedido (S06)", `201; total ${esperado} (precio enviado = 1 se ignora)`, `${r.status}; total ${r.body.total}; ${r.body.estado}`, ok);
    assert.ok(ok);
  });

  it("T16 — reintento del mismo pedido con la misma Idempotency-Key: mismo pedido, sin duplicar", async () => {
    const p = estado.productos.find((x) => x.nombre === "California Roll");
    const body = { items: [{ productoId: p.id, cantidad: 1 }], direccionId: estado.dirA };
    const clave = crypto.randomUUID();
    const dbp = await H.db();
    const contar = async () => (await dbp.query("SELECT COUNT(*) AS n FROM fk_orders.pedidos"))[0][0].n;
    const antes = await contar();
    const r1 = await clienteA.req("POST", "/api/v1/orders", { body, headers: { "Idempotency-Key": clave } });
    const r2 = await clienteA.req("POST", "/api/v1/orders", { body, headers: { "Idempotency-Key": clave } });
    const despues = await contar();
    const r3 = await clienteA.req("POST", "/api/v1/orders", { body: { ...body, items: [{ productoId: p.id, cantidad: 2 }] }, headers: { "Idempotency-Key": clave } });
    const r4 = await clienteA.req("POST", "/api/v1/orders", { body });
    const ok = r1.status === 201 && r2.status === 200 && r2.body.pedidoId === r1.body.pedidoId && r2.headers.get("idempotent-replayed") === "true" &&
      despues === antes + 1 && r3.status === 409 && r3.body.error.code === "IDEMPOTENCY_CONFLICT" && r4.status === 400;
    H.registrar("T16", "Reintento de pedido sin duplicación (S06)", "1.º 201; reintento 200 mismo pedidoId (Idempotent-Replayed); 1 pedido creado; misma clave con otro contenido 409; sin clave 400",
      `${r1.status}; ${r2.status} ${r2.body.pedidoId === r1.body.pedidoId ? "mismo pedidoId" : "OTRO pedidoId"}; pedidos ${antes}→${despues}; ${r3.status}; ${r4.status}`, ok);
    assert.ok(ok);
  });

  it("V12 — sesión expirada: el gateway responde 401 TOKEN_EXPIRED antes de llegar a orders", async () => {
    // token con la firma real del Auth Service pero ya vencido (la clave se lee de secrets/, nunca se imprime)
    const real = jwt.decode(clienteA.cookies.fk_at);
    const clave = crypto.createPrivateKey(H.secreto("auth-jwt-private-key"));
    const kid = crypto.createHash("sha256").update(JSON.stringify(crypto.createPublicKey(clave).export({ format: "jwk" }))).digest("hex").slice(0, 16);
    const ahora = Math.floor(Date.now() / 1000);
    const vencido = jwt.sign({ rol: real.rol, nombre: real.nombre, iat: ahora - 960, exp: ahora - 60 }, clave,
      { algorithm: "RS256", keyid: kid, subject: real.sub, issuer: real.iss, audience: real.aud });
    const expirado = new H.Navegador("CLIENTE A (sesión expirada)");
    expirado.cookies = { fk_at: vencido, fk_csrf: clienteA.cookies.fk_csrf };
    const r = await expirado.req("GET", `/api/v1/orders/${estado.pedidoA.pedidoId}`);
    await H.espera(200);
    const llego = execSync(`grep -c "${r.correlationId}" ${ROOT}/.run/logs/orders.log || true`).toString().trim();
    const ok = r.status === 401 && r.body.error.code === "TOKEN_EXPIRED" && !("pedidoId" in r.body) && llego === "0";
    H.registrar("V12", "Sesión expirada", "401 TOKEN_EXPIRED en el gateway; orders no recibe la solicitud; sin datos del pedido",
      `${r.status} ${r.body.error ? r.body.error.code : ""}; registros en orders: ${llego}`, ok);
    assert.ok(ok);
  });

  it("T05 — S07 cambia cantidad y S08 anula con motivo conservando el ítem", async () => {
    const it0 = estado.pedidoA.items.find((i) => i.nombre === "California Roll");
    const itB = estado.pedidoA.items.find((i) => i.nombre === "Bebida Lata 350cc");
    const r1 = await clienteA.req("PUT", `/api/v1/orders/${estado.pedidoA.pedidoId}/items/${it0.itemId}`, { body: { cantidad: 3 } });
    const r0 = await clienteA.req("PATCH", `/api/v1/orders/${estado.pedidoA.pedidoId}/items/${itB.itemId}/anulacion`, { body: { motivo: "" } });
    const r2 = await clienteA.req("PATCH", `/api/v1/orders/${estado.pedidoA.pedidoId}/items/${itB.itemId}/anulacion`, { body: { motivo: "Me equivoqué de bebida" } });
    const anulado = r2.body.items.find((i) => i.itemId === itB.itemId);
    const ok = r1.status === 200 && r1.body.total === it0.precioUnitario * 3 + itB.precioUnitario && r0.status === 400 &&
      r2.status === 200 && anulado.estado === "ANULADO" && anulado.motivo === "Me equivoqué de bebida" && r2.body.total === it0.precioUnitario * 3;
    estado.pedidoA = r2.body;
    H.registrar("T05", "Modificar cantidad y anular con motivo (RF3)", "200; motivo vacío 400; ítem ANULADO con motivo y total recalculado",
      `${r1.status}; ${r0.status}; ${r2.status}; ítem ${anulado.estado}; total ${r2.body.total}`, ok);
    assert.ok(ok);
  });

  it("V4 — un cliente no puede ver el pedido de otro (404 sin datos)", async () => {
    const r = await clienteB.req("GET", `/api/v1/orders/${estado.pedidoA.pedidoId}`);
    const propio = await clienteA.req("GET", `/api/v1/orders/${estado.pedidoA.pedidoId}`);
    const ok = r.status === 404 && !JSON.stringify(r.body).includes(estado.pedidoA.pedidoId) && propio.status === 200;
    H.registrar("V4", "Pedido ajeno", "dueño 200; otro cliente 404 sin datos", `dueño ${propio.status}; ajeno ${r.status}`, ok);
    assert.ok(ok);
  });

  it("V6 — pago con datos alterados: monto ignorado, aviso sin firma 401, monto distinto 409", async () => {
    const key = crypto.randomUUID();
    const r = await clienteA.req("POST", "/api/v1/payments", { body: { pedidoId: estado.pedidoA.pedidoId, metodo: "SERVIPAG", monto: 1 }, headers: { "Idempotency-Key": key } });
    const rRepetida = await clienteA.req("POST", "/api/v1/payments", { body: { pedidoId: estado.pedidoA.pedidoId, metodo: "SERVIPAG" }, headers: { "Idempotency-Key": key } });
    const [[pago]] = await (await H.db()).query("SELECT monto FROM fk_payments.pagos WHERE pago_id = ?", [r.body.pagoId]);
    estado.pagoA = r.body;
    const sinFirma = await anon.req("POST", "/api/v1/payments/webhooks/servipag", { raw: JSON.stringify({ transaccionId: "SP-FALSO-1", referencia: r.body.pagoId, monto: 1, estado: "APROBADO" }) });
    const w = H.firmarWebhook({ transaccionId: "SP-FALSO-2", referencia: r.body.pagoId, monto: 1, estado: "APROBADO" });
    const montoMalo = await anon.req("POST", "/api/v1/payments/webhooks/servipag", { raw: w.body, headers: { "X-Signature": w.header } });
    const ped = await clienteA.req("GET", `/api/v1/orders/${estado.pedidoA.pedidoId}`);
    const ok = r.status === 201 && pago.monto === estado.pedidoA.total && rRepetida.status === 201 && rRepetida.body.pagoId === r.body.pagoId &&
      sinFirma.status === 401 && montoMalo.status === 409 && ped.body.estado === "PENDIENTE_PAGO";
    H.registrar("V6", "Pago con datos alterados", "monto = total del pedido; reintento idempotente; sin firma 401; monto distinto 409; pedido sigue PENDIENTE_PAGO",
      `monto ${pago.monto}; reintento mismo pagoId; ${sinFirma.status}; ${montoMalo.status}; ${ped.body.estado}`, ok);
    assert.ok(ok);
  });

  it("T06 + V8 — pago aprobado en sandbox → PAGADO, boleta y aviso duplicado sin efecto", async () => {
    const token = /\/pagar\/([0-9a-f]+)/.exec(estado.pagoA.redirectUrl)[1];
    const r = await fetch(`http://127.0.0.1:8090/pagar/${token}/aprobar`, { method: "POST", headers: { Accept: "application/json" } }).then((x) => x.json());
    H.evidencias.push({ quien: "SERVIPAG (sandbox)", method: "POST", ruta: "/api/v1/payments/webhooks/servipag (firmado)", status: r.avisoStatus, resumen: `transaccion ${r.transaccionId} ${r.estado}` });
    await H.espera(300);
    const ped = await clienteA.req("GET", `/api/v1/orders/${estado.pedidoA.pedidoId}`);
    // reenvío del mismo aviso (mismo transaccionId)
    const w = H.firmarWebhook({ transaccionId: r.transaccionId, referencia: estado.pagoA.pagoId, monto: estado.pedidoA.total, estado: "APROBADO" });
    const dup = await anon.req("POST", "/api/v1/payments/webhooks/servipag", { raw: w.body, headers: { "X-Signature": w.header } });
    const [[{ n }]] = await (await H.db()).query("SELECT COUNT(*) n FROM fk_payments.boletas WHERE pago_id = ?", [estado.pagoA.pagoId]);
    const bol = await clienteA.req("GET", `/api/v1/payments/${estado.pagoA.pagoId}/boleta`);
    estado.folioA = bol.body.folio;
    const correo = await H.correoDe(estado.nuevoEmail);
    const ok1 = r.avisoStatus === 200 && ped.body.estado === "PAGADO" && bol.status === 200 && bol.body.cajeroVirtual === "Cajero Virtual 01";
    const ok2 = dup.status === 200 && n === 1;
    H.registrar("T06", "Pago Servipag sandbox (RF4/CU6)", "aviso 200; pedido PAGADO; boleta del cajero virtual",
      `aviso ${r.avisoStatus}; ${ped.body.estado}; boleta ${bol.body.folio}`, ok1);
    H.registrar("V8", "Aviso de pago duplicado", "200 sin nueva boleta", `${dup.status}; boletas del pago: ${n}`, ok2);
    H.registrar("T06b", "Boleta enviada por correo (RF8)", "correo con la boleta en la bandeja del cliente", correo && /Boleta/.test(correo.subject) ? `recibido: ${correo.subject}` : "no recibido", correo && /Boleta/.test(correo.subject));
    assert.ok(ok1 && ok2);
  });

  it("T08 — boleta y G01: dueño 200; otro cliente NOT_FOUND; DataLoader en una llamada", async () => {
    const vars = { operationName: "ResumenPedido", variables: { pedidoId: estado.pedidoA.pedidoId } };
    const g1 = await clienteA.req("POST", "/api/v1/graphql", { body: vars });
    const g2 = await clienteB.req("POST", "/api/v1/graphql", { body: vars });
    const b2 = await clienteB.req("GET", `/api/v1/payments/${estado.pagoA.pagoId}/boleta`);
    const d = g1.body.data && g1.body.data.resumenPedido;
    const ok = g1.status === 200 && d && d.pago.folioBoleta === estado.folioA && d.items.every((i) => i.producto && i.producto.nombre) &&
      g1.body.extensions.llamadasInventario === 1 && g2.body.data.resumenPedido === null && g2.body.errors[0].extensions.code === "NOT_FOUND" && b2.status === 404;
    H.registrar("T08", "Boleta propia vs ajena (RF8, S13, G01)", "G01 con folio y productos (1 llamada a inventory); ajeno NOT_FOUND; S13 ajeno 404",
      `folio ${d && d.pago.folioBoleta}; llamadas inventory ${g1.body.extensions.llamadasInventario}; ajeno ${g2.body.errors[0].extensions.code}; S13 ${b2.status}`, ok);
    assert.ok(ok);
  });

  const OP = `OP-${Date.now()}`;
  it("T07 — depósito: CLIENTE no confirma (403), ADMIN sí (200), operación repetida 422", async () => {
    const p = estado.productos.find((x) => x.nombre === "Temaki Salmón");
    const ped = await clienteA.req("POST", "/api/v1/orders", { body: { items: [{ productoId: p.id, cantidad: 1 }], direccionId: estado.dirA }, headers: { "Idempotency-Key": crypto.randomUUID() } });
    const pago = await clienteA.req("POST", "/api/v1/payments", { body: { pedidoId: ped.body.pedidoId, metodo: "DEPOSITO" }, headers: { "Idempotency-Key": crypto.randomUUID() } });
    const pend = await admin.req("GET", "/api/v1/payments/pendientes");
    const c1 = await clienteA.req("POST", `/api/v1/payments/${pago.body.pagoId}/confirmacion`, { body: { numeroOperacion: OP, fechaDeposito: "2026-11-06" } });
    const c2 = await admin.req("POST", `/api/v1/payments/${pago.body.pagoId}/confirmacion`, { body: { numeroOperacion: OP, fechaDeposito: "2026-11-06" } });
    // otro depósito con el mismo número de operación
    const ped2 = await clienteA.req("POST", "/api/v1/orders", { body: { items: [{ productoId: p.id, cantidad: 2 }], direccionId: estado.dirA }, headers: { "Idempotency-Key": crypto.randomUUID() } });
    const pago2 = await clienteA.req("POST", "/api/v1/payments", { body: { pedidoId: ped2.body.pedidoId, metodo: "DEPOSITO" }, headers: { "Idempotency-Key": crypto.randomUUID() } });
    const c3 = await admin.req("POST", `/api/v1/payments/${pago2.body.pagoId}/confirmacion`, { body: { numeroOperacion: OP, fechaDeposito: "2026-11-06" } });
    estado.pedidoDeposito = ped.body.pedidoId;
    const ok = pago.status === 201 && pago.body.instruccionesDeposito && pend.body.some((x) => x.pagoId === pago.body.pagoId) &&
      c1.status === 403 && c2.status === 200 && /^B-\d{6}$/.test(c2.body.folioBoleta) && c3.status === 422;
    H.registrar("T07", "Confirmación de depósito (S12, S21)", "CLIENTE 403; ADMIN 200 con folio; N° operación repetido 422",
      `${c1.status}; ${c2.status} ${c2.body.folioBoleta}; ${c3.status}`, ok);
    assert.ok(ok);
  });

  it("T09 — cola de despacho en orden de llegada; transición inválida 409; G02 por GraphQL", async () => {
    const q = await despacho.req("GET", "/api/v1/orders/dispatch-queue?first=50");
    const fechas = q.body.edges.map((e) => e.pagadoEn);
    const ordenada = fechas.every((f, i) => i === 0 || fechas[i - 1] <= f);
    const enCola = q.body.edges.find((e) => e.pedidoId === estado.pedidoA.pedidoId);
    const sinDatosPersonales = q.body.edges.every((e) => !("email" in e) && !("run" in e) && !("telefono" in e));
    const malo = await despacho.req("PATCH", `/api/v1/orders/${estado.pedidoA.pedidoId}/estado`, { body: { estado: "ENTREGADO" } });
    const prep = await despacho.req("PATCH", `/api/v1/orders/${estado.pedidoA.pedidoId}/estado`, { body: { estado: "EN_PREPARACION" } });
    const g = await despacho.req("POST", "/api/v1/graphql", { body: { operationName: "ColaDespacho", variables: { first: 10 } } });
    const gCliente = await clienteA.req("POST", "/api/v1/graphql", { body: { operationName: "ColaDespacho", variables: { first: 10 } } });
    const camino = await despacho.req("PATCH", `/api/v1/orders/${estado.pedidoA.pedidoId}/estado`, { body: { estado: "EN_CAMINO", chofer: "Jorge M." } });
    const ok = q.status === 200 && ordenada && enCola && sinDatosPersonales && malo.status === 409 && prep.status === 200 && prep.body.ordenDespacho.ordenId &&
      g.status === 200 && Array.isArray(g.body.data.colaDespacho.edges) && gCliente.status === 403 && camino.status === 200;
    H.registrar("T09", "Cola y estados de despacho (RF13/CU9, S17, S18, G02)", "cola ordenada por pagadoEn sin datos personales; PAGADO→ENTREGADO 409; orden impresa; G02 CLIENTE 403",
      `orden asc: ${ordenada}; ${malo.status}; ${prep.status}; G02 ${g.status}/${gCliente.status}; EN_CAMINO ${camino.status}`, ok);
    assert.ok(ok);
  });

  it("T10 — reporte de ventas por período (DUENO 200; DESPACHO 403; rango > 366 días 400)", async () => {
    const hoy = new Date().toISOString().slice(0, 10);
    const desde = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    let r;
    for (let i = 0; i < 30; i++) { // consistencia eventual: espera a que el outbox llegue a analytics
      r = await dueno.req("GET", `/api/v1/reports/sales?desde=${desde}&hasta=${hoy}`, { registrar: false });
      if (r.status === 200 && r.body.cantidadPedidos >= 1000) break;
      await H.espera(1000);
    }
    r = await dueno.req("GET", `/api/v1/reports/sales?desde=${desde}&hasta=${hoy}`);
    const r2 = await despacho.req("GET", `/api/v1/reports/sales?desde=${desde}&hasta=${hoy}`);
    const r3 = await dueno.req("GET", "/api/v1/reports/sales?desde=2024-01-01&hasta=2026-11-06");
    estado.reporte = r.body;
    const sinPII = !JSON.stringify(r.body).match(/@|run|calle/i);
    const ok = r.status === 200 && r.body.cantidadPedidos >= 1000 && r.body.topProductos.length > 0 && sinPII && r2.status === 403 && r3.status === 400;
    H.registrar("T10", "Reporte de ventas (RF9/CU8, S19)", "200 con agregados sin datos personales; DESPACHO 403; rango > 366 días 400",
      `${r.status} (${r.body.cantidadPedidos} pedidos, $${r.body.totalVentas}); ${r2.status}; ${r3.status}`, ok);
    assert.ok(ok);
  });

  it("T17 — reporte y boleta descargables en PDF y Excel; solo roles permitidos y solo la boleta propia", async () => {
    const hoy = new Date().toISOString().slice(0, 10);
    const desde = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const q = `desde=${desde}&hasta=${hoy}`;
    const pdf = await dueno.req("GET", `/api/v1/reports/sales/export?${q}&formato=pdf`, { binario: true });
    const xlsx = await admin.req("GET", `/api/v1/reports/sales/export?${q}&formato=xlsx`, { binario: true });
    const prohibido = await clienteA.req("GET", `/api/v1/reports/sales/export?${q}&formato=pdf`);
    const malo = await dueno.req("GET", `/api/v1/reports/sales/export?${q}&formato=docx`);
    const boleta = await clienteA.req("GET", `/api/v1/payments/${estado.pagoA.pagoId}/boleta/pdf`, { binario: true });
    const ajena = await clienteB.req("GET", `/api/v1/payments/${estado.pagoA.pagoId}/boleta/pdf`);
    const sinSesion = await anon.req("GET", `/api/v1/payments/${estado.pagoA.pagoId}/boleta/pdf`);
    // el Excel trae los mismos números que el reporte en pantalla
    let totalExcel = null;
    if (xlsx.buffer) {
      const ExcelJS = require("exceljs");
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(xlsx.buffer);
      wb.getWorksheet("Resumen").eachRow((row) => { if (row.getCell(1).value === "Total de ventas") totalExcel = row.getCell(2).value; });
    }
    const json = await dueno.req("GET", `/api/v1/reports/sales?${q}`, { registrar: false });
    const esPdf = (r) => r.status === 200 && r.buffer && r.buffer.subarray(0, 5).toString() === "%PDF-" && /attachment; filename=".+\.pdf"/.test(r.headers.get("content-disposition") || "");
    const ok = esPdf(pdf) && xlsx.status === 200 && xlsx.buffer.subarray(0, 2).toString() === "PK" && totalExcel === json.body.totalVentas &&
      prohibido.status === 403 && malo.status === 400 && esPdf(boleta) && ajena.status === 404 && sinSesion.status === 401;
    H.registrar("T17", "Exportar a PDF y Excel (reporte S30, boleta S32)",
      "reporte PDF y Excel 200 (Excel con el mismo total); CLIENTE 403; formato inválido 400; boleta propia PDF 200, ajena 404, sin sesión 401",
      `PDF ${pdf.status} (${pdf.buffer ? pdf.buffer.length : 0} B); Excel ${xlsx.status} total ${totalExcel} = ${json.body.totalVentas}; ${prohibido.status}; ${malo.status}; boleta ${boleta.status}/${ajena.status}/${sinSesion.status}`, ok);
    assert.ok(ok);
  });

  it("T18 — bitácora de auditoría en MongoDB: registra cambios y rechazos, solo ADMIN y el jefe la leen, sin datos personales", async () => {
    // una escritura (crear pedido) y un rechazo (CLIENTE intenta leer la bitácora)
    const p = estado.productos.find((x) => x.nombre === "Temaki Salmón");
    const ped = await clienteA.req("POST", "/api/v1/orders", { body: { items: [{ productoId: p.id, cantidad: 1 }], direccionId: estado.dirA },
      headers: { "Idempotency-Key": crypto.randomUUID() } });
    const prohibido = await clienteA.req("GET", "/api/v1/audit");
    let escritura = null; let rechazo = null;
    for (let i = 0; i < 20 && !(escritura && rechazo); i++) { // la bitácora se envía en lotes cada segundo
      await H.espera(500);
      const a = await admin.req("GET", `/api/v1/audit?correlationId=${ped.correlationId}`, { registrar: false });
      const b = await admin.req("GET", `/api/v1/audit?correlationId=${prohibido.correlationId}`, { registrar: false });
      escritura = a.body && a.body.items[0]; rechazo = b.body && b.body.items[0];
    }
    const lista = await admin.req("GET", "/api/v1/audit?ruta=R06&size=5");
    const docs = await (await H.mongo("fk_auditoria")).collection("eventos").find({}).limit(500).toArray();
    // solo los campos de la lista blanca (sin cuerpos, cookies, tokens, correo, RUN ni dirección) y ningún valor con
    // forma de correo o de RUN. (El path puede decir /auth/password: es el nombre de la ruta, no una contraseña.)
    const CAMPOS = ["_id", "ts", "correlationId", "ruta", "metodo", "path", "recursoId", "status", "resultado", "motivo", "duracionMs", "actor", "ipHash"];
    const soloCampos = docs.every((d) => Object.keys(d).every((k) => CAMPOS.includes(k)) && (!d.actor || Object.keys(d.actor).every((k) => ["id", "rol"].includes(k))));
    const texto = JSON.stringify(docs);
    const sinDatosPersonales = docs.length > 0 && soloCampos && !/@|\b\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]\b|calle|"body"|"email"|"password"|"cookie"/i.test(texto);
    const ok = ped.status === 201 && escritura && escritura.ruta === "R06" && escritura.status === 201 && escritura.resultado === "OK" &&
      escritura.actor.rol === "CLIENTE" && escritura.actor.id === jwt.decode(clienteA.cookies.fk_at).sub &&
      prohibido.status === 403 && rechazo && rechazo.resultado === "RECHAZADO" && rechazo.motivo === "FORBIDDEN" &&
      lista.status === 200 && lista.body.items.every((e) => e.ruta === "R06") && sinDatosPersonales;
    H.registrar("T18", "Bitácora de auditoría (MongoDB fk_auditoria, S31)",
      "crear pedido queda como R06 201 OK con id y rol; CLIENTE que lee la bitácora 403 y queda RECHAZADO; ADMIN filtra por ruta; sin datos personales",
      `pedido ${escritura ? `${escritura.ruta} ${escritura.status} ${escritura.resultado}` : "no registrado"}; lectura CLIENTE ${prohibido.status} → ${rechazo ? `${rechazo.resultado} ${rechazo.motivo}` : "no registrado"}; filtro R06 ${lista.status}; documentos revisados ${docs.length}, datos personales: ${sinDatosPersonales ? "ninguno" : "ENCONTRADOS"}`, ok);
    assert.ok(ok);
  });

  it("T11 + V3 — ADMIN crea y deshabilita productos; CLIENTE recibe 403 y nada cambia", async () => {
    const nuevo = { nombre: `Hand Roll Prueba ${Date.now() % 10000}`, descripcion: "Producto de prueba", formato: "1 unidad", categoriaId: 2, precio: 3990, imagen: "img/temaki-salmon.jpg", disponible: true };
    const c = await admin.req("POST", "/api/v1/products", { body: nuevo });
    const intento = await clienteA.req("PUT", `/api/v1/products/${c.body.id}`, { body: { ...nuevo, precio: 1 } });
    const intento2 = await clienteA.req("POST", "/api/v1/products", { body: nuevo });
    const borrar = await clienteA.req("DELETE", `/api/v1/products/${c.body.id}`);
    const sinCambio = await admin.req("GET", `/api/v1/products/${c.body.id}`);
    const des = await admin.req("PUT", `/api/v1/products/${c.body.id}`, { body: { ...nuevo, disponible: false } });
    const publico = await anon.req("GET", `/api/v1/products?categoria=temaki&page=1&size=49`);
    const oculto = !publico.body.items.some((p) => p.id === c.body.id);
    const okT11 = c.status === 201 && des.status === 200 && des.body.disponible === false && oculto;
    const okV3 = intento.status === 403 && intento2.status === 403 && borrar.status === 405 && sinCambio.body.precio === 3990;
    H.registrar("T11", "Mantenedor de productos (RF10/CU4, S15, S16)", "ADMIN crea 201 y deshabilita 200; la carta pública ya no lo muestra", `${c.status}; ${des.status}; oculto en carta: ${oculto}`, okT11);
    H.registrar("V3", "Administración desde rol sin permiso", "CLIENTE PUT/POST 403; DELETE 405; precio sin cambios", `${intento.status}/${intento2.status}/${borrar.status}; precio ${sinCambio.body.precio}`, okV3);
    H.registrar("T01", "La carta solo muestra productos habilitados (RF1/RF7)", "producto deshabilitado no aparece en S01", `oculto: ${oculto}`, oculto);
    assert.ok(okT11 && okV3);
  });

  it("T14 — mantenedor de clientes (RF10/CU3): buscar, ficha, editar, deshabilitar/habilitar y eliminar datos", async () => {
    const clienteC = new H.Navegador("CLIENTE C");
    const email = `qa3.${Date.now()}@example.com`;
    const run = H.runValido(40000000 + (Date.now() % 9000000));
    await anon.req("POST", "/api/v1/clients", { body: { run, nombre: "Cliente Mantenedor", email, password: "ClaveSegura2026", telefono: "+56 9 4444 1111",
      fechaNacimiento: "1990-07-15", sexo: "M", direccion: { calle: "Camino a Rinconada", numero: "100", comuna: "Maipú", provincia: "Santiago", region: "Metropolitana" } } });
    const token = /verificar=([A-Za-z0-9_-]+)/.exec((await H.correoDe(email)).text)[1];
    await anon.req("POST", "/api/v1/clients/email-verification", { body: { token } });
    await clienteC.login(email, "ClaveSegura2026");
    const lista = await admin.req("GET", `/api/v1/clients?q=${encodeURIComponent(email)}`);
    const id = lista.body.items[0] && lista.body.items[0].clienteId;
    const sinDatosDeMas = lista.body.items[0] && !("telefono" in lista.body.items[0]) && /\*/.test(lista.body.items[0].run);
    const porRun = await admin.req("GET", `/api/v1/clients?q=${encodeURIComponent(run)}`);
    const ficha = await admin.req("GET", `/api/v1/clients/${id}`);
    const edit = await admin.req("PUT", `/api/v1/clients/${id}`, { body: { nombre: "Cliente Mantenedor Editado", telefono: "+56 9 4444 2222",
      direccion: { calle: "Camino a Rinconada", numero: "999", comuna: "Maipú", provincia: "Santiago", region: "Metropolitana" } } });
    const ficha2 = await admin.req("GET", `/api/v1/clients/${id}`);
    const off = await admin.req("PATCH", `/api/v1/clients/${id}/estado`, { body: { estado: "INACTIVO" } });
    const refreshOff = await clienteC.req("POST", "/api/v1/auth/refresh", { body: {} });
    const loginOff = await new H.Navegador("CLIENTE C (2)").req("POST", "/api/v1/auth/login", { body: { email, password: "ClaveSegura2026" } });
    const on = await admin.req("PATCH", `/api/v1/clients/${id}/estado`, { body: { estado: "ACTIVO" } });
    const del = await admin.req("DELETE", `/api/v1/clients/${id}`);
    const fichaDel = await admin.req("GET", `/api/v1/clients/${id}`);
    const buscaDel = await admin.req("GET", `/api/v1/clients?q=${encodeURIComponent(email)}`);
    const loginDel = await new H.Navegador("CLIENTE C (3)").req("POST", "/api/v1/auth/login", { body: { email, password: "ClaveSegura2026" } });
    const dbp = await H.db();
    const [[{ dirs }]] = await dbp.query("SELECT COUNT(*) dirs FROM fk_clients.direcciones WHERE cliente_id = ?", [id]);
    const [[cli]] = await dbp.query("SELECT nombre, eliminado_en FROM fk_clients.clientes WHERE cliente_id = ?", [id]);
    const ok = lista.status === 200 && lista.body.total === 1 && sinDatosDeMas && porRun.body.total === 1 && ficha.status === 200 && ficha.body.telefono === "+56 9 4444 1111" &&
      edit.status === 200 && ficha2.body.direccion.numero === "999" && ficha2.body.nombre === "Cliente Mantenedor Editado" &&
      off.status === 200 && off.body.estado === "INACTIVO" && refreshOff.status === 401 && loginOff.status === 403 && on.body.estado === "ACTIVO" &&
      del.status === 204 && fichaDel.status === 404 && buscaDel.body.total === 0 && loginDel.status === 401 && dirs === 0 && cli.nombre === "Cliente eliminado" && !!cli.eliminado_en;
    H.registrar("T14", "Mantenedor de clientes (RF10/CU3, S22–S26)",
      "buscar por correo/RUN 200 (RUN enmascarado, sin teléfono); ficha 200; editar 200; INACTIVO revoca sesión (401) y bloquea login (403); ACTIVO 200; eliminar 204 → 404, sin direcciones",
      `${lista.status} (total ${lista.body.total}, por RUN ${porRun.body.total}); ${ficha.status}; ${edit.status}; ${off.body.estado}: refresh ${refreshOff.status}, login ${loginOff.status}; ${on.body.estado}; ` +
      `${del.status} → ${fichaDel.status}; direcciones ${dirs}; login ${loginDel.status}`, ok);
    assert.ok(ok);
  });

  it("T15 — mantenedor de usuarios del personal (RF10/CU2): listar, crear, cambiar rol y deshabilitar", async () => {
    const lista = await admin.req("GET", "/api/v1/users");
    const sinHash = lista.status === 200 && lista.body.items.some((u) => u.email === "admin@fukusuke.cl" && u.usuario === "admin") && !JSON.stringify(lista.body).includes("password");
    const ts = Date.now();
    const email = `cocina.${ts}@fukusuke.cl`;
    const usuario = `cocina${ts}`.slice(0, 30);
    const nuevo = await admin.req("POST", "/api/v1/users", { body: { nombre: "Cocina Turno Noche", email, usuario, rol: "DESPACHO", password: "ClaveSegura2026" } });
    const dup = await admin.req("POST", "/api/v1/users", { body: { nombre: "Duplicado", email, rol: "DESPACHO", password: "ClaveSegura2026" } });
    const dupUsuario = await admin.req("POST", "/api/v1/users", { body: { nombre: "Otro", email: `otro.${email}`, usuario, rol: "DESPACHO" } });
    const malRol = await admin.req("POST", "/api/v1/users", { body: { nombre: "Rol inválido", email: `x.${email}`, rol: "CLIENTE", password: "ClaveSegura2026" } });
    // entra con su NOMBRE DE USUARIO; la contraseña inicial es temporal: hasta cambiarla no puede trabajar
    const cocina = new H.Navegador("DESPACHO nuevo");
    const login = await cocina.login(usuario, "ClaveSegura2026");
    const colaAntes = await cocina.req("GET", "/api/v1/orders/dispatch-queue?first=5");
    const cambio = await cocina.req("POST", "/api/v1/auth/password", { body: { actual: "ClaveSegura2026", nueva: "CocinaNueva-2026" } });
    const cola = await cocina.req("GET", "/api/v1/orders/dispatch-queue?first=5");
    const rol = await admin.req("PATCH", `/api/v1/users/${nuevo.body.cuentaId}`, { body: { rol: "DUENO" } });
    const refreshTrasRol = await cocina.req("POST", "/api/v1/auth/refresh", { body: {} });
    const bloq = await admin.req("PATCH", `/api/v1/users/${nuevo.body.cuentaId}`, { body: { estado: "BLOQUEADA" } });
    const loginBloq = await new H.Navegador("DESPACHO bloqueado").req("POST", "/api/v1/auth/login", { body: { usuario, password: "CocinaNueva-2026" } });
    const yo = lista.body.items.find((u) => u.email === "admin@fukusuke.cl");
    const propio = await admin.req("PATCH", `/api/v1/users/${yo.cuentaId}`, { body: { estado: "BLOQUEADA" } });
    const ok = sinHash && nuevo.status === 201 && nuevo.body.rol === "DESPACHO" && nuevo.body.usuario === usuario && nuevo.body.debeCambiarClave === true &&
      !("claveTemporal" in nuevo.body) && dup.status === 409 && dupUsuario.status === 409 && malRol.status === 400 &&
      login.body.debeCambiarClave === true && colaAntes.status === 403 && colaAntes.body.error.code === "PASSWORD_CHANGE_REQUIRED" &&
      cambio.status === 200 && cambio.body.debeCambiarClave === false && cola.status === 200 &&
      rol.status === 200 && rol.body.rol === "DUENO" && refreshTrasRol.status === 401 && bloq.body.estado === "BLOQUEADA" && loginBloq.status === 403 && propio.status === 409;
    H.registrar("T15", "Mantenedor de usuarios del personal (RF10/CU2, S27–S29, S33)",
      "listar 200 sin hashes y con nombre de usuario; crear 201 con contraseña temporal (correo o usuario repetido 409, rol CLIENTE 400); entra con su usuario pero la cola responde 403 PASSWORD_CHANGE_REQUIRED hasta cambiar la clave (200) y luego 200; cambio de rol revoca sesión; BLOQUEADA impide login (403); ADMIN no se deshabilita a sí mismo (409)",
      `${lista.status}; ${nuevo.status} @${nuevo.body.usuario} temporal=${nuevo.body.debeCambiarClave} (${dup.status}, ${dupUsuario.status}, ${malRol.status}); cola ${colaAntes.status} ${colaAntes.body.error && colaAntes.body.error.code} → cambio ${cambio.status} → cola ${cola.status}; rol ${rol.body.rol}, refresh ${refreshTrasRol.status}; ${bloq.body.estado}, login ${loginBloq.status}; propio ${propio.status}`, ok);
    assert.ok(ok);
  });

  it("T19 — cuentas por rol (cliente, trabajador, jefe): usuario y contraseña en la BD, permisos del rol, clave temporal, restablecer y sesión única", async () => {
    const ts = Date.now();
    const usuario = `jefe${ts}`.slice(0, 30);
    // el ADMIN crea al jefe sin escribir contraseña: el sistema genera una temporal y la muestra una sola vez
    const creado = await admin.req("POST", "/api/v1/users", { body: { nombre: "Jefe de Prueba", email: `jefe.${ts}@fukusuke.cl`, usuario, rol: "DUENO" } });
    const temporal = creado.body.claveTemporal;
    const fila = (await (await H.db()).query("SELECT usuario, rol, password_hash, debe_cambiar_clave FROM fk_auth.cuentas WHERE usuario = ?", [usuario]))[0][0];
    const guardadaConHash = !!fila && /^\$2[aby]\$12\$/.test(fila.password_hash) && !fila.password_hash.includes(temporal) && fila.debe_cambiar_clave === 1;
    const jefe = new H.Navegador("JEFE (DUENO)");
    const login = await jefe.login(usuario, temporal);
    const meTemporal = await jefe.req("GET", "/api/v1/auth/me");
    const reporteAntes = await jefe.req("GET", "/api/v1/reports/sales?desde=2026-11-01&hasta=2026-11-02");
    const conUsuario = await jefe.req("POST", "/api/v1/auth/password", { body: { actual: temporal, nueva: `${usuario}-2026xx` } });
    const cambio = await jefe.req("POST", "/api/v1/auth/password", { body: { actual: temporal, nueva: "JefeSeguro-2026" } });
    const me = await jefe.req("GET", "/api/v1/auth/me");
    const reporte = await jefe.req("GET", "/api/v1/reports/sales?desde=2026-11-01&hasta=2026-11-02");
    const bitacora = await jefe.req("GET", "/api/v1/audit?size=1");
    const usuarios = await jefe.req("GET", "/api/v1/users");
    const productos = await jefe.req("POST", "/api/v1/products", { body: { nombre: "No debería", descripcion: "x", categoriaId: 1, precio: 1000, imagen: "img/gyozas.jpg", disponible: true } });
    const rolesAdmin = await admin.req("GET", "/api/v1/roles");
    const rolesJefe = await jefe.req("GET", "/api/v1/roles");
    const meCliente = await clienteA.req("GET", "/api/v1/auth/me");
    // sesión única del personal: entrar en otro equipo deja la sesión anterior sin poder renovarse
    const otroEquipo = new H.Navegador("JEFE en otro equipo");
    await otroEquipo.login(`jefe.${ts}@fukusuke.cl`, "JefeSeguro-2026");
    const refreshViejo = await jefe.req("POST", "/api/v1/auth/refresh", { body: {} });
    // restablecer contraseña (ADMIN): la anterior deja de servir y la nueva temporal exige cambio
    const reset = await admin.req("POST", `/api/v1/users/${creado.body.cuentaId}/reset-password`, { body: {} });
    const loginViejo = await new H.Navegador("JEFE clave vieja").req("POST", "/api/v1/auth/login", { body: { usuario, password: "JefeSeguro-2026" } });
    const loginReset = await new H.Navegador("JEFE clave restablecida").req("POST", "/api/v1/auth/login", { body: { usuario, password: reset.body.claveTemporal } });
    estado.jefe = { usuario, clave: reset.body.claveTemporal, cuentaId: creado.body.cuentaId };
    const perm = (me.body.permisos || []).join(",");
    const roles = rolesAdmin.body && rolesAdmin.body.roles ? rolesAdmin.body.roles.map((r) => `${r.rol}:${r.tipo}:${r.permisos.length}`).join(" ") : "";
    const ok = creado.status === 201 && typeof temporal === "string" && temporal.length === 12 && guardadaConHash &&
      login.status === 200 && login.body.usuario === usuario && login.body.debeCambiarClave === true &&
      meTemporal.status === 200 && meTemporal.body.tipo === "JEFE" && reporteAntes.status === 403 &&
      conUsuario.status === 400 && cambio.status === 200 && me.body.debeCambiarClave === false &&
      perm === "bitacora.ver,pedidos.listar,reportes.descargar,reportes.ver,roles.administrar,usuarios.administrar" &&
      reporte.status === 200 && bitacora.status === 200 && usuarios.status === 200 && productos.status === 403 &&
      rolesAdmin.status === 200 && roles === "CLIENTE:CLIENTE:7 ADMIN:TRABAJADOR:15 DESPACHO:TRABAJADOR:2 DUENO:JEFE:6" && rolesJefe.status === 200 &&
      meCliente.status === 200 && meCliente.body.tipo === "CLIENTE" && !meCliente.body.permisos.includes("reportes.ver") &&
      refreshViejo.status === 401 && reset.status === 200 && reset.body.claveTemporal.length === 12 && loginViejo.status === 401 &&
      loginReset.status === 200 && loginReset.body.debeCambiarClave === true;
    H.registrar("T19", "Cuentas por rol con usuario y contraseña en la BD (ConviData: clave temporal, cambio obligatorio, restablecer, sesión única)",
      "crear jefe sin clave → temporal de 12 caracteres, guardada solo como hash bcrypt; entra con su usuario; con clave temporal todo lo demás 403; nueva clave con el usuario adentro 400; tras el cambio: permisos del rol desde la BD (reportes, bitácora, usuarios y roles 200; productos 403); sesión única; restablecer invalida la clave anterior",
      `crear ${creado.status} (hash ${guardadaConHash}); login ${login.status} temporal=${login.body.debeCambiarClave}; reporte ${reporteAntes.status}; clave con usuario ${conUsuario.status}; cambio ${cambio.status}; permisos ${perm}; reporte ${reporte.status}, bitácora ${bitacora.status}, usuarios ${usuarios.status}, productos ${productos.status}; roles ${rolesAdmin.status} [${roles}] / jefe ${rolesJefe.status}; me cliente ${meCliente.body.tipo}; sesión anterior refresh ${refreshViejo.status}; reset ${reset.status}, clave vieja ${loginViejo.status}, temporal ${loginReset.status}`, ok);
    assert.ok(ok);
  });

  it("V14 — los permisos se leen de la BD: quitar un permiso al rol lo bloquea en su próxima sesión, aunque el rol siga igual", async () => {
    const db = await H.db();
    const jefe = new H.Navegador("JEFE (permiso quitado)");
    await jefe.login(estado.jefe.usuario, estado.jefe.clave);
    await jefe.req("POST", "/api/v1/auth/password", { body: { actual: estado.jefe.clave, nueva: "JefeSeguro-2027" } });
    estado.jefeNav = jefe; // T20 y T21 reutilizan esta sesión (el login tiene límite de 20 por minuto por IP y V10 lo mide)
    const url = "/api/v1/reports/sales/export?desde=2026-11-01&hasta=2026-11-02&formato=xlsx";
    const antes = await jefe.req("GET", url, { binario: true });
    await db.query("DELETE FROM fk_auth.rol_permisos WHERE rol = 'DUENO' AND permiso = 'reportes.descargar'");
    let sinPermiso, refresco, devuelto, verSigue;
    try {
      refresco = await jefe.req("POST", "/api/v1/auth/refresh", { body: {} });
      sinPermiso = await jefe.req("GET", url, { binario: true });
      verSigue = await jefe.req("GET", "/api/v1/reports/sales?desde=2026-11-01&hasta=2026-11-02");
    } finally {
      await db.query("INSERT IGNORE INTO fk_auth.rol_permisos (rol, permiso) VALUES ('DUENO', 'reportes.descargar')");
    }
    await jefe.req("POST", "/api/v1/auth/refresh", { body: {} });
    devuelto = await jefe.req("GET", url, { binario: true });
    const ok = antes.status === 200 && refresco.status === 200 && sinPermiso.status === 403 && devuelto.status === 200 && verSigue.status === 200;
    H.registrar("V14", "Privilegios por rol guardados en la BD (fk_auth.rol_permisos)",
      "con el permiso 200; se borra reportes.descargar del rol DUENO → tras renovar la sesión 403 (ver reporte sigue 200); se restituye → 200",
      `${antes.status} → sin permiso ${sinPermiso.status} (ver ${verSigue.status}) → restituido ${devuelto.status}`, ok);
    assert.ok(ok);
  });

  it("T20 — el ADMIN o el jefe dan y quitan privilegios a los roles desde la página, sin poder escalar", async () => {
    const jefe = estado.jefeNav;
    const clientesAntes = await jefe.req("GET", "/api/v1/clients?size=1");
    const roles = await admin.req("GET", "/api/v1/roles");
    const permisosDueno = roles.body.roles.find((r) => r.rol === "DUENO").permisos;
    // el jefe no puede darse un permiso que él no tiene
    const escalar = await jefe.req("PUT", "/api/v1/roles/DUENO/permisos", { body: { permisos: [...permisosDueno, "clientes.ver"] } });
    // el ADMIN sí se lo da; el jefe lo recibe al renovar su sesión
    const dar = await admin.req("PUT", "/api/v1/roles/DUENO/permisos", { body: { permisos: [...permisosDueno, "clientes.ver"] } });
    await jefe.req("POST", "/api/v1/auth/refresh", { body: {} });
    const clientesCon = await jefe.req("GET", "/api/v1/clients?size=1");
    const pedidosCon = await jefe.req("GET", "/api/v1/orders?size=1");
    // reglas: al rol cliente no se le dan permisos del personal; el ADMIN no pierde la administración de roles
    const aCliente = await admin.req("PUT", "/api/v1/roles/CLIENTE/permisos", { body: { permisos: [...roles.body.roles.find((r) => r.rol === "CLIENTE").permisos, "productos.administrar"] } });
    const sinAdmin = await admin.req("PUT", "/api/v1/roles/ADMIN/permisos", { body: { permisos: roles.body.roles.find((r) => r.rol === "ADMIN").permisos.filter((x) => x !== "roles.administrar") } });
    const desconocido = await admin.req("PUT", "/api/v1/roles/DUENO/permisos", { body: { permisos: ["inventado.todo"] } });
    const despachoNoPuede = await despacho.req("PUT", "/api/v1/roles/DESPACHO/permisos", { body: { permisos: [] } });
    // la misma regla vale para las cuentas: el jefe no crea un ADMIN ni toma la cuenta de un administrador
    const usuariosAdmin = await admin.req("GET", "/api/v1/users");
    const usuariosJefe = await jefe.req("GET", "/api/v1/users");
    const cuentaAdmin = usuariosAdmin.body.items.find((u) => u.usuario === "admin");
    const cuentaDespacho = usuariosAdmin.body.items.find((u) => u.usuario === "despacho");
    const jefeCreaAdmin = await jefe.req("POST", "/api/v1/users", { body: { nombre: "Admin Falso", email: `falso.${Date.now()}@fukusuke.cl`, rol: "ADMIN" } });
    const jefeResetAdmin = await jefe.req("POST", `/api/v1/users/${cuentaAdmin.cuentaId}/reset-password`, { body: {} });
    const jefeCambiaDespacho = await jefe.req("PATCH", `/api/v1/users/${cuentaDespacho.cuentaId}`, { body: { rol: "DUENO" } });
    const gestionables = `${usuariosAdmin.body.rolesGestionables.join("/")} · ${usuariosJefe.body.rolesGestionables.join("/")}`;
    const cuentasOk = gestionables === "ADMIN/DESPACHO/DUENO · DUENO" && jefeCreaAdmin.status === 403 && jefeResetAdmin.status === 403 && jefeCambiaDespacho.status === 403;
    // se quita y vuelve a 403
    const quitar = await admin.req("PUT", "/api/v1/roles/DUENO/permisos", { body: { permisos: permisosDueno } });
    await jefe.req("POST", "/api/v1/auth/refresh", { body: {} });
    const clientesDespues = await jefe.req("GET", "/api/v1/clients?size=1");
    await new Promise((r) => setTimeout(r, 1500)); // la bitácora se envía por lotes cada 1 s
    const bit = await admin.req("GET", "/api/v1/audit?ruta=R40&size=20");
    const enBitacora = bit.status === 200 && bit.body.items.some((e) => e.recursoId === "DUENO" && e.status === 200 && e.actor && e.actor.rol === "ADMIN") &&
      bit.body.items.some((e) => e.status === 403 && e.actor && e.actor.rol === "DUENO");
    const ok = clientesAntes.status === 403 && escalar.status === 403 && dar.status === 200 && dar.body.agregados.join() === "clientes.ver" &&
      clientesCon.status === 200 && pedidosCon.status === 200 && pedidosCon.body.items.every((p) => "cliente" in p) &&
      aCliente.status === 400 && sinAdmin.status === 409 && desconocido.status === 400 && despachoNoPuede.status === 403 &&
      quitar.status === 200 && quitar.body.quitados.join() === "clientes.ver" && clientesDespues.status === 403 && enBitacora && cuentasOk;
    H.registrar("T20", "Privilegios editables por el ADMIN o el jefe (R38, R40) con reglas anti-escalamiento (también en cuentas: R29–R31, R37)",
      "jefe sin clientes.ver → 403 y no puede dárselo (403); el ADMIN se lo da → tras renovar sesión 200 (y la lista de pedidos trae nombres); al rol CLIENTE no se le da un permiso del personal (400); ADMIN no pierde roles.administrar (409); permiso inventado 400; DESPACHO sin roles.administrar 403; se quita → 403; cambios y rechazos en la bitácora; con cuentas igual: el jefe no crea un ADMIN, no restablece la clave de un ADMIN ni cambia a un DESPACHO (403)",
      `antes ${clientesAntes.status}; jefe se lo da ${escalar.status}; admin da ${dar.status} [${dar.body.agregados}] → ${clientesCon.status} (pedidos con nombre ${pedidosCon.body.items.every((p) => "cliente" in p)}); a CLIENTE ${aCliente.status}; ADMIN sin roles ${sinAdmin.status}; inventado ${desconocido.status}; despacho ${despachoNoPuede.status}; quitar ${quitar.status} → ${clientesDespues.status}; bitácora ${enBitacora}; roles gestionables ${gestionables}; jefe crea ADMIN ${jefeCreaAdmin.status}, restablece ADMIN ${jefeResetAdmin.status}, cambia DESPACHO ${jefeCambiaDespacho.status}`, ok);
    assert.ok(ok);
  });

  it("T21 — lista de pedidos en curso y lista de clientes para el personal (R39, R24)", async () => {
    const enCurso = await admin.req("GET", "/api/v1/orders?size=50");
    const estados = new Set(enCurso.body.items.map((p) => p.estado));
    const soloEnCurso = [...estados].every((e) => ["PAGADO", "EN_PREPARACION", "EN_CAMINO"].includes(e));
    const conNombres = enCurso.body.items.length > 0 && enCurso.body.items.every((p) => typeof p.cliente === "string" && p.clienteId);
    const jefe = estado.jefeNav;
    const delJefe = await jefe.req("GET", "/api/v1/orders?size=5");
    const jefeSinNombres = delJefe.status === 200 && delJefe.body.items.every((p) => !("cliente" in p));
    const pendientes = await admin.req("GET", "/api/v1/orders?estado=PENDIENTE_PAGO&size=5");
    const malo = await admin.req("GET", "/api/v1/orders?estado=INVENTADO");
    const cliente = await clienteA.req("GET", "/api/v1/orders");
    const desp = await despacho.req("GET", "/api/v1/orders");
    const clientes = await admin.req("GET", "/api/v1/clients?page=1&size=10");
    const ok = enCurso.status === 200 && enCurso.body.total > 0 && soloEnCurso && conNombres && jefeSinNombres &&
      pendientes.status === 200 && pendientes.body.items.every((p) => p.estado === "PENDIENTE_PAGO") && malo.status === 400 &&
      cliente.status === 403 && desp.status === 403 && clientes.status === 200 && clientes.body.total > 0 && clientes.body.items.length > 0;
    H.registrar("T21", "Pedidos en curso (S37) y lista de clientes (S22) para el personal",
      "ADMIN: solo PAGADO/EN_PREPARACION/EN_CAMINO con nombre del cliente; jefe: 200 sin nombres (no tiene clientes.ver); filtro por estado; estado inválido 400; CLIENTE y DESPACHO 403; lista de clientes sin búsqueda 200",
      `en curso ${enCurso.status} (${enCurso.body.total}, estados ${[...estados].join("/")}, nombres ${conNombres}); jefe ${delJefe.status} sin nombres ${jefeSinNombres}; pendientes ${pendientes.status}; inválido ${malo.status}; cliente ${cliente.status}; despacho ${desp.status}; clientes ${clientes.status} (${clientes.body.total})`, ok);
    assert.ok(ok);
  });

  it("T22 — correos con Resend (tecnología de ConviData) y respaldo al simulador local", async () => {
    const http = require("http");
    const recibidos = [];
    const srv = http.createServer((req, res) => {
      let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
        const j = JSON.parse(b || "{}");
        recibidos.push({ auth: req.headers.authorization, url: req.url, body: j });
        if (/rebota/.test(j.to && j.to[0])) { res.writeHead(422, { "Content-Type": "application/json" }); return res.end('{"name":"validation_error"}'); }
        if (/ajeno/.test(j.to && j.to[0])) { res.writeHead(403, { "Content-Type": "application/json" }); return res.end('{"name":"validation_error","message":"You can only send testing emails to your own email address"}'); }
        res.writeHead(200, { "Content-Type": "application/json" }); res.end('{"id":"re_123"}');
      });
    });
    await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    const anterior = process.env.RESEND_URL;
    process.env.RESEND_URL = `http://127.0.0.1:${srv.address().port}`;
    const { crearCorreo, html } = require("../shared/correo");
    try {
      const conResend = await crearCorreo({ obtener: async (ref) => (ref === "resend-api-key" ? "re_prueba_123" : "clave-sandbox") }, {});
      const ok1 = await conResend.enviar({ to: "cliente@example.com", subject: "Confirma tu correo", text: "hola", html: html("Confirma", ["<script>x</script>"], { texto: "Activar", url: "https://localhost/x" }) });
      const rebote = await conResend.enviar({ to: "rebota@example.com", subject: "x", text: "x" });
      const sinResend = await crearCorreo({ obtener: async (ref) => { if (ref === "resend-api-key") throw new Error("no existe"); return "k"; } }, { refSandbox: "mail-api-key-auth" });
      // con onboarding@resend.dev Resend responde 403 a destinatarios que no son el dueño de la cuenta: el correo queda en la bandeja de prueba
      const claveSandbox = require("fs").readFileSync(require("path").join(__dirname, "..", "secrets", "mail-api-key-auth"), "utf8").trim();
      const conRespaldo = await crearCorreo({ obtener: async (ref) => (ref === "resend-api-key" ? "re_prueba_123" : claveSandbox) }, { refSandbox: "mail-api-key-auth", sandboxUrl: "http://127.0.0.1:8025" });
      const ajeno = await conRespaldo.enviar({ to: "ajeno@example.com", subject: "Confirma tu correo", text: "hola" });
      const r0 = recibidos[0] || {};
      const ok = conResend.proveedor === "resend" && ok1.ok && ok1.id === "re_123" && r0.url === "/emails" && r0.auth === "Bearer re_prueba_123" &&
        Array.isArray(r0.body.to) && r0.body.to[0] === "cliente@example.com" && /Fukusuke/.test(r0.body.from) && r0.body.html.includes("&lt;script&gt;") &&
        !r0.body.html.includes("<script>") && rebote.status === 422 && sinResend.proveedor === "sandbox" && ajeno.ok && ajeno.via === "sandbox";
      H.registrar("T22", "Correos transaccionales con Resend (como ConviData) o simulador local",
        "con secreto resend-api-key: POST /emails con Bearer, remitente, destinatario en lista, HTML escapado; buzón inexistente 422 (no se reintenta); destinatario no permitido por Resend (403) → queda en la bandeja de prueba; sin el secreto se usa el simulador",
        `proveedor ${conResend.proveedor}; envío ${ok1.status} id ${ok1.id}; ${r0.url} ${r0.auth ? "Bearer ✔" : "sin auth"}; HTML escapado ${!r0.body.html.includes("<script>")}; rebote ${rebote.status}; 403 → ${ajeno.via} (${ajeno.status}); sin secreto → ${sinResend.proveedor}`, ok);
      assert.ok(ok);
    } finally {
      if (anterior === undefined) delete process.env.RESEND_URL; else process.env.RESEND_URL = anterior;
      srv.close();
    }
  });

  it("T23 — comunas con despacho para el <select> del registro (R41, formato {status, message, data} de la práctica de la Semana 3)", async () => {
    const r1 = await anon.req("GET", "/api/v1/comunas");
    const r2 = await anon.req("GET", "/api/v1/comunas");
    const conSesion = await clienteA.req("GET", "/api/v1/comunas");
    const post = await anon.req("POST", "/api/v1/comunas", { body: {} });
    const maipu = r1.body && Array.isArray(r1.body.data) ? r1.body.data.find((c) => c.nombre === "Maipú") : null;
    const ok = r1.status === 200 && r1.body.status === 200 && typeof r1.body.message === "string" && Array.isArray(r1.body.data) &&
      !!maipu && maipu.id === "maipu" && maipu.provincia === "Santiago" && maipu.region === "Metropolitana" &&
      Object.keys(maipu).sort().join() === "id,nombre,provincia,region" && r2.headers.get("x-cache") === "HIT" &&
      conSesion.status === 200 && (post.status === 405 || post.status === 404);
    H.registrar("T23", "Comunas con despacho (S39, R41) para armar el <select> de comuna",
      "anónimo 200 con {status:200, message, data:[{id, nombre, provincia, region}]}; Maipú → Santiago, Metropolitana; segunda llamada desde la caché del gateway; con sesión 200; POST no publicado (405)",
      `${r1.status} {status ${r1.body && r1.body.status}, ${r1.body && r1.body.data ? r1.body.data.length : 0} comuna(s): ${maipu ? `${maipu.nombre}, ${maipu.provincia}, ${maipu.region}` : "sin Maipú"}}; caché ${r2.headers.get("x-cache")}; con sesión ${conSesion.status}; POST ${post.status}`, ok);
    assert.ok(ok);
  });

  it("V11 — mantenedores restringidos: CLIENTE y DESPACHO no administran clientes ni usuarios", async () => {
    const r1 = await clienteA.req("GET", "/api/v1/clients");
    const r2 = await clienteA.req("DELETE", `/api/v1/clients/${crypto.randomUUID()}`);
    const r3 = await despacho.req("POST", "/api/v1/users", { body: { nombre: "Intruso", email: "intruso@example.com", rol: "ADMIN", password: "ClaveSegura2026" } });
    const r4 = await anon.req("GET", "/api/v1/users");
    const ok = r1.status === 403 && r2.status === 403 && r3.status === 403 && r4.status === 401;
    H.registrar("V11", "Mantenedores desde roles sin permiso", "CLIENTE listar/eliminar clientes 403; DESPACHO crear usuario 403; anónimo 401",
      `${r1.status} / ${r2.status} / ${r3.status} / ${r4.status}`, ok);
    assert.ok(ok);
  });

  it("V5 — acceso directo a un microservicio sin credencial de servicio → 401", async () => {
    const id = estado.pedidoA.pedidoId;
    const directo = await fetch(`http://127.0.0.1:8082/orders/${id}`);
    const conTokenUsuarioFalso = await fetch(`http://127.0.0.1:8082/orders/${id}`, { headers: { "X-User-Token": "eyJhbGciOiJub25lIn0.e30." } });
    // token de servicio correcto pero JWT de usuario firmado con otra clave
    const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    const falso = jwt.sign({ rol: "ADMIN" }, privateKey, { algorithm: "RS256", keyid: "falso", subject: crypto.randomUUID(), issuer: "fukusuke-auth", audience: "fukusuke-api", expiresIn: 600 });
    const forjado = await fetch(`http://127.0.0.1:8082/orders/${id}`, { headers: { Authorization: `Bearer ${H.secreto("gw-orders-token")}`, "X-User-Token": falso } });
    const gql = await fetch("http://127.0.0.1:4000/graphql", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operationName: "ResumenPedido", variables: { pedidoId: id } }) });
    const ok = directo.status === 401 && conTokenUsuarioFalso.status === 401 && forjado.status === 401 && gql.status === 401;
    H.evidencias.push({ quien: "curl directo", method: "GET", ruta: `http://127.0.0.1:8082/orders/${id.slice(0, 8)}…`, status: directo.status, resumen: "Falta credencial de servicio" });
    H.registrar("V5", "Acceso directo al backend", "401 sin token de servicio; 401 con JWT forjado; GraphQL privado 401",
      `orders ${directo.status}; token falso ${conTokenUsuarioFalso.status}; JWT forjado ${forjado.status}; graphql ${gql.status}`, ok);
    assert.ok(ok);
  });

  it("V7 — GraphQL: consulta no registrada, campo no autorizado, profundidad e introspección → 400", async () => {
    const q1 = await clienteA.req("POST", "/api/v1/graphql", { body: { query: `{ resumenPedido(pedidoId:"${estado.pedidoA.pedidoId}") { pedidoId cliente { run } } }` } });
    const q2 = await clienteA.req("POST", "/api/v1/graphql", { body: { query: "{ __schema { types { name } } }" } });
    const q3 = await clienteA.req("POST", "/api/v1/graphql", { body: { operationName: "ResumenPedido", query: "query ResumenPedido($pedidoId: ID!) { resumenPedido(pedidoId: $pedidoId) { items { producto { id } } } }", variables: { pedidoId: estado.pedidoA.pedidoId } } });
    const ok = [q1, q2, q3].every((q) => q.status === 400 && q.body.errors[0].extensions.code === "OPERATION_NOT_ALLOWED");
    H.registrar("V7", "Consultas GraphQL no permitidas", "400 OPERATION_NOT_ALLOWED", `${q1.status}/${q2.status}/${q3.status}`, ok);
    assert.ok(ok);
  });

  it("V13 — MongoDB: cada servicio entra solo a su base (analytics_svc no lee la bitácora; audit_svc no lee ventas)", async (t) => {
    const { MongoClient } = require("mongodb");
    const { uriMongo } = require("../shared/mongo");
    // ¿el servidor exige usuario? (el servicio MongoDB de Windows viene sin control de acceso; Docker y estas pruebas sí lo activan)
    let exige = true;
    const anonimo = new MongoClient(uriMongo({}), { serverSelectionTimeoutMS: 3000 });
    try { await anonimo.connect(); await anonimo.db("fk_auditoria").collection("eventos").findOne({}); exige = false; } catch { exige = true; } finally { await anonimo.close(); }
    if (!exige) {
      H.registrar("V13", "Aislamiento de bases MongoDB por servicio", "cada usuario solo lee su base", "no aplica: este MongoDB no exige usuario (por defecto en Windows); se comprueba con --auth / Docker", true);
      t.skip("MongoDB sin control de acceso");
      return;
    }
    const intentar = async (servicio, base) => {
      const c = new MongoClient(uriMongo({ usuario: `${servicio}_svc`, clave: H.secreto(`mongo-${servicio}`), base: servicio === "audit" ? "fk_auditoria" : "fk_analytics" }), { serverSelectionTimeoutMS: 3000 });
      try { await c.connect(); await c.db(base).collection("eventos").findOne({}); return "permitido"; } catch (e) { return e.codeName || "error"; } finally { await c.close(); }
    };
    const propiaA = await intentar("analytics", "fk_analytics");
    const ajenaA = await intentar("analytics", "fk_auditoria");
    const propiaB = await intentar("audit", "fk_auditoria");
    const ajenaB = await intentar("audit", "fk_analytics");
    const ok = propiaA === "permitido" && propiaB === "permitido" && ajenaA === "Unauthorized" && ajenaB === "Unauthorized";
    H.registrar("V13", "Aislamiento de bases MongoDB por servicio", "cada usuario lee su base; la base del otro servicio → Unauthorized",
      `analytics_svc: propia ${propiaA}, bitácora ${ajenaA}; audit_svc: propia ${propiaB}, ventas ${ajenaB}`, ok);
    assert.ok(ok);
  });

  it("V9 — CSRF: escritura sin cabecera anti-CSRF → 403", async () => {
    const p = estado.productos[0];
    const r = await clienteA.req("POST", "/api/v1/orders", { body: { items: [{ productoId: p.id, cantidad: 1 }], direccionId: estado.dirA }, sinCsrf: true });
    H.registrar("V9", "Escritura sin token anti-CSRF", "403", String(r.status), r.status === 403);
    assert.equal(r.status, 403);
  });

  it("T13 — inventory detenido: carta 503 y luego se recupera; crear pedido 503 sin crear nada; G01 con error parcial", async () => {
    const dbp = await H.db();
    const [[{ antes }]] = await dbp.query("SELECT COUNT(*) antes FROM fk_orders.pedidos");
    process.kill(Number(fs.readFileSync(`${ROOT}/.run/pids/inventory.pid`, "utf8")));
    let r, g, despues, carta;
    try {
      await H.espera(500);
      // con sesión para no usar la caché de 60 s que el gateway aplica a la carta anónima
      carta = await clienteA.req("GET", "/api/v1/products?size=50");
      const p = estado.productos[0];
      r = await clienteA.req("POST", "/api/v1/orders", { body: { items: [{ productoId: p.id, cantidad: 1 }], direccionId: estado.dirA }, headers: { "Idempotency-Key": crypto.randomUUID() } });
      g = await clienteA.req("POST", "/api/v1/graphql", { body: { operationName: "ResumenPedido", variables: { pedidoId: estado.pedidoA.pedidoId } } });
      [[{ despues }]] = await dbp.query("SELECT COUNT(*) despues FROM fk_orders.pedidos");
    } finally {
      execSync(`"${process.execPath}" "${ROOT}/scripts/start.js" --solo inventory`);
    }
    let recuperada = null;
    for (let i = 0; i < 20 && !(recuperada && recuperada.status === 200); i++) {
      await H.espera(500);
      recuperada = await clienteA.req("GET", "/api/v1/products?size=50");
    }
    const cartaOk = carta.status === 503 && carta.body.error.code === "SERVICE_UNAVAILABLE" && !("items" in carta.body) &&
      recuperada.status === 200 && recuperada.body.items.length === estado.productos.length;
    const parcial = g.status === 200 && g.body.data.resumenPedido && g.body.data.resumenPedido.estado && g.body.data.resumenPedido.items[0].producto === null &&
      g.body.errors.some((e) => e.extensions.code === "INVENTORY_UNAVAILABLE");
    const ok = cartaOk && r.status === 503 && antes === despues && parcial;
    H.registrar("T13", "Falla de inventory y recuperación", "carta 503 sin datos y 200 al reiniciar inventory; pedido 503 y no se crea; G01 con producto null + INVENTORY_UNAVAILABLE",
      `carta ${carta.status} → ${recuperada.status} (${recuperada.body.items ? recuperada.body.items.length : 0} productos); pedido ${r.status}; pedidos ${antes}→${despues}; G01 parcial: ${parcial}`, ok);
    assert.ok(ok);
  });

  it("V10 — fuerza bruta de login: bloqueo temporal tras 5 intentos (429)", async () => {
    const atacante = new H.Navegador("ATACANTE");
    const codigos = [];
    for (let i = 0; i < 6; i++) codigos.push((await atacante.req("POST", "/api/v1/auth/login", { body: { email: estado.nuevoEmail, password: "incorrecta" } })).status);
    const ok = codigos.slice(0, 4).every((c) => c === 401) && codigos[4] === 429 && codigos[5] === 429;
    H.registrar("V10", "Fuerza bruta de login", "401 ×4, luego 429 (cuenta bloqueada 15 min)", codigos.join(", "), ok);
    assert.ok(ok);
  });
});
