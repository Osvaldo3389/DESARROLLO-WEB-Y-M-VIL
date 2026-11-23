// analytics — proyección de ventas para RF9/CU8 alimentada por eventos (sin datos personales).
// Persistencia documental en MongoDB (base fk_analytics, usuario analytics_svc): cada evento de venta es un
// documento con _id = eventId, así la ingesta es idempotente sin transacciones; el reporte S19 se calcula
// con agregaciones. Se puede revisar en MongoDB Compass (fk_analytics → eventos).
process.env.SERVICE_NAME = process.env.SERVICE_NAME || "analytics";
const { createApp, finish, listen, h } = require("../../shared/service");
const { createSecretProvider } = require("../../shared/secrets");
const { conectarMongo, esDuplicado } = require("../../shared/mongo");
const { serviceAuth, allowCallers, createJwks, userContext, requirePermiso } = require("../../shared/auth");
const { E } = require("../../shared/errors");
const V = require("../../shared/validate");
const D = require("../../shared/documentos");

const TIPOS = ["PedidoPagado", "AjusteVenta", "PedidoEntregado"];
const CUENTAN = ["PedidoPagado", "AjusteVenta"]; // PedidoEntregado se guarda pero no suma ventas

async function main() {
  const secrets = createSecretProvider();
  const { db } = await conectarMongo(secrets, "analytics");
  const eventos = db.collection("eventos");
  const jwks = createJwks(process.env.AUTH_URL || "http://auth:8086");
  const tokens = [
    { caller: "gateway", ref: "gw-analytics-token", value: await secrets.obtener("gw-analytics-token") },
    { caller: "orders", ref: "analytics-ingest-token", value: await secrets.obtener("analytics-ingest-token") },
  ];
  const app = createApp({ jsonLimit: "32kb" });
  app.use(serviceAuth(tokens), userContext(jwks));

  // Ingesta idempotente de eventos (solo orders). Campos permitidos: ids, fecha, comuna, ítems y montos.
  app.post("/internal/events", allowCallers("orders"), h(async (req, res) => {
    const ev = req.body || {};
    if (!V.isUUID(ev.eventId) || !TIPOS.includes(ev.tipo) || !V.isDate(ev.fecha) || !V.isStr(ev.comuna, 1, 60) || !Number.isInteger(ev.total) || !Array.isArray(ev.items)) {
      throw E.badRequest("Evento inválido");
    }
    const items = ev.items
      .filter((it) => it && V.isUUID(it.productoId) && V.isStr(it.nombre, 1, 80) && Number.isInteger(it.cantidad) && Number.isInteger(it.subtotal))
      .map(({ productoId, nombre, cantidad, subtotal }) => ({ productoId, nombre, cantidad, subtotal }));
    const pedidos = ev.tipo === "PedidoPagado" ? 1 : ev.tipo === "AjusteVenta" ? Number(ev.pedidos || 0) : 0;
    try {
      await eventos.insertOne({ _id: ev.eventId.toLowerCase(), tipo: ev.tipo, fecha: ev.fecha, comuna: ev.comuna, total: ev.total, pedidos, items, recibidoEn: new Date() });
    } catch (e) {
      if (!esDuplicado(e)) throw e; // evento repetido: ya contado, no se vuelve a sumar
    }
    res.status(202).json({ recibido: true });
  }));

  function rangoValido(q) {
    const { desde, hasta } = q;
    if (!V.isDate(desde) || !V.isDate(hasta)) throw E.badRequest("desde y hasta deben tener formato AAAA-MM-DD");
    const dias = (Date.parse(hasta) - Date.parse(desde)) / 86400000;
    if (dias < 0 || dias > 366) throw E.badRequest("Rango inválido (máximo 366 días)");
    return { desde, hasta };
  }

  async function reporte(desde, hasta) {
    const filtro = { $match: { fecha: { $gte: desde, $lte: hasta }, tipo: { $in: CUENTAN } } };
    const [porDia, porComuna, top] = await Promise.all([
      eventos.aggregate([filtro, { $group: { _id: "$fecha", total: { $sum: "$total" }, pedidos: { $sum: "$pedidos" } } }, { $sort: { _id: 1 } }]).toArray(),
      eventos.aggregate([filtro, { $group: { _id: "$comuna", total: { $sum: "$total" }, pedidos: { $sum: "$pedidos" } } }, { $sort: { total: -1, _id: 1 } }]).toArray(),
      eventos.aggregate([filtro, { $unwind: "$items" },
        { $group: { _id: { productoId: "$items.productoId", nombre: "$items.nombre" }, unidades: { $sum: "$items.cantidad" }, monto: { $sum: "$items.subtotal" } } },
        { $sort: { unidades: -1, "_id.nombre": 1 } }, { $limit: 10 }]).toArray(),
    ]);
    const totalVentas = porDia.reduce((a, d) => a + Number(d.total), 0);
    const cantidadPedidos = porDia.reduce((a, d) => a + Number(d.pedidos), 0);
    return {
      desde, hasta, totalVentas, cantidadPedidos, ticketPromedio: cantidadPedidos ? Math.round(totalVentas / cantidadPedidos) : 0,
      porDia: porDia.map((d) => ({ fecha: d._id, total: Number(d.total), pedidos: Number(d.pedidos) })),
      porComuna: porComuna.map((d) => ({ comuna: d._id, total: Number(d.total), pedidos: Number(d.pedidos) })),
      topProductos: top.map((t) => ({ nombre: t._id.nombre, unidades: Number(t.unidades), monto: Number(t.monto) })),
    };
  }

  // S19 — reporte de ventas por período (DUENO / ADMIN)
  app.get("/reports/sales", allowCallers("gateway"), requirePermiso("reportes.ver"), h(async (req, res) => {
    const { desde, hasta } = rangoValido(req.query);
    res.json(await reporte(desde, hasta));
  }));

  // S30 — mismo reporte descargable en PDF o Excel (DUENO / ADMIN)
  app.get("/reports/sales/export", allowCallers("gateway"), requirePermiso("reportes.descargar"), h(async (req, res) => {
    const { desde, hasta } = rangoValido(req.query);
    const formato = req.query.formato;
    if (!["pdf", "xlsx"].includes(formato)) throw E.badRequest("formato debe ser pdf o xlsx");
    const r = await reporte(desde, hasta);
    const nombre = `reporte-ventas_${desde}_${hasta}.${formato}`;
    if (formato === "pdf") {
      const buf = await D.pdf("Reporte de ventas", `Período: ${desde} al ${hasta} · sin datos personales de clientes`, (doc, x) => {
        x.seccion("Resumen");
        x.dato("Total de ventas", D.clp(r.totalVentas));
        x.dato("Pedidos", r.cantidadPedidos.toLocaleString("es-CL"));
        x.dato("Ticket promedio", D.clp(r.ticketPromedio));
        x.seccion("Ventas por día");
        x.tabla([{ titulo: "Fecha", ancho: 2 }, { titulo: "Pedidos", ancho: 1, alinear: "right" }, { titulo: "Total", ancho: 2, alinear: "right" }],
          r.porDia.map((d) => [d.fecha, d.pedidos.toLocaleString("es-CL"), D.clp(d.total)]));
        x.seccion("Ventas por comuna");
        x.tabla([{ titulo: "Comuna", ancho: 2 }, { titulo: "Pedidos", ancho: 1, alinear: "right" }, { titulo: "Total", ancho: 2, alinear: "right" }],
          r.porComuna.map((d) => [d.comuna, d.pedidos.toLocaleString("es-CL"), D.clp(d.total)]));
        x.seccion("Productos más vendidos");
        x.tabla([{ titulo: "Producto", ancho: 3 }, { titulo: "Unidades", ancho: 1, alinear: "right" }, { titulo: "Monto", ancho: 2, alinear: "right" }],
          r.topProductos.map((t) => [t.nombre, t.unidades.toLocaleString("es-CL"), D.clp(t.monto)]));
      });
      return D.enviarArchivo(res, buf, D.TIPO_PDF, nombre);
    }
    const buf = await D.excel("Reporte de ventas", [
      { nombre: "Resumen", columnas: [{ titulo: "Indicador", clave: "k", ancho: 22 }, { titulo: "Valor", clave: "v", ancho: 18 }],
        filas: [{ k: "Desde", v: desde }, { k: "Hasta", v: hasta }, { k: "Total de ventas", v: r.totalVentas },
          { k: "Pedidos", v: r.cantidadPedidos }, { k: "Ticket promedio", v: r.ticketPromedio }] },
      { nombre: "Por día", columnas: [{ titulo: "Fecha", clave: "fecha", ancho: 14 }, { titulo: "Pedidos", clave: "pedidos", ancho: 10 },
        { titulo: "Total", clave: "total", ancho: 16, formato: D.FORMATO_CLP }], filas: r.porDia },
      { nombre: "Por comuna", columnas: [{ titulo: "Comuna", clave: "comuna", ancho: 20 }, { titulo: "Pedidos", clave: "pedidos", ancho: 10 },
        { titulo: "Total", clave: "total", ancho: 16, formato: D.FORMATO_CLP }], filas: r.porComuna },
      { nombre: "Top productos", columnas: [{ titulo: "Producto", clave: "nombre", ancho: 28 }, { titulo: "Unidades", clave: "unidades", ancho: 10 },
        { titulo: "Monto", clave: "monto", ancho: 16, formato: D.FORMATO_CLP }], filas: r.topProductos },
    ]);
    D.enviarArchivo(res, buf, D.TIPO_XLSX, nombre);
  }));

  finish(app);
  listen(app, Number(process.env.PORT || 8085));
}
main().catch((e) => { console.error(e); process.exit(1); });
