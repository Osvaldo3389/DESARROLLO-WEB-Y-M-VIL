// orders — ciclo de vida del pedido, anulaciones (RF3), cola y estados de despacho (RF13). Autoridad del estado.
process.env.SERVICE_NAME = process.env.SERVICE_NAME || "orders";
const crypto = require("crypto");
const { EventEmitter } = require("events");
const { createApp, finish, listen, h } = require("../../shared/service");
const { createSecretProvider } = require("../../shared/secrets");
const { createPool, tx } = require("../../shared/db");
const { serviceAuth, allowCallers, createJwks, userContext, requirePermiso } = require("../../shared/auth");
const { callService } = require("../../shared/http");
const { E } = require("../../shared/errors");
const log = require("../../shared/log");
const V = require("../../shared/validate");
const { iniciarGrpc } = require("./grpc");

const INVENTORY = process.env.INVENTORY_URL || "http://inventory:8081";
const CLIENTS = process.env.CLIENTS_URL || "http://clients:8083";
const ANALYTICS = process.env.ANALYTICS_URL || "http://analytics:8085";
const COMUNAS_COBERTURA = (process.env.COBERTURA_COMUNAS || "Maipú").split(",").map((s) => s.trim()).filter(Boolean);
const COBERTURA = COMUNAS_COBERTURA.map((s) => s.toLowerCase());
// Provincia y región de las comunas cercanas al local (para el catálogo público de comunas con despacho, S39)
const UBICACION = {
  "maipú": ["Santiago", "Metropolitana"], "cerrillos": ["Santiago", "Metropolitana"], "estación central": ["Santiago", "Metropolitana"],
  "pudahuel": ["Santiago", "Metropolitana"], "lo prado": ["Santiago", "Metropolitana"], "cerro navia": ["Santiago", "Metropolitana"],
  "quinta normal": ["Santiago", "Metropolitana"], "lo espejo": ["Santiago", "Metropolitana"], "pedro aguirre cerda": ["Santiago", "Metropolitana"],
  "santiago": ["Santiago", "Metropolitana"], "padre hurtado": ["Talagante", "Metropolitana"], "san bernardo": ["Maipo", "Metropolitana"],
};
const slug = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const iso = (v) => (v ? new Date(String(v).replace(" ", "T") + "Z").toISOString() : null);
const TRANSICIONES = { PAGADO: ["EN_PREPARACION"], EN_PREPARACION: ["EN_CAMINO"], EN_CAMINO: ["ENTREGADO"] };

async function main() {
  const secrets = createSecretProvider();
  const pool = await createPool(secrets, "orders");
  const jwks = createJwks(process.env.AUTH_URL || "http://auth:8086");
  // credenciales internas: se resuelven en cada llamada (caché con vencimiento + rotación), no quedan fijas al arrancar
  const invToken = secrets.porReferencia("orders-inventory-token");
  const cliToken = secrets.porReferencia("orders-clients-token");
  const anaToken = secrets.porReferencia("analytics-ingest-token");
  await invToken(); await cliToken(); await anaToken();
  const tokens = [
    { caller: "gateway", ref: "gw-orders-token", value: await secrets.obtener("gw-orders-token") },
    { caller: "payments", ref: "payments-orders-token", value: await secrets.obtener("payments-orders-token") },
    { caller: "graphql", ref: "gql-orders-read", value: await secrets.obtener("gql-orders-read") },
  ];

  // ---------- cola de cocina en vivo (gRPC StreamKitchenOrders) ----------
  const cocina = new EventEmitter();
  const EN_COLA = ["PAGADO", "EN_PREPARACION", "EN_CAMINO"];
  const aCocina = (p, items) => ({
    pedido_id: p.pedido_id, estado: p.estado, pagado_en: iso(p.pagado_en) || "", calle: p.envio_calle || "", numero: p.envio_numero || "",
    comuna: p.envio_comuna || "",
    items: items.filter((i) => i.pedido_id === p.pedido_id && i.estado === "VIGENTE")
      .map((i) => ({ producto_id: i.producto_id, nombre: i.nombre_producto, cantidad: i.cantidad })),
  });
  async function pedidoCocina(id) {
    const [[p]] = await pool.query("SELECT * FROM pedidos WHERE pedido_id = ?", [id]);
    if (!p) return null;
    const [items] = await pool.query("SELECT * FROM detalles WHERE pedido_id = ?", [id]);
    return aCocina(p, items);
  }
  async function colaActual() {
    const [rows] = await pool.query("SELECT * FROM pedidos WHERE estado IN (?) ORDER BY pagado_en ASC, pedido_id ASC LIMIT 50", [EN_COLA]);
    const ids = rows.map((r) => r.pedido_id);
    const [items] = ids.length ? await pool.query("SELECT * FROM detalles WHERE pedido_id IN (?)", [ids]) : [[]];
    return rows.map((p) => aCocina(p, items));
  }
  // Se llama DESPUÉS del commit: la pantalla de cocina nunca ve un cambio que se deshizo
  async function avisarCocina(tipo, id) {
    try {
      const pedido = await pedidoCocina(id);
      if (pedido) cocina.emit("evento", { tipo, pedido, ocurrido_en: new Date().toISOString() });
    } catch (e) { log.warn("no se pudo avisar a la cocina", { msg: e.message }); }
  }

  // ---------- utilidades ----------
  async function cargarPedido(conn, id, lock = false) {
    const [[p]] = await conn.query(`SELECT * FROM pedidos WHERE pedido_id = ?${lock ? " FOR UPDATE" : ""}`, [id]);
    if (!p) return null;
    const [items] = await conn.query("SELECT * FROM detalles WHERE pedido_id = ? ORDER BY nombre_producto", [id]);
    p.items = items;
    return p;
  }
  const dto = (p, verMotivo = true) => ({
    pedidoId: p.pedido_id, estado: p.estado, total: p.total, creadoEn: iso(p.creado_en), pagadoEn: iso(p.pagado_en), comuna: p.envio_comuna,
    items: p.items.map((i) => ({
      itemId: i.detalle_id, productoId: i.producto_id, nombre: i.nombre_producto, cantidad: i.cantidad,
      precioUnitario: i.precio_unitario, subtotal: i.estado === "VIGENTE" ? i.cantidad * i.precio_unitario : 0, estado: i.estado,
      ...(verMotivo && i.motivo_anulacion ? { motivo: i.motivo_anulacion } : {}),
    })),
  });
  // Propiedad: CLIENTE solo ve lo suyo; si no, 404 (no revela existencia)
  function verificarAcceso(p, user) {
    if (!p) throw E.notFound("Pedido no encontrado");
    if (user.rol !== "CLIENTE") return; // personal con permiso (revisado antes): ve cualquier pedido
    if (user.rol === "CLIENTE" && p.cliente_id === user.sub) return;
    throw E.notFound("Pedido no encontrado");
  }
  async function recalcular(conn, pedidoId) {
    const [[{ total }]] = await conn.query("SELECT COALESCE(SUM(cantidad * precio_unitario), 0) AS total FROM detalles WHERE pedido_id = ? AND estado = 'VIGENTE'", [pedidoId]);
    await conn.query("UPDATE pedidos SET total = ? WHERE pedido_id = ?", [Number(total), pedidoId]);
    return Number(total);
  }
  async function consultarInventario(ids, correlationId) {
    const r = await callService(`${INVENTORY}/internal/availability`, { method: "POST", token: invToken, body: { ids }, timeoutMs: 2000, correlationId });
    if (r.status !== 200) throw E.unavailable("No fue posible validar disponibilidad");
    return new Map(r.body.map((x) => [x.productoId, x]));
  }
  async function encolarEvento(conn, tipo, payload) {
    await conn.query("INSERT INTO outbox (event_id, tipo, payload) VALUES (?,?,?)", [crypto.randomUUID(), tipo, JSON.stringify(payload)]);
  }
  const eventoVenta = (p, tipo) => ({
    pedidoId: p.pedido_id, fecha: (p.pagado_en || p.creado_en).slice(0, 10), comuna: p.envio_comuna, total: p.total,
    items: p.items.filter((i) => i.estado === "VIGENTE").map((i) => ({ productoId: i.producto_id, nombre: i.nombre_producto, cantidad: i.cantidad, subtotal: i.cantidad * i.precio_unitario })),
    tipo,
  });

  // Outbox → analytics (reintentos; consistencia eventual). Vacía la cola por lotes de 100 en cada ciclo
  // (máx. 2.000 eventos por ciclo) y nunca corre dos ciclos a la vez.
  let despachando = false;
  async function despacharOutbox() {
    if (despachando || ANALYTICS === "off") return; // demo modular sin analytics: los eventos quedan en el outbox
    despachando = true;
    try {
      for (let lote = 0; lote < 20; lote++) {
        const [rows] = await pool.query("SELECT * FROM outbox WHERE enviado_en IS NULL AND intentos < 20 ORDER BY creado_en LIMIT 100");
        let fallo = false;
        for (const ev of rows) {
          try {
            const payload = typeof ev.payload === "string" ? JSON.parse(ev.payload) : ev.payload;
            const r = await callService(`${ANALYTICS}/internal/events`, { method: "POST", token: anaToken, body: { eventId: ev.event_id, tipo: ev.tipo, ...payload }, timeoutMs: 3000 });
            if (r.status !== 202) throw new Error(String(r.status));
            await pool.query("UPDATE outbox SET enviado_en = UTC_TIMESTAMP() WHERE event_id = ?", [ev.event_id]);
          } catch (e) {
            await pool.query("UPDATE outbox SET intentos = intentos + 1 WHERE event_id = ?", [ev.event_id]);
            log.warn("evento pendiente para analytics", { eventId: ev.event_id });
            fallo = true;
            break;
          }
        }
        if (fallo || rows.length < 100) break;
      }
    } finally {
      despachando = false;
    }
  }
  setInterval(() => despacharOutbox().catch(() => {}), Number(process.env.OUTBOX_INTERVAL_MS || 30000)).unref();
  setTimeout(() => despacharOutbox().catch(() => {}), 2000).unref();

  // Retención: a los 12 meses los pedidos cerrados conservan solo la comuna (para reportes)
  const retencion = () => pool.query(`UPDATE pedidos SET envio_calle = NULL, envio_numero = NULL
    WHERE creado_en < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 12 MONTH) AND estado IN ('ENTREGADO','ANULADO') AND envio_calle IS NOT NULL`).catch(() => {});
  retencion();
  setInterval(retencion, 24 * 3600 * 1000).unref();

  const app = createApp();
  app.use(serviceAuth(tokens), userContext(jwks));

  // Idempotencia de S06: misma clave + mismo contenido → mismo pedido (no se crea otro); otra solicitud con la clave → 409
  async function pedidoPrevio(clienteId, clave, reqHash) {
    const [[previo]] = await pool.query("SELECT pedido_id, request_hash FROM pedidos WHERE cliente_id = ? AND idempotency_key = ?", [clienteId, clave]);
    if (!previo) return null;
    if (previo.request_hash !== reqHash) throw E.conflict("La Idempotency-Key ya se usó con otro pedido", "IDEMPOTENCY_CONFLICT");
    return cargarPedido(pool, previo.pedido_id);
  }
  const responderPrevio = (res, p) => res.status(200).set("Idempotent-Replayed", "true").json(dto(p));

  // S06 — crear pedido (total calculado en servidor con precios de inventory; idempotente por Idempotency-Key)
  app.post("/orders", allowCallers("gateway"), requirePermiso("pedidos.crear"), h(async (req, res) => {
    const clave = req.headers["idempotency-key"];
    if (!V.isUUID(clave)) throw E.badRequest("Idempotency-Key (UUID) es obligatoria");
    V.assertObject(req.body);
    const { items, direccionId } = req.body;
    if (!Array.isArray(items) || items.length < 1 || items.length > 30) throw E.badRequest("El pedido debe tener entre 1 y 30 ítems");
    const agrupado = new Map();
    for (const it of items) {
      if (!it || !V.isUUID(it.productoId) || !V.isInt(it.cantidad, 1, 20)) throw E.badRequest("Cada ítem requiere productoId válido y cantidad entre 1 y 20");
      agrupado.set(it.productoId.toLowerCase(), (agrupado.get(it.productoId.toLowerCase()) || 0) + it.cantidad);
    }
    for (const c of agrupado.values()) if (c > 20) throw E.badRequest("Máximo 20 unidades por producto");
    V.requireUUID(direccionId, "direccionId");
    // huella de la solicitud: solo lo que decide el pedido (ítems agrupados y dirección); precios del navegador no cuentan
    const reqHash = crypto.createHash("sha256")
      .update(JSON.stringify({ items: [...agrupado].sort((a, b) => a[0].localeCompare(b[0])), direccionId: direccionId.toLowerCase() })).digest("hex");
    const previo = await pedidoPrevio(req.user.sub, clave.toLowerCase(), reqHash);
    if (previo) return responderPrevio(res, previo);

    const rd = await callService(`${CLIENTS}/internal/clients/${req.user.sub}/addresses/${direccionId}`, { token: cliToken, correlationId: req.correlationId });
    if (rd.status === 404) throw E.notFound("Dirección no encontrada");
    if (rd.status !== 200) throw E.unavailable("No fue posible obtener la dirección");
    const dir = rd.body;
    if (!COBERTURA.includes(dir.comuna.trim().toLowerCase())) throw E.unprocessable("La dirección está fuera del radio de despacho (3 km desde el local en Maipú)", "FUERA_DE_COBERTURA");

    const inv = await consultarInventario([...agrupado.keys()], req.correlationId);
    const noDisp = [...agrupado.keys()].filter((id) => !inv.has(id) || !inv.get(id).disponible);
    if (noDisp.length) throw E.conflict("Hay productos que no están disponibles", "PRODUCTO_NO_DISPONIBLE");

    const pedidoId = crypto.randomUUID();
    try {
      await tx(pool, async (conn) => {
        let total = 0;
        for (const [pid, cant] of agrupado) total += inv.get(pid).precio * cant;
        await conn.query(`INSERT INTO pedidos (pedido_id, cliente_id, estado, total, creado_en, direccion_id, envio_calle, envio_numero, envio_comuna, idempotency_key, request_hash)
          VALUES (?,?, 'PENDIENTE_PAGO', ?, UTC_TIMESTAMP(3), ?,?,?,?,?,?)`,
          [pedidoId, req.user.sub, total, direccionId, dir.calle, dir.numero, dir.comuna, clave.toLowerCase(), reqHash]);
        for (const [pid, cant] of agrupado) {
          const p = inv.get(pid);
          await conn.query("INSERT INTO detalles (detalle_id, pedido_id, producto_id, nombre_producto, cantidad, precio_unitario) VALUES (?,?,?,?,?,?)",
            [crypto.randomUUID(), pedidoId, pid, p.nombre, cant, p.precio]);
        }
      });
    } catch (e) {
      // dos envíos simultáneos con la misma clave: el índice único deja pasar solo uno; el otro devuelve ese mismo pedido
      if (e.code !== "ER_DUP_ENTRY") throw e;
      const ganador = await pedidoPrevio(req.user.sub, clave.toLowerCase(), reqHash);
      if (!ganador) throw e;
      return responderPrevio(res, ganador);
    }
    const p = await cargarPedido(pool, pedidoId);
    res.status(201).json(dto(p));
  }));

  // S07 — modificar cantidad (dueño, pedido pendiente)
  app.put("/orders/:id/items/:itemId", allowCallers("gateway"), requirePermiso("pedidos.crear"), h(async (req, res) => {
    const id = V.requireUUID(req.params.id);
    const itemId = V.requireUUID(req.params.itemId, "itemId");
    V.assertObject(req.body);
    if (!V.isInt(req.body.cantidad, 1, 20)) throw E.badRequest("cantidad debe estar entre 1 y 20");
    const p0 = await cargarPedido(pool, id);
    verificarAcceso(p0, req.user);
    const it0 = p0.items.find((i) => i.detalle_id === itemId);
    if (!it0 || it0.estado !== "VIGENTE") throw E.notFound("Ítem no encontrado");
    const inv = await consultarInventario([it0.producto_id], req.correlationId);
    if (!inv.get(it0.producto_id) || !inv.get(it0.producto_id).disponible) throw E.conflict("Producto no disponible", "PRODUCTO_NO_DISPONIBLE");
    await tx(pool, async (conn) => {
      const p = await cargarPedido(conn, id, true);
      if (p.estado !== "PENDIENTE_PAGO") throw E.conflict("El pedido ya no se puede modificar", "ESTADO_INVALIDO");
      await conn.query("UPDATE detalles SET cantidad = ? WHERE detalle_id = ? AND pedido_id = ?", [req.body.cantidad, itemId, id]);
      await recalcular(conn, id);
    });
    res.json(dto(await cargarPedido(pool, id)));
  }));

  // S08 — anulación lógica con motivo (dueño en PENDIENTE_PAGO; ADMIN también después del pago)
  app.patch("/orders/:id/items/:itemId/anulacion", allowCallers("gateway"), requirePermiso("pedidos.anular"), h(async (req, res) => {
    const id = V.requireUUID(req.params.id);
    const itemId = V.requireUUID(req.params.itemId, "itemId");
    V.assertObject(req.body);
    if (!V.isStr(req.body.motivo, 5, 200)) throw E.badRequest("El motivo debe tener entre 5 y 200 caracteres");
    const efectoCocina = await tx(pool, async (conn) => {
      const p = await cargarPedido(conn, id, true);
      verificarAcceso(p, req.user);
      const it = p.items.find((i) => i.detalle_id === itemId);
      if (!it) throw E.notFound("Ítem no encontrado");
      if (it.estado === "ANULADO") throw E.conflict("El ítem ya está anulado", "ESTADO_INVALIDO");
      if (req.user.rol === "CLIENTE" && p.estado !== "PENDIENTE_PAGO") throw E.conflict("Pedido pagado: solo el administrador puede anular", "ESTADO_INVALIDO");
      if (["ANULADO", "ENTREGADO"].includes(p.estado)) throw E.conflict("El pedido no admite anulaciones", "ESTADO_INVALIDO");
      await conn.query("UPDATE detalles SET estado='ANULADO', motivo_anulacion=?, anulado_en=UTC_TIMESTAMP(), anulado_por=? WHERE detalle_id=?",
        [req.body.motivo.trim(), req.user.sub, itemId]);
      const total = await recalcular(conn, id);
      const eraPagado = p.estado !== "PENDIENTE_PAGO";
      if (total === 0) await conn.query("UPDATE pedidos SET estado = 'ANULADO' WHERE pedido_id = ?", [id]);
      if (eraPagado) {
        await encolarEvento(conn, "AjusteVenta", { pedidoId: id, fecha: (p.pagado_en || p.creado_en).slice(0, 10), comuna: p.envio_comuna,
          total: -(it.cantidad * it.precio_unitario), pedidos: total === 0 ? -1 : 0,
          items: [{ productoId: it.producto_id, nombre: it.nombre_producto, cantidad: -it.cantidad, subtotal: -(it.cantidad * it.precio_unitario) }] });
      }
      return EN_COLA.includes(p.estado) ? (total === 0 ? "SALE_DE_COLA" : "CAMBIO_ESTADO") : null;
    });
    if (efectoCocina) await avisarCocina(efectoCocina, id);
    res.json(dto(await cargarPedido(pool, id)));
  }));

  // S17 — cola de despacho en orden de llegada (pagadoEn asc). Lectura también para GraphQL (G02).
  app.get("/orders/dispatch-queue", allowCallers("gateway", "graphql"), requirePermiso("despacho.gestionar"), h(async (req, res) => {
    const first = req.query.first === undefined ? 20 : Number(req.query.first);
    if (!V.isInt(first, 1, 50)) throw E.badRequest("first debe estar entre 1 y 50");
    let cursorSql = "";
    const args = [];
    if (req.query.after) {
      const [ts, pid] = Buffer.from(String(req.query.after), "base64url").toString().split("|");
      if (!ts || !V.isUUID(pid)) throw E.badRequest("Cursor inválido");
      cursorSql = " AND (pagado_en > ? OR (pagado_en = ? AND pedido_id > ?))";
      args.push(ts, ts, pid);
    }
    const [rows] = await pool.query(`SELECT * FROM pedidos WHERE estado IN ('PAGADO','EN_PREPARACION','EN_CAMINO')${cursorSql}
      ORDER BY pagado_en ASC, pedido_id ASC LIMIT ?`, [...args, first + 1]);
    const page = rows.slice(0, first);
    const ids = page.map((r) => r.pedido_id);
    const [items] = ids.length ? await pool.query("SELECT * FROM detalles WHERE estado = 'VIGENTE' AND pedido_id IN (?)", [ids]) : [[]];
    const edges = page.map((p) => ({
      pedidoId: p.pedido_id, estado: p.estado, pagadoEn: iso(p.pagado_en), calle: p.envio_calle, numero: p.envio_numero, comuna: p.envio_comuna,
      items: items.filter((i) => i.pedido_id === p.pedido_id).map((i) => ({ productoId: i.producto_id, nombre: i.nombre_producto, cantidad: i.cantidad })),
    }));
    const last = page[page.length - 1];
    res.json({ edges, hasNextPage: rows.length > first, endCursor: last ? Buffer.from(`${last.pagado_en}|${last.pedido_id}`).toString("base64url") : null });
  }));

  // S37 — lista de pedidos en curso para el personal (permiso pedidos.listar). El nombre del cliente solo se agrega si
  // quien consulta también tiene clientes.ver; si no, se muestra solo la comuna.
  const EN_CURSO = ["PAGADO", "EN_PREPARACION", "EN_CAMINO"];
  const ESTADOS = ["PENDIENTE_PAGO", "PAGADO", "EN_PREPARACION", "EN_CAMINO", "ENTREGADO", "ANULADO"];
  app.get("/orders", allowCallers("gateway"), requirePermiso("pedidos.listar"), h(async (req, res) => {
    const estado = String(req.query.estado || "en_curso");
    const page = req.query.page === undefined ? 1 : Number(req.query.page);
    const size = req.query.size === undefined ? 20 : Number(req.query.size);
    if ((estado !== "en_curso" && estado !== "todos" && !ESTADOS.includes(estado)) || !V.isInt(page, 1, 100000) || !V.isInt(size, 1, 50))
      throw E.badRequest("Filtros o paginación inválidos");
    const filtro = estado === "todos" ? [] : estado === "en_curso" ? EN_CURSO : [estado];
    const where = filtro.length ? "WHERE estado IN (?)" : "";
    const args = filtro.length ? [filtro] : [];
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM pedidos ${where}`, args);
    const [rows] = await pool.query(`SELECT p.*, (SELECT COUNT(*) FROM detalles d WHERE d.pedido_id = p.pedido_id AND d.estado = 'VIGENTE') AS items
      FROM pedidos p ${where} ORDER BY COALESCE(p.pagado_en, p.creado_en) ${estado === "en_curso" ? "ASC" : "DESC"}, p.pedido_id LIMIT ? OFFSET ?`,
      [...args, size, (page - 1) * size]);
    let nombres = {};
    const verClientes = req.user.permisos.includes("clientes.ver");
    if (verClientes && rows.length) {
      const r = await callService(`${CLIENTS}/internal/clients/nombres`, { method: "POST", token: cliToken, body: { ids: [...new Set(rows.map((x) => x.cliente_id))] }, timeoutMs: 2000, correlationId: req.correlationId });
      if (r.status === 200) nombres = r.body;
    }
    res.json({
      items: rows.map((p) => ({ pedidoId: p.pedido_id, estado: p.estado, creadoEn: iso(p.creado_en), pagadoEn: iso(p.pagado_en), total: p.total,
        items: Number(p.items), comuna: p.envio_comuna, clienteId: p.cliente_id, ...(verClientes ? { cliente: nombres[p.cliente_id] || null } : {}) })),
      estado, page, size, total,
    });
  }));

  // S09 — consultar pedido (dueño o ADMIN). Lectura también para GraphQL (G01).
  app.get("/orders/:id", allowCallers("gateway", "graphql"), requirePermiso("pedidos.ver", "pedidos.listar"), h(async (req, res) => {
    const id = V.requireUUID(req.params.id);
    const p = await cargarPedido(pool, id);
    verificarAcceso(p, req.user);
    res.json(dto(p));
  }));

  // S18 — avanzar estado de despacho; EN_PREPARACION imprime la orden de despacho
  // S39 — comunas con despacho (catálogo público, sin sesión). Usa el formato de respuesta de la práctica de la
  // Semana 3 del curso: { status, message, data: [...] }; la página arma el <select> de comunas recorriendo data.
  app.get("/comunas", allowCallers("gateway"), (req, res) => {
    const data = COMUNAS_COBERTURA.map((nombre) => {
      const [provincia, region] = UBICACION[nombre.toLowerCase()] || [null, null];
      return { id: slug(nombre), nombre, provincia, region };
    });
    res.set("Cache-Control", "public, max-age=300");
    res.json({ status: 200, message: "Comunas con despacho obtenidas", data });
  });

  app.patch("/orders/:id/estado", allowCallers("gateway"), requirePermiso("despacho.gestionar"), h(async (req, res) => {
    const id = V.requireUUID(req.params.id);
    V.assertObject(req.body);
    const { estado, chofer } = req.body;
    if (!["EN_PREPARACION", "EN_CAMINO", "ENTREGADO"].includes(estado)) throw E.badRequest("Estado inválido");
    if (chofer !== undefined && !V.isStr(chofer, 2, 80)) throw E.badRequest("Chofer inválido");
    const orden = await tx(pool, async (conn) => {
      const p = await cargarPedido(conn, id, true);
      if (!p) throw E.notFound("Pedido no encontrado");
      if (!(TRANSICIONES[p.estado] || []).includes(estado)) throw E.conflict(`Transición no permitida: ${p.estado} → ${estado}`, "TRANSICION_INVALIDA");
      await conn.query("UPDATE pedidos SET estado = ? WHERE pedido_id = ?", [estado, id]);
      if (estado === "EN_PREPARACION") {
        await conn.query("INSERT INTO ordenes_despacho (orden_id, pedido_id, impresa_en, estado) VALUES (?,?, UTC_TIMESTAMP(), 'EN_PREPARACION')", [crypto.randomUUID(), id]);
      } else {
        await conn.query("UPDATE ordenes_despacho SET estado = ?, chofer = COALESCE(?, chofer) WHERE pedido_id = ?", [estado, chofer || null, id]);
      }
      if (estado === "ENTREGADO") await encolarEvento(conn, "PedidoEntregado", { pedidoId: id, fecha: p.pagado_en.slice(0, 10), comuna: p.envio_comuna, total: 0, items: [] });
      const [[o]] = await conn.query("SELECT * FROM ordenes_despacho WHERE pedido_id = ?", [id]);
      return o;
    });
    await avisarCocina(estado === "ENTREGADO" ? "SALE_DE_COLA" : "CAMBIO_ESTADO", id);
    res.json({ pedidoId: id, estado, ordenDespacho: { ordenId: orden.orden_id, impresaEn: iso(orden.impresa_en), chofer: orden.chofer } });
  }));

  // ---- Contratos internos (payments) ----
  app.get("/internal/orders/:id", allowCallers("payments"), h(async (req, res) => {
    const id = V.requireUUID(req.params.id);
    const p = await cargarPedido(pool, id);
    if (!p) throw E.notFound();
    res.json({ ...dto(p, false), clienteId: p.cliente_id });
  }));

  // Solo payments y solo hacia PAGADO (idempotente)
  app.patch("/internal/orders/:id/estado", allowCallers("payments"), h(async (req, res) => {
    const id = V.requireUUID(req.params.id);
    if (!req.body || req.body.estado !== "PAGADO") throw E.forbidden("payments solo puede marcar PAGADO");
    let recienPagado = false;
    const p = await tx(pool, async (conn) => {
      const ped = await cargarPedido(conn, id, true);
      if (!ped) throw E.notFound();
      if (ped.estado !== "PENDIENTE_PAGO") return ped; // ya procesado
      recienPagado = true;
      await conn.query("UPDATE pedidos SET estado = 'PAGADO', pagado_en = UTC_TIMESTAMP(3) WHERE pedido_id = ?", [id]);
      const actualizado = await cargarPedido(conn, id);
      await encolarEvento(conn, "PedidoPagado", eventoVenta(actualizado, "PedidoPagado"));
      return actualizado;
    });
    despacharOutbox().catch(() => {});
    if (recienPagado) await avisarCocina("NUEVO", id);
    res.json({ pedidoId: id, estado: p.estado });
  }));

  finish(app);
  listen(app, Number(process.env.PORT || 8082));
  // gRPC (proto/orders.proto): solo el API Gateway puede llamarlo, con su credencial de servicio gw-orders-token
  iniciarGrpc({ tokens: tokens.filter((t) => t.caller === "gateway"), jwks, colaActual, pedidoCocina, cocina,
    host: process.env.GRPC_HOST || process.env.HOST || "0.0.0.0", port: Number(process.env.GRPC_PORT || 50051) });
}
main().catch((e) => { console.error(e); process.exit(1); });
