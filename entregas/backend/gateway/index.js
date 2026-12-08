// API Gateway — único punto de entrada (HTTPS). Lista explícita de rutas, autenticación, roles,
// CSRF, rate limit, límites de cuerpo, timeouts, caché de carta y eliminación de cabeceras internas.
process.env.SERVICE_NAME = process.env.SERVICE_NAME || "gateway";
const crypto = require("crypto");
const https = require("https");
const http = require("http");
const { createSecretProvider } = require("../shared/secrets");
const { createJwks, verifyUserToken, safeEqual } = require("../shared/auth");
const log = require("../shared/log");
const { grpc, cargarContrato } = require("../shared/grpc");
const ROUTES = require("./routes");

const DESTINOS = {
  auth: process.env.AUTH_URL || "http://auth:8086",
  inventory: process.env.INVENTORY_URL || "http://inventory:8081",
  orders: process.env.ORDERS_URL || "http://orders:8082",
  clients: process.env.CLIENTS_URL || "http://clients:8083",
  payments: process.env.PAYMENTS_URL || "http://payments:8084",
  analytics: process.env.ANALYTICS_URL || "http://analytics:8085",
  graphql: process.env.GRAPHQL_URL || "http://graphql:4000",
  audit: process.env.AUDIT_URL || "http://audit:8087",
};
const FRONTEND = process.env.FRONTEND_URL || "http://frontend:80";
// Demo modular: solo se publican las rutas de los módulos desplegados (MODULOS=auth,inventory → login + carta).
// Las rutas de un módulo no desplegado responden 503 MODULO_NO_DESPLEGADO sin intentar conectarse.
const MODULOS = (process.env.MODULOS || Object.keys(DESTINOS).join(",")).split(",").map((x) => x.trim()).filter(Boolean);
const desplegado = (t) => MODULOS.includes(t);
// Frontend en su propio contenedor/origen (p. ej. http://localhost:8080): orígenes autorizados para llamar a la API con cookies
const CORS_ORIGINS = (process.env.CORS_ORIGINS || "").split(",").map((x) => x.trim()).filter(Boolean);
// En HTTP local (demo) las cookies van sin "Secure"; con HTTPS (por defecto) siempre Secure
const COOKIE_SECURE = process.env.COOKIE_SECURE !== "off";
// Cada ruta con sesión se valida en el Auth Service (POST /introspect): firma, vigencia, cuenta activa y permisos en la BD
const INTROSPECCION = process.env.INTROSPECCION !== "off";
// SERVIR_FRONTEND=off: el gateway solo atiende /api (el frontend vive en su propio contenedor)
const SERVIR_FRONTEND = process.env.SERVIR_FRONTEND !== "off";
// Dirección gRPC del servicio orders (proto/orders.proto). Solo se usa en la ruta R42 (cola de cocina en vivo).
const ORDERS_GRPC = process.env.ORDERS_GRPC || "orders:50051";
// Modo local: el gateway sirve directamente la carpeta del frontend (sus .php son HTML estático), sin Apache ni PHP
const FRONTEND_DIR = process.env.FRONTEND_DIR ? require("path").resolve(process.env.FRONTEND_DIR) : null;
const TIPOS = { ".php": "text/html; charset=utf-8", ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".map": "application/json", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf" };
const WEBHOOK_CIDRS = (process.env.WEBHOOK_ALLOWED_CIDRS || "127.0.0.1/32,::1/128,172.16.0.0/12,10.0.0.0/8,192.168.0.0/16").split(",");
const HEADERS_SEGURIDAD = {
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; form-action 'self'",
};

// ---------- utilidades ----------
const compilar = (r) => {
  const keys = [];
  const re = new RegExp("^" + r.path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return "([^/]+)"; }) + "/?$");
  return { ...r, re, keys, params: keys.length };
};
const RUTAS = ROUTES.map(compilar).sort((a, b) => a.params - b.params);

function buscarRuta(method, pathname) {
  const candidatas = RUTAS.filter((r) => r.re.test(pathname));
  if (!candidatas.length) return { ruta: null, permitidos: [] };
  const ruta = candidatas.find((r) => r.method === method);
  return { ruta, permitidos: [...new Set(candidatas.map((r) => r.method))] };
}
function leerCookies(req) {
  const out = {};
  (req.headers.cookie || "").split(";").forEach((p) => {
    const i = p.indexOf("=");
    if (i > 0) out[p.slice(0, i).trim()] = p.slice(i + 1).trim();
  });
  return out;
}
function ipEnCidr(ip, cidr) {
  ip = ip.replace(/^::ffff:/, "");
  const [base, bits] = cidr.split("/");
  if (ip.includes(":") || base.includes(":")) return ip === base;
  const toInt = (x) => x.split(".").reduce((a, o) => (a << 8) + Number(o), 0) >>> 0;
  const mask = bits === "0" ? 0 : (~0 << (32 - Number(bits))) >>> 0;
  return (toInt(ip) & mask) === (toInt(base) & mask);
}
function enviar(res, status, body, headers = {}) {
  if (status >= 400 && body && body.error) res.fkMotivo = String(body.error.code).slice(0, 40);
  const data = typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...headers });
  res.end(data);
}
const errorJson = (code, message) => ({ error: { code, message } });

// rate limit de ventana fija en memoria
const ventanas = new Map();
function permitir(clave, limite, ventanaSeg) {
  const ahora = Date.now();
  const v = ventanas.get(clave);
  if (!v || ahora > v.reinicio) { ventanas.set(clave, { n: 1, reinicio: ahora + ventanaSeg * 1000 }); return true; }
  v.n += 1;
  return v.n <= limite;
}
setInterval(() => { const a = Date.now(); for (const [k, v] of ventanas) if (a > v.reinicio) ventanas.delete(k); }, 60000).unref();

const cache = new Map();

// Circuito por destino (INC01): si un microservicio no respondió (sin conexión o tiempo agotado), durante CIRCUITO_MS
// las solicitudes a ese destino se responden 503 de inmediato en vez de esperar otra vez el tiempo de espera completo.
// Mientras el circuito está abierto el gateway consulta /health del destino cada segundo y lo cierra apenas responde,
// así la recuperación no espera a que venza el circuito ni depende del tráfico de los usuarios.
const CIRCUITO_MS = Number(process.env.CIRCUITO_MS || 5000);
const caidos = new Map(); // destino -> { hasta, sonda }
function abrirCircuito(destino, url) {
  const c = caidos.get(destino);
  if (c) { c.hasta = Date.now() + CIRCUITO_MS; return; }
  const nuevo = { hasta: Date.now() + CIRCUITO_MS };
  nuevo.sonda = setInterval(() => log.contexto.run({}, async () => { // sin el correlationId de la solicitud que lo abrió
    try {
      const r = await fetch(`${url}/health`, { signal: AbortSignal.timeout(800) });
      if (r.ok) cerrarCircuito(destino, "su /health respondió");
    } catch { /* sigue caído */ }
  }), 1000);
  nuevo.sonda.unref();
  caidos.set(destino, nuevo);
}
function cerrarCircuito(destino, motivo) {
  const c = caidos.get(destino);
  if (!c) return;
  clearInterval(c.sonda);
  caidos.delete(destino);
  log.info(`[CIRCUITO CERRADO] ${destino} volvió a responder (${motivo})`);
}

// ---------- bitácora de auditoría (servicio audit, MongoDB) ----------
// Se registra toda operación que cambia datos, todo acceso a datos personales o descargas (ruta.audit) y todo rechazo
// de seguridad (401/403/429). El registro va a un búfer en memoria y se envía en lotes cada segundo: nunca demora
// ni hace fallar la respuesta al usuario. Si audit no está disponible se reintenta (máximo 2.000 eventos en espera).
const bitacora = [];
const MAX_BITACORA = 2000;
function debeAuditar(ruta, metodo, status) {
  return metodo !== "GET" || ruta.audit || [401, 403, 429].includes(status);
}
function registrarAuditoria(ev) {
  bitacora.push(ev);
  if (bitacora.length > MAX_BITACORA) bitacora.splice(0, bitacora.length - MAX_BITACORA);
}

async function main() {
  const secrets = createSecretProvider();
  const jwks = createJwks(DESTINOS.auth);
  // credencial de servicio propia para cada destino (gw-<destino>-token): se lee del Secret Manager en cada uso
  // (caché con vencimiento + SIGHUP), así una rotación no exige reiniciar el gateway; nunca se registra el valor
  const tok = (destino, forzar = false) => secrets.obtener(`gw-${destino}-token`, { forzar });
  log.info(`API Gateway: módulos desplegados = ${MODULOS.join(", ")}`);
  for (const s of Object.keys(DESTINOS).filter(desplegado)) await tok(s); // falla al arrancar si falta alguna
  const webhookSecret = desplegado("payments") ? await secrets.obtener("servipag-webhook-secret") : null;
  const claveIp = desplegado("audit") ? await secrets.obtener("audit-ip-key") : null;
  const hashIp = (ip) => (claveIp ? crypto.createHmac("sha256", claveIp).update(ip).digest("hex").slice(0, 16) : null);
  const publicadas = ROUTES.filter((r) => desplegado(r.target));
  log.info(`API Gateway: ${publicadas.length} de ${ROUTES.length} rutas activas (${[...new Set(publicadas.map((r) => r.target))].join(", ")}); ` +
    `validación de sesión ${INTROSPECCION ? "en el Auth Service (introspección)" : "local con la JWKS"}`);
  if (CORS_ORIGINS.length) log.info(`API Gateway: frontend autorizado (CORS) = ${CORS_ORIGINS.join(", ")}`);
  let enviando = false;
  if (desplegado("audit")) setInterval(async () => {
    if (enviando || !bitacora.length) return;
    enviando = true;
    const lote = bitacora.splice(0, 200);
    try {
      const r = await fetch(`${DESTINOS.audit}/internal/events`, { method: "POST", signal: AbortSignal.timeout(3000),
        headers: { Authorization: `Bearer ${await tok("audit")}`, "Content-Type": "application/json" }, body: JSON.stringify({ eventos: lote }) });
      if (r.status >= 500) throw new Error(`audit respondió ${r.status}`);
    } catch (e) {
      bitacora.unshift(...lote.slice(0, MAX_BITACORA - bitacora.length)); // se reintenta en el próximo ciclo
      log.warn("bitácora sin enviar", { pendientes: bitacora.length, msg: e.message });
    } finally { enviando = false; }
  }, Number(process.env.AUDIT_FLUSH_MS || 1000)).unref();

  // Pide al Auth Service que valide la sesión (firma RS256, vigencia, cuenta activa) y el permiso de la ruta (BD fk_auth).
  async function validarEnAuth(token, ruta, correlationId) {
    const t0 = Date.now();
    log.paso(`-> Auth Service: validar sesión y permiso (POST ${DESTINOS.auth}/introspect)`, { ruta: ruta.id, permiso: ruta.permiso || "-", correlationId });
    let r;
    try {
      r = await fetch(`${DESTINOS.auth}/introspect`, { method: "POST", signal: AbortSignal.timeout(2500),
        headers: { Authorization: `Bearer ${await tok("auth")}`, "Content-Type": "application/json", "X-Correlation-Id": correlationId },
        body: JSON.stringify({ token, permiso: ruta.permiso || null, roles: ruta.roles || null, ruta: ruta.id }) });
    } catch (e) {
      log.warn("Auth Service no responde: no se puede validar la sesión", { correlationId });
      throw Object.assign(new Error("No se pudo validar la sesión"), { status: 503, code: "SERVICE_UNAVAILABLE" });
    }
    const j = await r.json().catch(() => null);
    if (!r.ok || !j) throw Object.assign(new Error("No se pudo validar la sesión"), { status: 503, code: "SERVICE_UNAVAILABLE" });
    if (j.active) log.paso(`<- Auth Service: sesión VÁLIDA usuario=${j.usuario || "-"} rol=${j.rol}` +
      (ruta.permiso ? `, permiso ${ruta.permiso} ${j.autorizado ? "CONCEDIDO" : "DENEGADO"}` : ""), { ms: Date.now() - t0, correlationId });
    else log.paso(`<- Auth Service: sesión NO válida (${j.motivo || "token inválido"})`, { ms: Date.now() - t0, correlationId });
    return j;
  }

  // Cliente gRPC del servicio orders (se crea al primer uso)
  let clienteCocina = null;
  const cocina = () => {
    if (!clienteCocina) { const { KitchenOrders } = cargarContrato(); clienteCocina = new KitchenOrders(ORDERS_GRPC, grpc.credentials.createInsecure()); }
    return clienteCocina;
  };
  // R42: abre StreamKitchenOrders en orders y reenvía cada evento al navegador como Server-Sent Events (text/event-stream)
  async function cocinaEnVivo(req, res, user, ruta, correlationId) {
    const md = new grpc.Metadata();
    md.set("authorization", `Bearer ${await tok("orders")}`);
    md.set("x-user-token", user.token);
    md.set("x-correlation-id", correlationId);
    log.paso(`-> gRPC KitchenOrders/StreamKitchenOrders a orders (${ORDERS_GRPC}) con la credencial de servicio 'gw-orders-token' + JWT del usuario; ` +
      "cada evento se reenvía al navegador (SSE)", { ruta: ruta.id, correlationId });
    const call = cocina().StreamKitchenOrders({ incluir_cola_actual: true }, md);
    res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no", "X-Destino": "orders (gRPC)" });
    res.write("retry: 3000\n\n");
    let eventos = 0;
    call.on("data", (ev) => {
      eventos += 1;
      if (ev.tipo !== "SNAPSHOT") log.paso(`<- gRPC ${ev.tipo} pedido ${ev.pedido.pedido_id.slice(0, 8)} (${ev.pedido.estado}) -> reenviado al navegador`, { correlationId });
      res.write(`event: pedido\ndata: ${JSON.stringify(ev)}\n\n`);
    });
    call.on("error", (e) => {
      if (e.code !== grpc.status.CANCELLED) {
        log.warn(`<- gRPC StreamKitchenOrders terminó: ${grpc.status[e.code] || e.code} (${e.details})`, { correlationId });
        res.write(`event: fallo\ndata: ${JSON.stringify({ codigo: grpc.status[e.code] || String(e.code), mensaje: e.details })}\n\n`);
      }
      res.end();
    });
    call.on("end", () => res.end());
    const ping = setInterval(() => res.write(": ping\n\n"), 20000);
    const tope = setTimeout(() => { call.cancel(); res.end(); }, 10 * 60 * 1000); // el navegador se reconecta (y renueva la sesión)
    res.on("close", () => {
      clearInterval(ping);
      clearTimeout(tope);
      call.cancel();
      log.paso(`gRPC StreamKitchenOrders cerrado: ${eventos} evento(s) reenviados al navegador`, { correlationId });
    });
  }

  async function manejarApi(req, res, url, correlationId, cookiesReq) {
    const { ruta, permitidos } = buscarRuta(req.method, url.pathname);
    if (!ruta) {
      if (permitidos.length) return enviar(res, 405, errorJson("METHOD_NOT_ALLOWED", "Método no permitido"), { Allow: permitidos.join(", ") });
      return enviar(res, 404, errorJson("NOT_FOUND", "Ruta no encontrada"));
    }
    req.routeId = ruta.id;
    if (!desplegado(ruta.target)) {
      log.warn(`${ruta.id} ${req.method} ${ruta.path}: el módulo '${ruta.target}' no está desplegado en esta demo -> 503`, { correlationId });
      return enviar(res, 503, errorJson("MODULO_NO_DESPLEGADO", `El módulo ${ruta.target} no está desplegado en esta demo`));
    }
    const params = {};
    const m = ruta.re.exec(url.pathname);
    ruta.keys.forEach((k, i) => { params[k] = m[i + 1]; });
    const ip = req.socket.remoteAddress || "";
    const t0 = Date.now();
    res.on("finish", () => {
      if (!claveIp || !debeAuditar(ruta, req.method, res.statusCode)) return;
      const recurso = params.id || params.pedidoId || params.folio || params.rol || null;
      registrarAuditoria({
        ts: new Date().toISOString(), correlationId, ruta: ruta.id, metodo: req.method, path: ruta.path,
        recursoId: recurso && /^[\w-]{1,64}$/.test(recurso) ? recurso : null, status: res.statusCode, motivo: res.fkMotivo || null,
        duracionMs: Date.now() - t0, actor: { id: req.fkUser ? req.fkUser.sub : null, rol: req.fkUser ? req.fkUser.rol : "ANONIMO" },
        ipHash: hashIp(ip.replace(/^::ffff:/, "")),
      });
    });

    // ---- autenticación según política ----
    let user = null;
    if (ruta.access === "webhook") {
      if (!WEBHOOK_CIDRS.some((c) => ipEnCidr(ip, c))) return enviar(res, 403, errorJson("FORBIDDEN", "Origen no permitido"));
    } else if (ruta.access === "jwt" || ruta.access === "optional") {
      const at = cookiesReq.fk_at;
      if (at) {
        try {
          if (INTROSPECCION) {
            const v = await validarEnAuth(at, ruta, correlationId);
            if (!v.active) throw Object.assign(new Error(v.mensaje || "Sesión inválida"), { status: 401, code: v.codigo || "UNAUTHORIZED" });
            user = { sub: v.sub, rol: v.rol, nombre: v.nombre, usuario: v.usuario || null, permisos: Array.isArray(v.permisos) ? v.permisos : [], cc: !!v.cc, token: at };
          } else {
            user = await verifyUserToken(at, jwks);
          }
        } catch (e) {
          if (ruta.access === "jwt") {
            log.warn(`[RECHAZADO] ${ruta.id} ${req.method} ${url.pathname}: ${e.message} -> ${e.status || 401} (no se enruta)`, { correlationId });
            return enviar(res, e.status || 401, errorJson(e.code || "UNAUTHORIZED", e.message));
          }
        }
      }
      if (ruta.access === "jwt") {
        const rechazar = (status, code, msg, motivo) => {
          log.warn(`[RECHAZADO] ${ruta.id} ${req.method} ${url.pathname}: ${motivo} -> ${status} (no se enruta)`, { correlationId });
          return enviar(res, status, errorJson(code, msg));
        };
        if (!user) return rechazar(401, "UNAUTHORIZED", "Debes iniciar sesión", "la ruta requiere sesión y la solicitud no trae cookie de sesión");
        req.fkUser = user;
        // contraseña temporal: hasta cambiarla solo puede ver su cuenta, cambiar la clave y cerrar sesión
        if (user.cc && !ruta.cambioClave) return rechazar(403, "PASSWORD_CHANGE_REQUIRED", "Debes cambiar tu contraseña temporal antes de continuar", "contraseña temporal pendiente");
        // permisos del rol, leídos de la BD (fk_auth.rol_permisos) por el Auth Service
        if (ruta.permiso && !(user.permisos || []).includes(ruta.permiso)) return rechazar(403, "FORBIDDEN", "No autorizado", `el rol ${user.rol} no tiene el permiso ${ruta.permiso}`);
        if (ruta.roles && !ruta.roles.includes(user.rol)) return rechazar(403, "FORBIDDEN", "No autorizado", `rol ${user.rol} no permitido`);
        log.paso(`[OK] ${ruta.id} autorizada: usuario=${user.usuario || "-"} rol=${user.rol}${ruta.permiso ? ` permiso=${ruta.permiso}` : ""}`, { correlationId });
      } else if (user && user.cc) {
        user = null; // ruta pública: con clave temporal pendiente se atiende como anónimo
      }
      if (ruta.access === "optional" && !user) log.paso(`${ruta.id} es pública: se atiende como visitante (sin sesión)`, { correlationId });
    } else if (ruta.access === "anon" || ruta.access === "session") {
      log.paso(`${ruta.id} no requiere sesión previa (${ruta.access === "anon" ? "pública" : "usa la cookie de renovación"}): se reenvía al servicio dueño`, { correlationId });
    }
    req.rol = user ? user.rol : "ANONIMO";
    req.fkUser = user;

    // ---- rate limit ----
    if (ruta.rate) {
      const [lim, win, tipo] = ruta.rate;
      const clave = `${ruta.id}:${tipo === "user" && user ? user.sub : ip}`;
      if (!permitir(clave, lim, win)) return enviar(res, 429, errorJson("TOO_MANY_REQUESTS", "Demasiadas solicitudes, intenta en un momento"), { "Retry-After": String(win) });
    }

    // ---- CSRF (doble envío: cabecera = cookie) ----
    if (ruta.csrf) {
      const h = req.headers["x-csrf-token"];
      if (!h || !cookiesReq.fk_csrf || !safeEqual(String(h), cookiesReq.fk_csrf)) return enviar(res, 403, errorJson("CSRF", "Token anti-CSRF inválido"));
    }
    if (ruta.idempotency && !req.headers["idempotency-key"]) return enviar(res, 400, errorJson("BAD_REQUEST", "Falta Idempotency-Key"));
    if (ruta.sse) return cocinaEnVivo(req, res, user, ruta, correlationId);

    // ---- caché de carta (solo anónimo) ----
    const cacheKey = ruta.cacheSec && !user ? `${ruta.id}:${url.pathname}${url.search}` : null;
    if (cacheKey) {
      const c = cache.get(cacheKey);
      if (c && c.exp > Date.now()) {
        log.paso(`${ruta.id} respondida desde la caché del gateway (carta pública, ${ruta.cacheSec} s): no se consulta a ${ruta.target}`, { correlationId });
        return enviar(res, c.status, c.body, { "X-Cache": "HIT", "X-Destino": `${ruta.target} (caché)` });
      }
    }

    // ---- cuerpo ----
    const maxBytes = (ruta.maxKb || 8) * 1024;
    let body = null;
    if (["POST", "PUT", "PATCH"].includes(req.method)) {
      const ct = req.headers["content-type"] || "";
      if (!ct.startsWith("application/json")) return enviar(res, 415, errorJson("UNSUPPORTED_MEDIA_TYPE", "Se requiere application/json"));
      const chunks = [];
      let total = 0;
      for await (const ch of req) {
        total += ch.length;
        if (total > maxBytes) return enviar(res, 413, errorJson("PAYLOAD_TOO_LARGE", "Cuerpo demasiado grande"));
        chunks.push(ch);
      }
      body = Buffer.concat(chunks);
      if (ruta.access === "webhook") {
        const firma = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(req.headers["x-signature"] || "");
        const ok = firma && Math.abs(Date.now() / 1000 - Number(firma[1])) <= 300 &&
          safeEqual(crypto.createHmac("sha256", webhookSecret).update(`${firma[1]}.${body.toString("utf8")}`).digest("hex"), firma[2]);
        if (!ok) return enviar(res, 401, errorJson("UNAUTHORIZED", "Firma inválida"));
      }
    }

    // ---- circuito abierto: el destino falló hace instantes ----
    if (caidos.has(ruta.target) && caidos.get(ruta.target).hasta > Date.now()) {
      const seg = Math.ceil((caidos.get(ruta.target).hasta - Date.now()) / 1000);
      log.warn(`[CIRCUITO ABIERTO] ${ruta.target} no respondió hace instantes: ${ruta.id} se responde 503 sin esperar (se reintenta en ${seg} s)`, { correlationId });
      return enviar(res, 503, errorJson("SERVICE_UNAVAILABLE", "Servicio no disponible, intenta nuevamente en unos segundos"), { "Retry-After": String(seg) });
    }

    // ---- reenvío al destino interno (solo cabeceras permitidas) ----
    const destinoPath = ruta.targetPath.replace(/:(\w+)/g, (_, k) => encodeURIComponent(decodeURIComponent(params[k])));
    const headers = { Authorization: `Bearer ${await tok(ruta.target)}`, "X-Correlation-Id": correlationId };
    if (body) headers["Content-Type"] = "application/json";
    if (user) headers["X-User-Token"] = user.token;
    if (ruta.idempotency) headers["Idempotency-Key"] = String(req.headers["idempotency-key"]).slice(0, 64);
    if (ruta.access === "webhook") headers["X-Signature"] = req.headers["x-signature"];
    if (ruta.cookies) headers.Cookie = ruta.cookies.filter((c) => cookiesReq[c]).map((c) => `${c}=${cookiesReq[c]}`).join("; ");
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ruta.timeoutMs || 2500);
    let r;
    const tDestino = Date.now();
    log.paso(`-> enrutando ${req.method} ${url.pathname} a ${ruta.target} (${DESTINOS[ruta.target]}${destinoPath}) con la credencial de servicio 'gw-${ruta.target}-token'` +
      (user ? " + JWT del usuario" : ""), { ruta: ruta.id, correlationId });
    try {
      r = await fetch(`${DESTINOS[ruta.target]}${destinoPath}${url.search}`, { method: req.method, headers, body, signal: ctrl.signal, redirect: "manual" });
    } catch (e) {
      abrirCircuito(ruta.target, DESTINOS[ruta.target]);
      log.warn(`${ruta.target} no respondió (${e.name === "AbortError" ? "tiempo agotado" : `sin conexión: ${(e.cause && e.cause.code) || e.message}`}); circuito abierto ${CIRCUITO_MS / 1000} s`, { correlationId });
      return enviar(res, e.name === "AbortError" ? 504 : 503, errorJson(e.name === "AbortError" ? "GATEWAY_TIMEOUT" : "SERVICE_UNAVAILABLE", "Servicio no disponible"));
    } finally { clearTimeout(timer); }
    let data = Buffer.from(await r.arrayBuffer());
    // 401 por credencial de SERVICIO (no del usuario): puede ser una rotación recién hecha → releer el secreto y reintentar una vez
    if (r.status === 401 && data.length < 4096 && /credencial de servicio/i.test(data.toString("utf8"))) {
      const anterior = headers.Authorization;
      headers.Authorization = `Bearer ${await tok(ruta.target, true)}`;
      if (headers.Authorization !== anterior) {
        log.info(`${ruta.target} rechazó la credencial 'gw-${ruta.target}-token': se releyó del Secret Manager (versión nueva) y se reintenta`, { correlationId });
        try {
          r = await fetch(`${DESTINOS[ruta.target]}${destinoPath}${url.search}`, { method: req.method, headers, body, signal: AbortSignal.timeout(ruta.timeoutMs || 2500), redirect: "manual" });
          data = Buffer.from(await r.arrayBuffer());
        } catch (e) {
          return enviar(res, 503, errorJson("SERVICE_UNAVAILABLE", "Servicio no disponible"));
        }
      }
    }
    cerrarCircuito(ruta.target, `respondió ${r.status}`);
    log.paso(`<- ${ruta.target} respondió ${r.status}`, { ms: Date.now() - tDestino, correlationId });
    if (r.status >= 400 && data.length < 4096) { try { res.fkMotivo = String(JSON.parse(data).error.code).slice(0, 40); } catch { /* sin código */ } }
    const out = { "X-Destino": ruta.target };
    if (r.headers.get("content-type")) out["Content-Type"] = r.headers.get("content-type");
    if (ruta.idempotency && r.headers.get("idempotent-replayed")) out["Idempotent-Replayed"] = "true";
    if (ruta.descarga && r.status === 200) {
      const cd = r.headers.get("content-disposition");
      if (cd && /^attachment; filename="[\w.-]{1,80}"$/.test(cd)) out["Content-Disposition"] = cd;
      out["Cache-Control"] = "no-store";
    }
    if (ruta.setCookie) {
      const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
      if (sc.length) out["Set-Cookie"] = [...(res.getHeader("Set-Cookie") || []), ...sc];
    }
    if (cacheKey && r.status === 200) cache.set(cacheKey, { status: 200, body: data, exp: Date.now() + ruta.cacheSec * 1000 });
    if (cacheKey) out["X-Cache"] = "MISS";
    res.writeHead(r.status, out);
    res.end(data);
  }

  // Frontend PHP (solo GET/HEAD) servido detrás del gateway: mismo origen que la API
  async function manejarFrontend(req, res, url) {
    if (!["GET", "HEAD"].includes(req.method)) return enviar(res, 405, errorJson("METHOD_NOT_ALLOWED", "Método no permitido"));
    if (url.pathname.includes("..")) return enviar(res, 400, errorJson("BAD_REQUEST", "Ruta inválida"));
    if (FRONTEND_DIR) return servirEstatico(req, res, url);
    try {
      const r = await fetch(`${FRONTEND}${url.pathname === "/" ? "/index.php" : url.pathname}${url.search}`, { method: req.method, redirect: "manual" });
      const out = {};
      ["content-type", "cache-control", "last-modified", "etag", "location"].forEach((hh) => { if (r.headers.get(hh)) out[hh] = r.headers.get(hh); });
      res.writeHead(r.status, out);
      res.end(Buffer.from(await r.arrayBuffer()));
    } catch {
      enviar(res, 503, errorJson("SERVICE_UNAVAILABLE", "Frontend no disponible"));
    }
  }

  function servirEstatico(req, res, url) {
    const path = require("path");
    const fs = require("fs");
    const noEncontrado = () => { res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" }); res.end(req.method === "HEAD" ? undefined : "<h1>404</h1><p>Página no encontrada</p>"); };
    let rel;
    try { rel = decodeURIComponent(url.pathname); } catch { return enviar(res, 400, errorJson("BAD_REQUEST", "Ruta inválida")); }
    if (rel === "/") rel = "/index.php";
    if (rel.split("/").some((seg) => seg.startsWith(".")) || rel.includes("\\") || rel.includes("\0")) return noEncontrado();
    const archivo = path.resolve(FRONTEND_DIR, "." + rel);
    if (!archivo.startsWith(FRONTEND_DIR + path.sep)) return noEncontrado();
    const tipo = TIPOS[path.extname(archivo).toLowerCase()];
    let st;
    try { st = fs.statSync(archivo); } catch { return noEncontrado(); }
    if (!st.isFile() || !tipo) return noEncontrado();
    res.writeHead(200, { "Content-Type": tipo, "Content-Length": st.size, "Cache-Control": "no-cache", "Last-Modified": st.mtime.toUTCString() });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(archivo).on("error", () => res.destroy()).pipe(res);
  }

  // CORS: solo los orígenes del frontend autorizados (CORS_ORIGINS), con credenciales (cookies de sesión)
  function aplicarCors(req, res) {
    const origen = req.headers.origin;
    if (!origen || !CORS_ORIGINS.includes(origen)) return false;
    res.setHeader("Access-Control-Allow-Origin", origen);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Expose-Headers", "X-Correlation-Id, X-Destino, X-Cache, Idempotent-Replayed, Content-Disposition");
    res.setHeader("Vary", "Origin");
    return true;
  }

  async function handler(req, res) {
    const t0 = Date.now();
    const correlationId = crypto.randomUUID();
    const ctx = log.contexto.getStore();
    if (ctx) ctx.correlationId = correlationId;
    Object.entries(HEADERS_SEGURIDAD).forEach(([k, v]) => res.setHeader(k, v));
    res.setHeader("X-Correlation-Id", correlationId);
    res.setHeader("X-Contenedor", "api-gateway");
    const pathLog = req.url.split("?")[0];
    res.on("finish", () => {
      if (pathLog === "/health") return; // healthchecks de Docker
      const datos = { route: req.routeId || (req.url.startsWith("/api/") ? "-" : "frontend"), method: req.method, path: pathLog, status: res.statusCode, rol: req.rol, ms: Date.now() - t0, correlationId };
      if (log.PRETTY) log.info(`<== ${req.method} ${pathLog} -> ${res.statusCode}`, { ruta: datos.route, rol: req.rol, ms: datos.ms, correlationId });
      else log.info("req", datos);
    });
    try {
      const url = new URL(req.url, "https://localhost");
      const cookiesReq = leerCookies(req);
      const conCors = aplicarCors(req, res);
      if (req.method === "OPTIONS" && conCors) {   // verificación previa (preflight) del navegador
        req.routeId = "CORS";
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token, Idempotency-Key");
        res.setHeader("Access-Control-Max-Age", "600");
        log.paso(`CORS: el navegador pregunta si ${req.headers.origin} puede llamar ${req.headers["access-control-request-method"] || ""} ${pathLog} -> permitido`, { correlationId });
        res.writeHead(204);
        return res.end();
      }
      if (url.pathname.startsWith("/api/")) log.paso(`==> ${req.method} ${url.pathname} recibido desde ${req.headers.origin || "el mismo origen"}`, { correlationId });
      // cookie anti-CSRF (no HttpOnly para que el frontend la copie a la cabecera)
      if (!cookiesReq.fk_csrf) res.setHeader("Set-Cookie", [`fk_csrf=${crypto.randomBytes(24).toString("base64url")}; Path=/; ${COOKIE_SECURE ? "Secure; " : ""}SameSite=Strict`]);
      if (url.pathname === "/health") return enviar(res, 200, { status: "ok" });
      if (url.pathname === "/api/v1/csrf") { req.routeId = "CSRF"; res.writeHead(204); return res.end(); } // entrega la cookie anti-CSRF
      if (url.pathname === "/api/v1/modulos" && req.method === "GET") { req.routeId = "MODULOS"; return enviar(res, 200, { modulos: MODULOS }); }
      if (url.pathname.startsWith("/api/")) return await manejarApi(req, res, url, correlationId, cookiesReq);
      if (!SERVIR_FRONTEND) {
        if (url.pathname === "/" && ["GET", "HEAD"].includes(req.method)) {
          req.routeId = "INFO";
          return enviar(res, 200, { servicio: "Fukusuke API Gateway", modulos: MODULOS, frontend: CORS_ORIGINS,
            rutas: ROUTES.filter((r) => desplegado(r.target)).map((r) => `${r.id} ${r.method} ${r.path} -> ${r.target}`) });
        }
        return enviar(res, 404, errorJson("NOT_FOUND", "El gateway solo atiende /api; la página está en el contenedor frontend"));
      }
      return await manejarFrontend(req, res, url);
    } catch (e) {
      log.error("error en gateway", { msg: e.message, correlationId });
      if (!res.headersSent) enviar(res, 500, errorJson("INTERNAL", "Error interno"));
    }
  }

  const conContexto = (req, res) => log.contexto.run({}, () => handler(req, res));
  const port = Number(process.env.PORT || 8443);
  const host = process.env.HOST || "0.0.0.0";
  if (process.env.TLS === "off") {
    http.createServer(conContexto).listen(port, host, () => log.info("escuchando (HTTP, solo demo/pruebas locales)", { port }));
  } else {
    const server = https.createServer({ cert: await secrets.obtener("tls-gateway-cert"), key: await secrets.obtener("tls-gateway-key"), minVersion: "TLSv1.2" }, conContexto);
    server.headersTimeout = 10000;
    server.requestTimeout = 15000;
    server.listen(port, host, () => log.info("escuchando (HTTPS)", { host, port }));
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
