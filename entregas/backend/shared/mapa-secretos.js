// Mapa ÚNICO de secretos por servicio (mínimo privilegio). Lo usan:
//  - scripts/vault-servidor.js: una política de Vault por servicio que SOLO permite leer estas referencias
//  - scripts/verificar-minimo-privilegio.js: compara lo que cada contenedor recibe con esta lista
//  - scripts/rotar-secreto.js: sabe quién llama y quién verifica cada credencial interna
// Los mismos nombres de servicio son los de docker-compose.e3.yml (contenedores fk-<servicio>).
const SERVICIOS = {
  auth: ["auth-jwt-private-key", "gw-auth-token", "clients-auth-token", "mail-api-key-auth", "resend-api-key", "db-auth"],
  inventory: ["gw-inventory-token", "orders-inventory-token", "gql-inventory-read", "db-inventory"],
  orders: ["gw-orders-token", "payments-orders-token", "gql-orders-read", "orders-inventory-token", "orders-clients-token", "analytics-ingest-token", "db-orders"],
  clients: ["gw-clients-token", "orders-clients-token", "payments-clients-token", "clients-auth-token", "mail-api-key-clients", "resend-api-key", "rut-encryption-key", "db-clients"],
  payments: ["gw-payments-token", "gql-payments-read", "payments-orders-token", "payments-clients-token", "servipag-api-key", "servipag-webhook-secret", "mail-api-key-payments", "resend-api-key", "db-payments"],
  analytics: ["gw-analytics-token", "analytics-ingest-token", "mongo-analytics"],
  audit: ["gw-audit-token", "mongo-audit"],
  graphql: ["gw-graphql-token", "gql-orders-read", "gql-inventory-read", "gql-payments-read"],
  gateway: ["gw-auth-token", "gw-inventory-token", "gw-orders-token", "gw-clients-token", "gw-payments-token", "gw-analytics-token",
    "gw-graphql-token", "gw-audit-token", "audit-ip-key", "servipag-webhook-secret"],
};

// Credenciales INTERNAS (servicio a servicio) que se pueden rotar sin cortar el servicio:
// el verificador acepta vigente + anterior durante la gracia; el llamador usa la vigente.
const ROTABLES = {
  "gw-auth-token": { llamador: "gateway", verificador: "auth" },
  "gw-inventory-token": { llamador: "gateway", verificador: "inventory" },
  "gw-orders-token": { llamador: "gateway", verificador: "orders" }, // HTTP y gRPC KitchenOrders
  "gw-clients-token": { llamador: "gateway", verificador: "clients" },
  "gw-payments-token": { llamador: "gateway", verificador: "payments" },
  "gw-analytics-token": { llamador: "gateway", verificador: "analytics" },
  "gw-graphql-token": { llamador: "gateway", verificador: "graphql" },
  "gw-audit-token": { llamador: "gateway", verificador: "audit" },
  "orders-inventory-token": { llamador: "orders", verificador: "inventory" },
  "orders-clients-token": { llamador: "orders", verificador: "clients" },
  "payments-orders-token": { llamador: "payments", verificador: "orders" },
  "payments-clients-token": { llamador: "payments", verificador: "clients" },
  "clients-auth-token": { llamador: "clients", verificador: "auth" },
  "gql-orders-read": { llamador: "graphql", verificador: "orders" },
  "gql-inventory-read": { llamador: "graphql", verificador: "inventory" },
  "gql-payments-read": { llamador: "graphql", verificador: "payments" },
  "analytics-ingest-token": { llamador: "orders", verificador: "analytics" },
};

// Secretos que NO se cargan en Vault: arranque de la infraestructura (root de MySQL/MongoDB, que usa solo db-init),
// contraseñas iniciales de las cuentas del local (las usa solo el seed) y la llave del propio Vault.
const SOLO_ARRANQUE = (ref) => /^seed-|^vault-|^db-root$|^mongo-root$|^tls-/.test(ref);

module.exports = { SERVICIOS, ROTABLES, SOLO_ARRANQUE };
