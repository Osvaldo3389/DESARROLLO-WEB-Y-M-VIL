// Sonda gRPC para la prueba de acceso directo (PR12): llama a orders KitchenOrders/StreamKitchenOrders desde DENTRO de la
// red interna sin credencial de servicio y con una inventada. Debe responder UNAUTHENTICATED.
// Uso: docker exec fk-inventory node scripts/sonda-grpc.js orders:50051
const { grpc, cargarContrato } = require("../shared/grpc");

const destino = process.argv[2] || "orders:50051";
function intentar(credencial, cid) {
  const { KitchenOrders } = cargarContrato();
  const cliente = new KitchenOrders(destino, grpc.credentials.createInsecure());
  const md = new grpc.Metadata();
  md.set("x-correlation-id", cid);
  if (credencial) md.set("authorization", `Bearer ${credencial}`);
  return new Promise((resolve) => {
    const call = cliente.StreamKitchenOrders({ incluir_cola_actual: true }, md);
    call.on("data", () => { call.cancel(); resolve("RECIBIO_DATOS"); });
    call.on("error", (e) => resolve(grpc.status[e.code] || String(e.code)));
    setTimeout(() => { call.cancel(); resolve("SIN_RESPUESTA"); }, 5000);
  });
}
(async () => {
  const t = Date.now();
  const sin = await intentar(null, `grpc-sin-credencial-${t}`);
  const falsa = await intentar("credencial-inventada-por-un-intruso", `grpc-credencial-falsa-${t}`);
  console.log(JSON.stringify({ destino, sinCredencial: sin, credencialFalsa: falsa, cids: [`grpc-sin-credencial-${t}`, `grpc-credencial-falsa-${t}`] }));
  process.exit(0);
})();
