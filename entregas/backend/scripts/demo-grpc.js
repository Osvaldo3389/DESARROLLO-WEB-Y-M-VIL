// PRUEBA DE PUNTA A PUNTA del módulo 2 con gRPC (corre en un contenedor dentro de la red interna).
//  1) Llamadas gRPC directas a orders:50051 sin credencial o con una falsa      -> UNAUTHENTICATED (las rechaza orders)
//  2) Un CLIENTE intenta abrir la cola de cocina por el gateway                   -> 403 (no tiene despacho.gestionar)
//  3) DESPACHO abre la cola en vivo (gateway -> gRPC StreamKitchenOrders -> SSE)
//  4) CLIENTE crea un pedido y lo paga en el simulador de Servipag                -> la cocina recibe NUEVO al instante
//  5) DESPACHO lo toma, lo entrega al chofer y lo marca entregado                  -> CAMBIO_ESTADO, CAMBIO_ESTADO, SALE_DE_COLA
// Uso: demo-grpc.bat  (docker compose -f docker-compose.demo.yml --profile pruebas run --rm prueba-grpc)
const crypto = require("crypto");
const { grpc, cargarContrato } = require("../shared/grpc");
const { createSecretProvider } = require("../shared/secrets");

const GW = process.env.GATEWAY_URL || "http://gateway:8000";
const ORDERS_GRPC = process.env.ORDERS_GRPC || "orders:50051";
const SERVIPAG = process.env.SERVIPAG_URL || "http://servipag-sandbox:8090";
const resultados = [];
const ok = (titulo, cumple, detalle) => {
  resultados.push(cumple);
  console.log(`${cumple ? "[OK]      " : "[FALLA]   "} ${titulo}${detalle ? `\n            ${detalle}` : ""}`);
};

class Navegador {
  constructor() { this.cookies = {}; }
  guardar(r) {
    for (const c of r.headers.getSetCookie ? r.headers.getSetCookie() : []) {
      const [par] = c.split(";");
      const i = par.indexOf("=");
      const k = par.slice(0, i).trim();
      const v = par.slice(i + 1).trim();
      if (/max-age=0/i.test(c) || v === "") delete this.cookies[k]; else this.cookies[k] = v;
    }
  }
  cabeceras(extra = {}) {
    const h = { Origin: "http://localhost:8080", ...extra };
    const ck = Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join("; ");
    if (ck) h.Cookie = ck;
    return h;
  }
  async req(method, ruta, { body, headers = {} } = {}) {
    if (method !== "GET" && !this.cookies.fk_csrf) this.guardar(await fetch(`${GW}/api/v1/csrf`, { headers: this.cabeceras() }));
    const h = this.cabeceras(headers);
    if (method !== "GET") h["X-CSRF-Token"] = this.cookies.fk_csrf;
    if (body !== undefined) h["Content-Type"] = "application/json";
    const r = await fetch(`${GW}${ruta}`, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
    this.guardar(r);
    let datos = null;
    try { datos = await r.json(); } catch { /* sin cuerpo */ }
    return { status: r.status, body: datos, cid: (r.headers.get("x-correlation-id") || "").slice(0, 8) };
  }
  login(usuario, password) { return this.req("POST", "/api/v1/auth/login", { body: { usuario, password } }); }

  // Abre el stream de la cocina (SSE) y va guardando los eventos que llegan
  async abrirCocina() {
    const ctrl = new AbortController();
    const r = await fetch(`${GW}/api/v1/orders/kitchen-stream`, { headers: this.cabeceras({ Accept: "text/event-stream" }), signal: ctrl.signal });
    const eventos = [];
    const esperas = [];
    if (r.status === 200) {
      (async () => {
        const dec = new TextDecoder();
        let buf = "";
        try {
          for await (const trozo of r.body) {
            buf += dec.decode(trozo, { stream: true });
            let fin;
            while ((fin = buf.indexOf("\n\n")) >= 0) {
              const bloque = buf.slice(0, fin);
              buf = buf.slice(fin + 2);
              const tipo = (/^event: (.+)$/m.exec(bloque) || [])[1];
              const data = (/^data: (.+)$/m.exec(bloque) || [])[1];
              if (tipo === "pedido" && data) {
                const ev = JSON.parse(data);
                eventos.push(ev);
                esperas.forEach((w) => w());
              }
            }
          }
        } catch { /* cerrado */ }
      })();
    }
    const esperar = (cond, ms = 10000) => new Promise((resolve) => {
      const revisar = () => { const ev = eventos.find(cond); if (ev) { resolve(ev); return true; } return false; };
      if (revisar()) return;
      const t = setTimeout(() => resolve(null), ms);
      esperas.push(() => { if (revisar()) clearTimeout(t); });
    });
    return { status: r.status, cid: (r.headers.get("x-correlation-id") || "").slice(0, 8), eventos, esperar, cerrar: () => ctrl.abort() };
  }
}

function grpcDirecto(metadata) {
  const { KitchenOrders } = cargarContrato();
  const cliente = new KitchenOrders(ORDERS_GRPC, grpc.credentials.createInsecure());
  return new Promise((resolve) => {
    const call = cliente.StreamKitchenOrders({ incluir_cola_actual: true }, metadata);
    call.on("data", () => { call.cancel(); resolve("RECIBIÓ DATOS"); });
    call.on("error", (e) => resolve(grpc.status[e.code] || String(e.code)));
    setTimeout(() => { call.cancel(); resolve("SIN RESPUESTA"); }, 5000);
  });
}

(async () => {
  const secrets = createSecretProvider();
  const claveDespacho = await secrets.obtener("seed-despacho-password");
  const claveCliente = await secrets.obtener("seed-cliente-base-password");
  console.log("\n=== Módulo 2: pedidos + pago + cola de cocina en vivo por gRPC ===\n");

  // 1) gRPC directo sin la credencial del gateway
  const md1 = new grpc.Metadata();
  md1.set("x-correlation-id", "grpc-sin-credencial");
  const r1 = await grpcDirecto(md1);
  ok("gRPC directo a orders SIN credencial de servicio es rechazado", r1 === "UNAUTHENTICATED", `respuesta: ${r1}`);
  const md2 = new grpc.Metadata();
  md2.set("authorization", "Bearer secreto-inventado");
  md2.set("x-correlation-id", "grpc-secreto-falso");
  const r2 = await grpcDirecto(md2);
  ok("gRPC directo a orders con un secreto FALSO es rechazado", r2 === "UNAUTHENTICATED", `respuesta: ${r2}`);

  // 2) un cliente no puede ver la cola de cocina
  const cliente = new Navegador();
  const lc = await cliente.login("cliente", claveCliente);
  const intento = await cliente.abrirCocina();
  intento.cerrar();
  ok("Un CLIENTE no puede abrir la cola de cocina", lc.status === 200 && intento.status === 403, `login ${lc.status}; cola ${intento.status} (cid=${intento.cid})`);

  // 3) despacho abre la cola en vivo
  const despacho = new Navegador();
  const ld = await despacho.login("despacho", claveDespacho);
  const cocina = await despacho.abrirCocina();
  ok("DESPACHO abre la cola en vivo (gateway -> gRPC StreamKitchenOrders -> SSE)", ld.status === 200 && cocina.status === 200,
    `login ${ld.status}; stream ${cocina.status} (cid=${cocina.cid})`);
  await new Promise((r) => setTimeout(r, 800));
  const enCola = cocina.eventos.filter((e) => e.tipo === "SNAPSHOT").length;
  console.log(`            cola al conectar (SNAPSHOT): ${enCola} pedido(s)`);

  // 4) el cliente compra y paga
  const me = await cliente.req("GET", "/api/v1/clients/me");
  const dir = me.body && me.body.direcciones && me.body.direcciones[0] && me.body.direcciones[0].direccionId;
  const carta = await cliente.req("GET", "/api/v1/products?size=50");
  const [p1, p2] = carta.body.items;
  const ped = await cliente.req("POST", "/api/v1/orders", { body: { items: [{ productoId: p1.id, cantidad: 2 }, { productoId: p2.id, cantidad: 1 }], direccionId: dir },
    headers: { "Idempotency-Key": crypto.randomUUID() } });
  const pedidoId = ped.body && ped.body.pedidoId;
  ok("CLIENTE crea su pedido", ped.status === 201, `pedido ${pedidoId ? pedidoId.slice(0, 8) : "-"} total $${ped.body && ped.body.total} (cid=${ped.cid})`);
  const pago = await cliente.req("POST", "/api/v1/payments", { body: { pedidoId, metodo: "SERVIPAG" }, headers: { "Idempotency-Key": crypto.randomUUID() } });
  const token = pago.body && /\/pagar\/([0-9a-f]+)/.exec(pago.body.redirectUrl || "");
  const aprob = token ? await fetch(`${SERVIPAG}/pagar/${token[1]}/aprobar`, { method: "POST", headers: { Accept: "application/json" } }).then((x) => x.json()) : {};
  ok("CLIENTE paga en el simulador de Servipag (aviso firmado al gateway)", pago.status === 201 && aprob.estado === "APROBADO" && aprob.avisoStatus === 200,
    `pago ${pago.status}; Servipag ${aprob.estado}, aviso ${aprob.avisoStatus}`);
  const nuevo = await cocina.esperar((e) => e.tipo === "NUEVO" && e.pedido.pedido_id === pedidoId);
  ok("La cocina recibe el pedido pagado AL INSTANTE por gRPC (NUEVO)", !!nuevo,
    nuevo ? `${nuevo.pedido.items.map((i) => `${i.cantidad} x ${i.nombre}`).join(", ")} · ${nuevo.pedido.calle} ${nuevo.pedido.numero}, ${nuevo.pedido.comuna}` : "no llegó en 10 s");

  // 5) despacho avanza el pedido
  for (const [estado, tipo, extra] of [["EN_PREPARACION", "CAMBIO_ESTADO"], ["EN_CAMINO", "CAMBIO_ESTADO", { chofer: "Chofer de prueba" }], ["ENTREGADO", "SALE_DE_COLA"]]) {
    const r = await despacho.req("PATCH", `/api/v1/orders/${pedidoId}/estado`, { body: { estado, ...(extra || {}) } });
    const ev = await cocina.esperar((e) => e.tipo === tipo && e.pedido.pedido_id === pedidoId && e.pedido.estado === estado);
    ok(`DESPACHO marca ${estado} y la cola en vivo recibe ${tipo}`, r.status === 200 && !!ev, `PATCH ${r.status} (cid=${r.cid})`);
  }
  cocina.cerrar();

  const bien = resultados.filter(Boolean).length;
  console.log(`\n${bien} de ${resultados.length} pasos correctos. Revisa los logs de fk-orders (gRPC) y fk-gateway.`);
  process.exit(bien === resultados.length ? 0 : 1);
})().catch((e) => { console.error("La prueba no pudo terminar:", e.message); process.exit(1); });
