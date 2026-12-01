// Lista EXPLÍCITA de rutas (R01–R41). Lo que no está aquí no se publica.
// permiso: nombre del permiso que debe traer el JWT (sale de fk_auth.rol_permisos: cada rol tiene sus permisos en la BD).
// cambioClave: true → también la puede usar una cuenta con contraseña temporal pendiente (el resto responde 403).
// access: anon | jwt | optional (anónimo o JWT) | session (cookie de refresh) | webhook
// audit: true → también se registran las lecturas en la bitácora (datos personales y descargas); las escrituras y
//              los rechazos 401/403/429 se registran siempre. descarga: true → se reenvía Content-Disposition.
const R = (id, method, path, target, targetPath, access, opts = {}) => ({ id, method, path, target, targetPath, access, ...opts });
const IP = "ip";
const USER = "user";

module.exports = [
  R("R01", "GET", "/api/v1/products", "inventory", "/products", "optional", { rate: [120, 60, IP], cacheSec: 60 }),
  R("R02", "GET", "/api/v1/products/:id", "inventory", "/products/:id", "optional", { rate: [120, 60, IP], cacheSec: 60 }),
  R("R03", "POST", "/api/v1/clients", "clients", "/clients", "optional", { rate: [10, 60, IP], maxKb: 16, csrf: true }),
  R("R04", "POST", "/api/v1/clients/email-verification", "clients", "/email-verification", "anon", { rate: [10, 60, IP], csrf: true }),
  R("R05", "POST", "/api/v1/auth/login", "auth", "/login", "anon", { rate: [20, 60, IP], csrf: true, cookies: ["fk_rt"], setCookie: true }),
  R("R06", "POST", "/api/v1/orders", "orders", "/orders", "jwt", { permiso: "pedidos.crear", rate: [30, 60, USER], csrf: true, idempotency: true, timeoutMs: 4000 }),
  R("R07", "PUT", "/api/v1/orders/:id/items/:itemId", "orders", "/orders/:id/items/:itemId", "jwt", { permiso: "pedidos.crear", csrf: true }),
  R("R08", "PATCH", "/api/v1/orders/:id/items/:itemId/anulacion", "orders", "/orders/:id/items/:itemId/anulacion", "jwt", { permiso: "pedidos.anular", csrf: true }),
  R("R09", "GET", "/api/v1/orders/:id", "orders", "/orders/:id", "jwt", { permiso: "pedidos.ver" }),
  R("R10", "POST", "/api/v1/payments", "payments", "/payments", "jwt", { permiso: "pagos.pagar", csrf: true, idempotency: true, timeoutMs: 10000 }),
  R("R11", "POST", "/api/v1/payments/webhooks/servipag", "payments", "/webhooks/servipag", "webhook", { maxKb: 8, raw: true }),
  R("R12", "POST", "/api/v1/payments/:id/confirmacion", "payments", "/payments/:id/confirmacion", "jwt", { permiso: "pagos.confirmar_deposito", csrf: true }),
  R("R13", "GET", "/api/v1/payments/:id/boleta", "payments", "/payments/:id/boleta", "jwt", { permiso: "boletas.ver" }),
  R("R14", "POST", "/api/v1/contact", "clients", "/contact", "anon", { rate: [5, 60, IP], csrf: true }),
  R("R15", "POST", "/api/v1/products", "inventory", "/products", "jwt", { permiso: "productos.administrar", csrf: true }),
  R("R16", "PUT", "/api/v1/products/:id", "inventory", "/products/:id", "jwt", { permiso: "productos.administrar", csrf: true }),
  R("R17", "GET", "/api/v1/orders/dispatch-queue", "orders", "/orders/dispatch-queue", "jwt", { permiso: "despacho.gestionar" }),
  R("R18", "PATCH", "/api/v1/orders/:id/estado", "orders", "/orders/:id/estado", "jwt", { permiso: "despacho.gestionar", csrf: true }),
  R("R19", "GET", "/api/v1/reports/sales", "analytics", "/reports/sales", "jwt", { permiso: "reportes.ver" }),
  R("R20", "POST", "/api/v1/auth/refresh", "auth", "/refresh", "session", { rate: [30, 60, IP], csrf: true, cookies: ["fk_rt"], setCookie: true }),
  R("R20", "POST", "/api/v1/auth/logout", "auth", "/logout", "session", { csrf: true, cookies: ["fk_rt"], setCookie: true }),
  R("R21", "POST", "/api/v1/graphql", "graphql", "/graphql", "jwt", { permiso: "consultas.agregadas", csrf: true, timeoutMs: 3500 }),
  R("R22", "GET", "/api/v1/clients/me", "clients", "/clients/me", "jwt", { permiso: "perfil.ver" }),
  R("R23", "GET", "/api/v1/payments/pendientes", "payments", "/payments/pendientes", "jwt", { permiso: "pagos.confirmar_deposito" }),
  // CU3 — mantenedor de clientes (ADMIN)
  R("R24", "GET", "/api/v1/clients", "clients", "/clients", "jwt", { permiso: "clientes.ver", rate: [60, 60, USER], audit: true }),
  R("R25", "GET", "/api/v1/clients/:id", "clients", "/clients/:id", "jwt", { permiso: "clientes.ver", audit: true }),
  R("R26", "PUT", "/api/v1/clients/:id", "clients", "/clients/:id", "jwt", { permiso: "clientes.administrar", csrf: true }),
  R("R27", "PATCH", "/api/v1/clients/:id/estado", "clients", "/clients/:id/estado", "jwt", { permiso: "clientes.administrar", csrf: true }),
  R("R28", "DELETE", "/api/v1/clients/:id", "clients", "/clients/:id", "jwt", { permiso: "clientes.administrar", csrf: true }),
  // CU2 — mantenedor de usuarios del personal (ADMIN)
  R("R29", "GET", "/api/v1/users", "auth", "/users", "jwt", { permiso: "usuarios.administrar" }),
  R("R30", "POST", "/api/v1/users", "auth", "/users", "jwt", { permiso: "usuarios.administrar", csrf: true }),
  R("R31", "PATCH", "/api/v1/users/:id", "auth", "/users/:id", "jwt", { permiso: "usuarios.administrar", csrf: true }),
  // Bitácora de auditoría (MongoDB) y descargas PDF/Excel
  R("R32", "GET", "/api/v1/audit", "audit", "/audit", "jwt", { permiso: "bitacora.ver", rate: [60, 60, USER] }),
  R("R33", "GET", "/api/v1/reports/sales/export", "analytics", "/reports/sales/export", "jwt",
    { permiso: "reportes.descargar", rate: [20, 60, USER], audit: true, descarga: true, timeoutMs: 8000 }),
  R("R34", "GET", "/api/v1/payments/:id/boleta/pdf", "payments", "/payments/:id/boleta/pdf", "jwt",
    { permiso: "boletas.ver", rate: [20, 60, USER], audit: true, descarga: true, timeoutMs: 6000 }),
  // Cuenta propia y roles (contraseña temporal, cambio de contraseña, permisos guardados en la BD)
  R("R35", "POST", "/api/v1/auth/password", "auth", "/password", "jwt", { cambioClave: true, rate: [10, 60, USER], csrf: true, setCookie: true }),
  R("R36", "GET", "/api/v1/auth/me", "auth", "/me", "jwt", { cambioClave: true }),
  R("R37", "POST", "/api/v1/users/:id/reset-password", "auth", "/users/:id/reset-password", "jwt", { permiso: "usuarios.administrar", rate: [20, 60, USER], csrf: true }),
  R("R38", "GET", "/api/v1/roles", "auth", "/roles", "jwt", { permiso: "roles.administrar" }),
  // Pedidos en curso y privilegios editables (el ADMIN o el jefe dan o quitan permisos a los roles)
  R("R39", "GET", "/api/v1/orders", "orders", "/orders", "jwt", { permiso: "pedidos.listar", rate: [60, 60, USER] }),
  R("R40", "PUT", "/api/v1/roles/:rol/permisos", "auth", "/roles/:rol/permisos", "jwt", { permiso: "roles.administrar", rate: [20, 60, USER], csrf: true }),
  R("R41", "GET", "/api/v1/comunas", "orders", "/comunas", "optional", { rate: [60, 60, IP], cacheSec: 300 }),
  // Cola de cocina EN VIVO: el gateway es cliente gRPC de orders (proto/orders.proto, StreamKitchenOrders) y reenvía
  // cada evento al navegador como Server-Sent Events. sse: true → no se usa HTTP hacia orders, sino el stream gRPC.
  R("R42", "GET", "/api/v1/orders/kitchen-stream", "orders", "grpc:KitchenOrders/StreamKitchenOrders", "jwt", { permiso: "despacho.gestionar", rate: [30, 60, USER], sse: true }),
];
