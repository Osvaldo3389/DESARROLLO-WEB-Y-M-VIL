// Carga del contrato gRPC (proto/orders.proto) compartida por el servidor (orders) y el cliente (API Gateway).
const path = require("path");
const grpc = require("@grpc/grpc-js");
const protoLoader = require("@grpc/proto-loader");

const PROTO = path.join(__dirname, "..", "proto", "orders.proto");
let paquete = null;

function cargarContrato() {
  if (!paquete) {
    const def = protoLoader.loadSync(PROTO, { keepCase: true, longs: String, enums: String, defaults: true, oneofs: true });
    paquete = grpc.loadPackageDefinition(def).fukusuke.orders.v1;
  }
  return paquete;
}

module.exports = { grpc, cargarContrato, PROTO };
