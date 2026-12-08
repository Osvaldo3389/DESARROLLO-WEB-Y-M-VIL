// Servidor gRPC de orders: servicio KitchenOrders de proto/orders.proto (RF13, cola de despacho en vivo).
//  - StreamKitchenOrders: server streaming. Entrega la cola actual (SNAPSHOT) y después cada cambio de la cola.
//  - GetKitchenOrder: consulta puntual de un pedido.
// Seguridad en cada llamada (metadata): credencial de servicio del llamador (solo el API Gateway) comparada en tiempo
// constante con el secreto 'gw-orders-token', y el JWT del usuario re-verificado con la JWKS de Auth con el permiso
// despacho.gestionar. Sin eso: UNAUTHENTICATED o PERMISSION_DENIED. Todo queda en el log con el correlationId.
const { grpc, cargarContrato } = require("../../shared/grpc");
const { verifyUserToken, verificarCredencial } = require("../../shared/auth");
const log = require("../../shared/log");

function iniciarGrpc({ tokens, jwks, colaActual, pedidoCocina, cocina, host, port }) {
  const { KitchenOrders } = cargarContrato();
  const server = new grpc.Server();
  const pantallas = new Set();
  const error = (code, details) => Object.assign(new Error(details), { code, details });

  async function autorizar(call, metodo, cid) {
    const md = call.metadata;
    const m = /^Bearer (.+)$/.exec(String(md.get("authorization")[0] || ""));
    // misma verificación que HTTP: versión vigente del secreto o la anterior solo dentro del período de gracia
    const v = m ? await verificarCredencial(m[1], tokens) : { ok: false };
    if (!v.ok) {
      const motivo = !m ? "llamada SIN credencial de servicio" : v.cual === "revocada"
        ? `credencial ANTERIOR de '${v.ref}' (huella ${v.huella}), rotada y con la gracia vencida` : "la credencial no coincide con mis secretos";
      log.warn(`gRPC ${metodo} [RECHAZADO] ${motivo} -> UNAUTHENTICATED`, { correlationId: cid });
      throw error(grpc.status.UNAUTHENTICATED, "Credencial de servicio inválida");
    }
    const t = v.t;
    log.paso(`gRPC ${metodo}: [OK] credencial de servicio verificada, llamador=${t.caller} (secreto '${v.ref}'${v.cual === "anterior" ? ", versión anterior en gracia" : ""}, huella ${v.huella})`, { correlationId: cid });
    let user;
    try {
      user = await verifyUserToken(String(md.get("x-user-token")[0] || ""), jwks);
    } catch {
      log.warn(`gRPC ${metodo} [RECHAZADO] JWT del usuario ausente o inválido -> UNAUTHENTICATED`, { correlationId: cid });
      throw error(grpc.status.UNAUTHENTICATED, "Sesión inválida");
    }
    if (!user.permisos.includes("despacho.gestionar")) {
      log.warn(`gRPC ${metodo} [RECHAZADO] el rol ${user.rol} no tiene el permiso despacho.gestionar -> PERMISSION_DENIED`, { correlationId: cid });
      throw error(grpc.status.PERMISSION_DENIED, "No autorizado");
    }
    log.paso(`gRPC ${metodo}: [OK] usuario=${user.usuario || "-"} rol=${user.rol} con permiso despacho.gestionar`, { correlationId: cid });
    return user;
  }

  // Cada cambio de la cola (lo emite orders al pagar, tomar, despachar, entregar o anular) va a todas las pantallas
  cocina.on("evento", (ev) => {
    if (!pantallas.size) return;
    log.info(`gRPC StreamKitchenOrders -> ${ev.tipo}: pedido ${ev.pedido.pedido_id.slice(0, 8)} (${ev.pedido.estado}) enviado a ${pantallas.size} pantalla(s) de cocina`);
    for (const call of pantallas) call.write(ev);
  });

  server.addService(KitchenOrders.service, {
    StreamKitchenOrders(call) {
      const cid = String(call.metadata.get("x-correlation-id")[0] || "") || undefined;
      log.contexto.run({ correlationId: cid }, async () => {
        try {
          const user = await autorizar(call, "StreamKitchenOrders", cid);
          pantallas.add(call);
          log.info(`gRPC StreamKitchenOrders: pantalla de cocina conectada (usuario=${user.usuario || "-"}), conectadas=${pantallas.size}`, { correlationId: cid });
          const fin = () => {
            if (pantallas.delete(call)) log.info(`gRPC StreamKitchenOrders: pantalla de cocina desconectada, conectadas=${pantallas.size}`, { correlationId: cid });
          };
          call.on("cancelled", fin);
          call.on("close", fin);
          call.on("error", fin);
          if (call.request.incluir_cola_actual) {
            const cola = await colaActual();
            log.info(`gRPC StreamKitchenOrders: SNAPSHOT de ${cola.length} pedido(s) en cola leídos de fk_orders.pedidos`, { correlationId: cid });
            const ahora = new Date().toISOString();
            for (const pedido of cola) call.write({ tipo: "SNAPSHOT", pedido, ocurrido_en: ahora });
          }
        } catch (e) {
          call.emit("error", e.code ? e : error(grpc.status.INTERNAL, "Error interno"));
        }
      });
    },

    GetKitchenOrder(call, callback) {
      const cid = String(call.metadata.get("x-correlation-id")[0] || "") || undefined;
      log.contexto.run({ correlationId: cid }, async () => {
        try {
          await autorizar(call, "GetKitchenOrder", cid);
          const p = /^[0-9a-f-]{36}$/i.test(call.request.pedido_id) ? await pedidoCocina(call.request.pedido_id) : null;
          if (!p) return callback(error(grpc.status.NOT_FOUND, "Pedido no encontrado"));
          callback(null, p);
        } catch (e) {
          callback(e.code ? e : error(grpc.status.INTERNAL, "Error interno"));
        }
      });
    },
  });

  // Red interna "backend" (sin puerto publicado). En producción se agrega TLS con ServerCredentials.createSsl.
  server.bindAsync(`${host}:${port}`, grpc.ServerCredentials.createInsecure(), (err, puerto) => {
    if (err) return log.error("gRPC no pudo escuchar", { msg: err.message });
    log.info(`gRPC KitchenOrders escuchando (proto/orders.proto: StreamKitchenOrders, GetKitchenOrder)`, { host, port: puerto });
  });
  return server;
}

module.exports = { iniciarGrpc };
