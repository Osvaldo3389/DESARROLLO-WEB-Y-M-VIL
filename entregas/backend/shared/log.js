// Logger. Nunca registra cuerpos, cookies, tokens, RUN ni direcciones.
//  LOG_FORMAT=json   (por defecto) una línea JSON por evento: para herramientas de observabilidad.
//  LOG_FORMAT=pretty una línea legible "HH:MM:SS NIVEL [servicio] mensaje  clave=valor": para la demo en video.
//  LOG_DETALLE=on    además registra cada paso de la cadena (validación en Auth, secretos, consultas a la BD).
const { AsyncLocalStorage } = require("async_hooks");
const SERVICE = process.env.SERVICE_NAME || "service";
// Contexto de la solicitud en curso: todo lo que se registre mientras se atiende (incluidas las consultas a la BD)
// lleva el mismo correlationId, así una llamada se puede seguir de contenedor en contenedor.
const contexto = new AsyncLocalStorage();
const PROHIBIDOS = /(password|token|cookie|authorization|secret)|^(run|calle|numero|email|telefono|direccion)$/i;
const PRETTY = process.env.LOG_FORMAT === "pretty";
const DETALLE = ["on", "1", "true"].includes(String(process.env.LOG_DETALLE || "").toLowerCase());

function limpiar(obj) {
  if (!obj || typeof obj !== "object") return obj;
  const out = {};
  for (const [k, v] of Object.entries(obj)) out[k] = PROHIBIDOS.test(k) ? "[omitido]" : v;
  return out;
}

const NIVEL = { info: "INFO ", warn: "AVISO", error: "ERROR" };
function linea(level, msg, extra) {
  if (!PRETTY) return JSON.stringify({ ts: new Date().toISOString(), level, service: SERVICE, msg, ...extra });
  let hora;
  try { hora = new Date().toLocaleTimeString("es-CL", { hour12: false, timeZone: process.env.LOG_TZ || "America/Santiago" }); }
  catch { hora = new Date().toISOString().slice(11, 19); }
  const pares = Object.entries(extra)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => {
      if (k === "correlationId") return `cid=${String(v).slice(0, 8)}`;
      const s = typeof v === "object" ? JSON.stringify(v) : String(v);
      return `${k}=${/\s/.test(s) ? JSON.stringify(s) : s}`;
    });
  return `${hora} ${NIVEL[level] || level} [${SERVICE}] ${msg}${pares.length ? "  " + pares.join(" ") : ""}`;
}

function log(level, msg, extra = {}) {
  if (process.env.LOG_LEVEL === "silent") return;
  const ctx = contexto.getStore();
  if (ctx && ctx.correlationId && (extra.correlationId === undefined || extra.correlationId === null)) extra = { ...extra, correlationId: ctx.correlationId };
  process.stdout.write(linea(level, msg, limpiar(extra)) + "\n");
}

module.exports = {
  info: (m, e) => log("info", m, e),
  warn: (m, e) => log("warn", m, e),
  error: (m, e) => log("error", m, e),
  // paso a paso de la cadena (solo con LOG_DETALLE=on)
  paso: (m, e) => { if (DETALLE) log("info", m, e); },
  DETALLE,
  PRETTY,
  contexto,
};
