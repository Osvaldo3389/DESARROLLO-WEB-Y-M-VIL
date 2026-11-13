// Prueba de humo SIN datos ficticios: recorre el sistema con las cuentas reales del local y el cliente de prueba
// (cliente@fukusuke.cl) y revisa que MongoDB tenga las bases que se ven en Compass. Deja 1 pedido pagado de ese cliente.
// Requiere el sistema levantado (npm run start:bg o iniciar.bat).   Uso:  npm run humo
// Nota: entra como admin y dueño; como el personal tiene sesión única, si tenías abierta esa cuenta en el navegador
// tendrás que volver a ingresar.
const { RAIZ } = require("../shared/env");
const path = require("path");
const crypto = require("crypto");
const { spawnSync } = require("child_process");

// HTTPS con el certificado de desarrollo: se vuelve a ejecutar confiando en la CA local
if (!process.env.FK_HUMO) {
  const r = spawnSync(process.execPath, [__filename], { stdio: "inherit", env: { ...process.env, FK_HUMO: "1", NODE_EXTRA_CA_CERTS: path.join(RAIZ, "secrets", "tls-ca-cert") } });
  process.exit(r.status === null ? 1 : r.status);
}

const H = require("../tests/helpers");
const resultados = [];
const paso = (nombre, ok, detalle = "") => { resultados.push(ok); console.log(`${ok ? "OK   " : "FALLA"} ${nombre}${detalle ? " — " + detalle : ""}`); };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const puerto = process.env.GATEWAY_PORT || 8443;
  console.log(`Prueba de humo contra https://localhost:${puerto}\n`);
  const anon = new H.Navegador("ANONIMO");
  const carta = await anon.req("GET", "/api/v1/products?size=50");
  paso("Carta pública (R01)", carta.status === 200 && carta.body.items.length > 0, `${carta.body && carta.body.items ? carta.body.items.length : 0} productos`);
  const comunas = await anon.req("GET", "/api/v1/comunas");
  paso("Comunas con despacho para el registro (R41)", comunas.status === 200 && comunas.body.status === 200 && Array.isArray(comunas.body.data) && comunas.body.data.length > 0,
    comunas.body && comunas.body.data ? comunas.body.data.map((c) => `${c.nombre} (${c.provincia || "?"}, ${c.region || "?"})`).join(", ") : `status ${comunas.status}`);

  const cliente = new H.Navegador("CLIENTE");
  await cliente.login("cliente", H.secreto("seed-cliente-base-password"));
  const me = await cliente.req("GET", "/api/v1/clients/me");
  paso("Entrar como cliente con su nombre de usuario (cliente)", me.status === 200, me.body && me.body.nombre);
  const prod = carta.body.items.find((p) => p.nombre === "California Roll") || carta.body.items[0];
  const ped = await cliente.req("POST", "/api/v1/orders", { body: { items: [{ productoId: prod.id, cantidad: 1 }], direccionId: me.body.direcciones[0].direccionId },
    headers: { "Idempotency-Key": crypto.randomUUID() } });
  paso("Crear pedido (R06, MySQL fk_orders)", ped.status === 201, ped.body && `${ped.body.pedidoId} total $${ped.body.total}`);
  const pago = await cliente.req("POST", "/api/v1/payments", { body: { pedidoId: ped.body.pedidoId, metodo: "SERVIPAG" }, headers: { "Idempotency-Key": crypto.randomUUID() } });
  const token = /\/pagar\/([0-9a-f]+)/.exec(pago.body.redirectUrl)[1];
  const aprobado = await fetch(`http://127.0.0.1:8090/pagar/${token}/aprobar`, { method: "POST", headers: { Accept: "application/json" } }).then((x) => x.json());
  let estadoPedido = "";
  for (let i = 0; i < 20 && estadoPedido !== "PAGADO"; i++) { await espera(300); estadoPedido = (await cliente.req("GET", `/api/v1/orders/${ped.body.pedidoId}`)).body.estado; }
  paso("Pagar en el simulador de Servipag", aprobado.avisoStatus === 200 && estadoPedido === "PAGADO", estadoPedido);
  const boleta = await cliente.req("GET", `/api/v1/payments/${pago.body.pagoId}/boleta/pdf`, { binario: true });
  paso("Descargar boleta en PDF (R34)", boleta.status === 200 && boleta.buffer.subarray(0, 5).toString() === "%PDF-", boleta.headers.get("content-disposition"));

  const dueno = new H.Navegador("DUENO");
  await dueno.login("dueno", H.secreto("seed-dueno-password"));
  const hoy = new Date().toISOString().slice(0, 10);
  const desde = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  let rep = null;
  for (let i = 0; i < 20; i++) { // el evento de venta llega a analytics por el outbox (cada 5 s)
    rep = await dueno.req("GET", `/api/v1/reports/sales?desde=${desde}&hasta=${hoy}`);
    if (rep.status === 200 && rep.body.cantidadPedidos > 0) break;
    await espera(1000);
  }
  paso("Reporte de ventas desde MongoDB fk_analytics (R19)", rep.status === 200 && rep.body.cantidadPedidos > 0, rep.body && `${rep.body.cantidadPedidos} pedidos, $${rep.body.totalVentas}`);
  const pdf = await dueno.req("GET", `/api/v1/reports/sales/export?desde=${desde}&hasta=${hoy}&formato=pdf`, { binario: true });
  const xlsx = await dueno.req("GET", `/api/v1/reports/sales/export?desde=${desde}&hasta=${hoy}&formato=xlsx`, { binario: true });
  paso("Descargar reporte en PDF y Excel (R33)", pdf.status === 200 && xlsx.status === 200 && xlsx.buffer.subarray(0, 2).toString() === "PK",
    `${pdf.buffer ? pdf.buffer.length : 0} B y ${xlsx.buffer ? xlsx.buffer.length : 0} B`);

  const admin = new H.Navegador("ADMIN");
  await admin.login("admin", H.secreto("seed-admin-password"));
  let ev = null;
  for (let i = 0; i < 10 && !ev; i++) { await espera(500); const a = await admin.req("GET", `/api/v1/audit?correlationId=${ped.correlationId}`); ev = a.body && a.body.items[0]; }
  paso("Bitácora: el pedido quedó registrado (R32, MongoDB fk_auditoria)", !!ev && ev.ruta === "R06", ev && `${ev.metodo} ${ev.path} → ${ev.status} ${ev.resultado} (${ev.actor.rol})`);

  const roles = await admin.req("GET", "/api/v1/roles");
  const clienteBitacora = await cliente.req("GET", "/api/v1/audit?size=1");
  const resumenRoles = roles.body && roles.body.roles ? roles.body.roles.map((r) => `${r.nombre} ${r.permisos.length}`).join(" · ") : "";
  paso("Roles y permisos desde la BD (R38): el cliente no ve la bitácora", roles.status === 200 && roles.body.roles.length === 4 && clienteBitacora.status === 403,
    `${resumenRoles}; cliente → bitácora ${clienteBitacora.status}`);

  const enCurso = await admin.req("GET", "/api/v1/orders?estado=en_curso&size=50");
  const mio = enCurso.body && enCurso.body.items ? enCurso.body.items.find((p) => p.pedidoId === ped.body.pedidoId) : null;
  const clientes = await admin.req("GET", "/api/v1/clients?size=5");
  const clienteNoLista = await cliente.req("GET", "/api/v1/orders");
  paso("Pedidos en curso (R39) y lista de clientes (R24) para el personal", enCurso.status === 200 && !!mio && !!mio.cliente && clientes.status === 200 && clienteNoLista.status === 403,
    `${enCurso.body ? enCurso.body.total : 0} en curso (el nuevo: ${mio ? `${mio.estado}, ${mio.cliente}` : "no aparece"}); clientes ${clientes.body ? clientes.body.total : 0}; cliente → lista 403: ${clienteNoLista.status === 403}`);

  const ventas = await (await H.mongo("fk_analytics")).collection("eventos").countDocuments();
  const bitacora = await (await H.mongo("fk_auditoria")).collection("eventos").countDocuments();
  paso("MongoDB listo para Compass", ventas > 0 && bitacora > 0, `fk_analytics.eventos: ${ventas} · fk_auditoria.eventos: ${bitacora}`);
  await H.cerrarMongo();
  await (await H.db()).end();

  const fallas = resultados.filter((x) => !x).length;
  console.log(`\n${fallas ? `✖ ${fallas} paso(s) fallaron` : "✔ Todo OK"} (${resultados.length - fallas}/${resultados.length}).`);
  const resend = require("fs").existsSync(require("path").join(require("path").resolve(process.env.SECRETS_DIR || require("path").join(__dirname, "..", "secrets")), "resend-api-key"));
  console.log(resend ? "Correos: salen por Resend a la bandeja real (como ConviData)." : "Correos: bandeja de prueba http://localhost:8025 (para correos reales: configurar-correo.bat).");
  console.log("MongoDB Compass: conéctate a mongodb://localhost:27017 y abre fk_analytics → eventos y fk_auditoria → eventos.");
  process.exit(fallas ? 1 : 0);
}
main().catch((e) => {
  const codigo = e.cause && (e.cause.code || (e.cause.errors && e.cause.errors[0] && e.cause.errors[0].code));
  if (codigo === "ECONNREFUSED") console.error("✖ Fukusuke no está corriendo. Primero abre iniciar.bat (o npm run start:bg) y vuelve a probar.");
  else console.error("✖ La prueba de humo se detuvo:", e.message, e.cause ? `(${codigo || e.cause.message})` : "");
  process.exit(1);
});
