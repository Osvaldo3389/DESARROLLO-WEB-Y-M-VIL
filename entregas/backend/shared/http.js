// Cliente HTTP interno con timeout, token de servicio y propagación de identidad verificada.
// token: texto o función del Secret Manager (secrets.porReferencia(ref)). Con función, si el destino responde 401 por
// credencial de servicio (p. ej. justo después de una rotación) se relee el secreto y se reintenta UNA vez.
const { E } = require("./errors");
const log = require("./log");

async function callService(url, { method = "GET", token, userToken, body, timeoutMs = 2000, correlationId, headers = {} } = {}) {
  const valorToken = typeof token === "function" ? await token(false) : token;
  const r = await llamar(url, { method, token: valorToken, userToken, body, timeoutMs, correlationId, headers });
  if (r.status === 401 && typeof token === "function" && r.body && r.body.error && /credencial de servicio/i.test(r.body.error.message || "")) {
    const nuevo = await token(true);
    if (nuevo !== valorToken) {
      log.info(`credencial de servicio '${token.ref}' rechazada por ${new URL(url).host}: se releyó del Secret Manager (versión nueva) y se reintenta`, { correlationId });
      return llamar(url, { method, token: nuevo, userToken, body, timeoutMs, correlationId, headers });
    }
  }
  return r;
}

async function llamar(url, { method, token, userToken, body, timeoutMs, correlationId, headers }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (userToken) h["X-User-Token"] = userToken;
  if (correlationId) h["X-Correlation-Id"] = correlationId;
  if (body !== undefined) h["Content-Type"] = "application/json";
  try {
    const r = await fetch(url, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined, signal: ctrl.signal });
    const text = await r.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    return { status: r.status, body: json };
  } catch (err) {
    // al cliente final no se le muestran nombres de servicios, hosts ni puertos internos (INC02): eso queda solo en el log
    log.warn(`dependencia interna no disponible: ${new URL(url).host} (${err.name === "AbortError" ? "tiempo agotado" : (err.cause && err.cause.code) || err.message})`, { correlationId });
    throw E.unavailable("No pudimos completar la operación en este momento. Intenta nuevamente en unos segundos.");
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { callService };
