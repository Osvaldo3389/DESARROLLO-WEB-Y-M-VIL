// Identidad: tokens de servicio (quién llama) + JWT de usuario (en nombre de quién).
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { E } = require("./errors");
const log = require("./log");

const ISSUER = "fukusuke-auth";
const AUDIENCE = "fukusuke-api";

// ---- JWKS (clave pública de Auth Service) ----
function createJwks(authUrl, ttlMs = 10 * 60 * 1000) {
  let keys = new Map();
  let fetchedAt = 0;
  async function refresh() {
    const r = await fetch(`${authUrl}/.well-known/jwks.json`);
    if (!r.ok) throw new Error("JWKS no disponible");
    const j = await r.json();
    const m = new Map();
    for (const k of j.keys) m.set(k.kid, crypto.createPublicKey({ key: k, format: "jwk" }));
    keys = m;
    fetchedAt = Date.now();
  }
  return {
    async getKey(kid) {
      if (!keys.has(kid) || Date.now() - fetchedAt > ttlMs) {
        try { await refresh(); } catch (e) { if (!keys.size) throw E.unavailable("No se pudo validar la sesión"); }
      }
      const key = keys.get(kid);
      if (!key) throw E.unauthorized("Token con clave desconocida");
      return key;
    },
  };
}

async function verifyUserToken(token, jwks) {
  const decoded = jwt.decode(token, { complete: true });
  if (!decoded || !decoded.header || decoded.header.alg !== "RS256") throw E.unauthorized("Token inválido");
  const key = await jwks.getKey(decoded.header.kid);
  try {
    const p = jwt.verify(token, key, { algorithms: ["RS256"], issuer: ISSUER, audience: AUDIENCE });
    return { sub: p.sub, rol: p.rol, nombre: p.nombre, usuario: p.usr || null, permisos: Array.isArray(p.per) ? p.per : [], cc: p.cc === 1, token };
  } catch (err) {
    const e = E.unauthorized(err.name === "TokenExpiredError" ? "Sesión expirada" : "Token inválido");
    if (err.name === "TokenExpiredError") e.code = "TOKEN_EXPIRED";
    throw e;
  }
}

// ---- Tokens de servicio ----
function safeEqual(a, b) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

// tokens: [{ caller: 'gateway', ref: 'gw-inventory-token', value: '...' }, ...]
// Cada servicio compara la credencial recibida con SUS secretos en tiempo constante. Desde la E3 los valores no quedan
// fijos al arrancar: se leen del Secret Manager (caché con vencimiento) y cada referencia acepta su versión VIGENTE y,
// solo durante el período de gracia de una rotación, la ANTERIOR. Pasada la gracia la anterior se rechaza.
// Si la credencial no coincide con nada se relee el Secret Manager (máximo una vez cada 5 s) antes de rechazar: así
// una rotación no corta llamadas aunque el llamador recargue antes que el verificador.
// Se registra quién llamó, con qué secreto y qué versión (huella), nunca el valor; los rechazos se registran siempre.
let ultimaRelectura = 0;
async function verificarCredencial(valor, tokens) {
  const { proveedorActual, huella } = require("./secrets");
  const secrets = proveedorActual();
  const probar = async (forzar) => {
    for (const t of tokens) {
      const ref = t.ref || t.caller;
      let c;
      if (secrets && t.ref) {
        try { c = await secrets.credencial(ref, { forzar }); } catch { c = null; }
      }
      if (!c) c = { vigente: t.value, anterior: null, anteriorHasta: null, version: null };
      if (c.vigente && safeEqual(c.vigente, valor)) return { ok: true, t, ref, version: c.version, huella: huella(c.vigente), cual: "vigente" };
      if (c.anterior && safeEqual(c.anterior, valor)) {
        const vigenteHasta = c.anteriorHasta ? Date.parse(c.anteriorHasta) : 0;
        if (Date.now() <= vigenteHasta) return { ok: true, t, ref, version: null, huella: huella(c.anterior), cual: "anterior", hasta: c.anteriorHasta };
        return { ok: false, t, ref, huella: huella(c.anterior), cual: "revocada", hasta: c.anteriorHasta };
      }
    }
    return null;
  };
  let res = await probar(false);
  if (!res && secrets && Date.now() - ultimaRelectura > 5000) {
    ultimaRelectura = Date.now();
    res = await probar(true);
  }
  return res || { ok: false };
}

function serviceAuth(tokens) {
  const refs = tokens.map((x) => x.ref || x.caller).join(", ");
  return (req, res, next) => {
    if (req.path === "/health") return next();
    const h = req.headers.authorization || "";
    const m = /^Bearer (.+)$/.exec(h);
    const cid = req.headers["x-correlation-id"];
    if (!m) {
      log.warn(`[RECHAZADO] ${req.method} ${req.path}: llamada SIN credencial de servicio -> 401, no se atiende`, { correlationId: cid });
      return next(E.unauthorized("Falta credencial de servicio"));
    }
    verificarCredencial(m[1], tokens).then((v) => {
      if (!v.ok && v.cual === "revocada") {
        log.warn(`[RECHAZADO] ${req.method} ${req.path}: credencial ANTERIOR de '${v.ref}' (huella ${v.huella}): fue rotada y su período de gracia venció (${v.hasta}) -> 401, no se atiende`, { correlationId: cid });
        return next(E.unauthorized("Credencial de servicio revocada"));
      }
      if (!v.ok) {
        log.warn(`[RECHAZADO] ${req.method} ${req.path}: la credencial no coincide con ninguno de mis secretos (${refs}) -> 401, no se atiende`, { correlationId: cid });
        return next(E.unauthorized("Credencial de servicio inválida"));
      }
      req.caller = v.t.caller;
      req.credencial = { ref: v.ref, cual: v.cual, version: v.version };
      const ver = v.version ? ` v${v.version}` : "";
      if (v.cual === "anterior") log.info(`[OK] Credencial de servicio verificada con la versión ANTERIOR${ver} de '${v.ref}' (huella ${v.huella}), aceptada por período de gracia hasta ${v.hasta}: llamador=${v.t.caller}`, { metodo: req.method, path: req.path, correlationId: cid });
      else log.paso(`[OK] Credencial de servicio verificada: llamador=${v.t.caller}, coincide con el secreto '${v.ref}'${ver} (huella ${v.huella})`, { metodo: req.method, path: req.path, correlationId: cid });
      next();
    }).catch(next);
  };
}

const allowCallers = (...callers) => (req, res, next) => {
  if (callers.includes(req.caller)) return next();
  log.warn(`[RECHAZADO] ${req.method} ${req.path}: el llamador '${req.caller}' no está autorizado para esta operación -> 403`, { correlationId: req.correlationId });
  next(E.forbidden("Llamador no autorizado para esta operación"));
};

// Lee X-User-Token (JWT ya validado por el gateway) y lo re-verifica con la JWKS
function userContext(jwks) {
  return async (req, res, next) => {
    const t = req.headers["x-user-token"];
    if (!t) { req.user = null; return next(); }
    try {
      req.user = await verifyUserToken(t, jwks);
      log.paso(`[OK] JWT del usuario re-verificado con la clave pública de Auth (RS256): usuario=${req.user.usuario || "-"} rol=${req.user.rol}`, { correlationId: req.correlationId });
      next();
    } catch (e) {
      log.warn(`[RECHAZADO] JWT del usuario inválido (${e.message})`, { correlationId: req.correlationId });
      next(e);
    }
  };
}

const requireUser = (...roles) => (req, res, next) => {
  if (!req.user) return next(E.unauthorized());
  if (roles.length && !roles.includes(req.user.rol)) return next(E.forbidden());
  next();
};

// Permiso del rol (viene firmado en el JWT; el Auth Service lo lee de fk_auth.rol_permisos). Cada servicio lo vuelve
// a exigir aunque el gateway ya lo revisó: así un permiso dado o quitado desde la página aplica en todas las capas.
const requirePermiso = (...permisos) => (req, res, next) => {
  if (!req.user) return next(E.unauthorized());
  if (!permisos.some((x) => req.user.permisos.includes(x))) {
    log.warn(`[RECHAZADO] el rol ${req.user.rol} no tiene el permiso ${permisos.join(" o ")} -> 403`, { correlationId: req.correlationId });
    return next(E.forbidden());
  }
  log.paso(`[OK] Permiso ${permisos.join(" o ")} confirmado para rol=${req.user.rol}`, { correlationId: req.correlationId });
  next();
};
const tienePermiso = (user, permiso) => !!(user && user.permisos && user.permisos.includes(permiso));

module.exports = { ISSUER, AUDIENCE, createJwks, verifyUserToken, serviceAuth, verificarCredencial, allowCallers, userContext, requireUser, requirePermiso, tienePermiso, safeEqual };
