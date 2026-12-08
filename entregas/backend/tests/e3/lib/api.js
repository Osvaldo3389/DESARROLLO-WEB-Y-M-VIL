// Cliente de la API como lo usa el navegador: cookies de sesión, cookie y cabecera anti-CSRF, Origin del frontend
// (CORS) y el X-Correlation-Id de cada respuesta. Cada intercambio queda disponible (depurado) para guardarlo como evidencia.
const crypto = require("crypto");

const CONFIG = {
  api: process.env.E3_API || "http://localhost:8000",
  front: process.env.E3_FRONT || "http://localhost:8080",
  servipag: process.env.E3_SERVIPAG || "http://localhost:8090",
  correo: process.env.E3_CORREO || "http://localhost:8025",
};

class Navegador {
  constructor(nombre) { this.nombre = nombre; this.cookies = {}; this.historial = []; }
  guardarCookies(r) {
    for (const c of r.headers.getSetCookie ? r.headers.getSetCookie() : []) {
      const [par] = c.split(";");
      const i = par.indexOf("=");
      const k = par.slice(0, i).trim();
      const v = par.slice(i + 1).trim();
      if (/max-age=0/i.test(c) || v === "") delete this.cookies[k]; else this.cookies[k] = v;
    }
  }
  cabeceras(extra = {}) {
    const h = { Origin: CONFIG.front, ...extra };
    const ck = Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join("; ");
    if (ck) h.Cookie = ck;
    return h;
  }
  async req(method, ruta, { body, headers = {}, raw, sinCsrf = false, binario = false, timeoutMs = 15000 } = {}) {
    if (method !== "GET" && !this.cookies.fk_csrf && !sinCsrf) this.guardarCookies(await fetch(`${CONFIG.api}/api/v1/csrf`, { headers: this.cabeceras() }));
    const h = this.cabeceras(headers);
    if (method !== "GET" && !sinCsrf && this.cookies.fk_csrf) h["X-CSRF-Token"] = this.cookies.fk_csrf;
    if (body !== undefined || raw !== undefined) h["Content-Type"] = h["Content-Type"] || "application/json";
    const t0 = Date.now();
    const inicio = new Date().toISOString();
    let r;
    try {
      r = await fetch(`${CONFIG.api}${ruta}`, { method, headers: h, body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined,
        redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
    } catch (e) {
      const out = { status: 0, body: null, cid: null, ms: Date.now() - t0, error: e.message };
      this.historial.push({ quien: this.nombre, inicio, method, ruta, ...out });
      return out;
    }
    this.guardarCookies(r);
    let cuerpo = null;
    let buffer = null;
    if (binario && r.status === 200) buffer = Buffer.from(await r.arrayBuffer());
    else { const t = await r.text(); try { cuerpo = t ? JSON.parse(t) : null; } catch { cuerpo = t.slice(0, 500); } }
    const out = { status: r.status, body: cuerpo, buffer, headers: Object.fromEntries(r.headers.entries()), cid: r.headers.get("x-correlation-id"), ms: Date.now() - t0 };
    // en la evidencia solo las cabeceras que sostienen la conclusión (las de credenciales quedan enmascaradas)
    const RELEVANTES = ["content-type", "x-correlation-id", "x-destino", "x-cache", "idempotent-replayed", "content-disposition", "set-cookie", "retry-after", "allow"];
    const hResp = Object.fromEntries(Object.entries(out.headers).filter(([k]) => RELEVANTES.includes(k)));
    this.historial.push({ quien: this.nombre, inicio, method, ruta, solicitud: { headers: h, body: body !== undefined ? body : raw !== undefined ? "[cuerpo crudo]" : undefined },
      respuesta: { status: out.status, headers: hResp, body: buffer ? `[archivo ${buffer.length} bytes]` : cuerpo }, cid: out.cid, ms: out.ms });
    return out;
  }
  async login(usuario, password) {
    const r = await this.req("POST", "/api/v1/auth/login", { body: { usuario, password } });
    if (r.status !== 200) throw new Error(`login de ${usuario} respondió ${r.status} ${r.body && r.body.error ? r.body.error.code : ""}`);
    return r;
  }
  // Intercambios desde el índice i (para guardarlos como una evidencia)
  desde(i) { return this.historial.slice(i); }
  get marca() { return this.historial.length; }
}

const idem = () => crypto.randomUUID();

// RUN chileno válido (dígito verificador módulo 11) a partir de un número
function runValido(n) {
  const cuerpo = String(n);
  let suma = 0; let mult = 2;
  for (const d of cuerpo.split("").reverse()) { suma += Number(d) * mult; mult = mult === 7 ? 2 : mult + 1; }
  const r = 11 - (suma % 11);
  const dv = r === 11 ? "0" : r === 10 ? "K" : String(r);
  return `${cuerpo.slice(0, -6)}.${cuerpo.slice(-6, -3)}.${cuerpo.slice(-3)}-${dv}`;
}

// Bandeja del simulador de correo (doble de prueba del proveedor)
async function correos(para) {
  const r = await fetch(`${CONFIG.correo}/api/messages?to=${encodeURIComponent(para)}`, { signal: AbortSignal.timeout(5000) });
  return r.ok ? r.json() : [];
}

// Compra + pago Servipag por API (lo que hace la interfaz), devuelve pedido, pago y folio
async function comprarYPagar(cli, { items, direccionId, aprobar = true } = {}) {
  const carta = await cli.req("GET", "/api/v1/products?size=50");
  const prods = carta.body.items;
  const lineas = items || [{ productoId: prods[0].id, cantidad: 1 }, { productoId: prods[1].id, cantidad: 2 }];
  const ped = await cli.req("POST", "/api/v1/orders", { body: { items: lineas, direccionId }, headers: { "Idempotency-Key": idem() } });
  if (ped.status !== 201) return { ok: false, paso: "pedido", ped };
  const pedidoId = ped.body.pedidoId;
  const pago = await cli.req("POST", "/api/v1/payments", { body: { pedidoId, metodo: "SERVIPAG" }, headers: { "Idempotency-Key": idem() } });
  if (pago.status !== 201) return { ok: false, paso: "pago", ped, pago, pedidoId };
  const tok = /\/pagar\/([0-9a-f]+)/.exec(pago.body.redirectUrl || "");
  if (!aprobar) return { ok: true, ped, pago, pedidoId, pagoId: pago.body.pagoId, tokenServipag: tok && tok[1] };
  const ap = await fetch(`${CONFIG.servipag}/pagar/${tok[1]}/aprobar`, { method: "POST", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000) })
    .then((x) => x.json()).catch((e) => ({ estado: "ERROR", avisoStatus: 0, error: e.message }));
  let estado = null;
  for (let i = 0; i < 20; i++) {
    const o = await cli.req("GET", `/api/v1/orders/${pedidoId}`);
    estado = o.body && o.body.estado;
    if (estado === "PAGADO") break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const bol = await cli.req("GET", `/api/v1/payments/${pago.body.pagoId}/boleta`);
  const folio = bol.body && bol.body.folio;
  return { ok: ap.estado === "APROBADO" && ap.avisoStatus === 200 && estado === "PAGADO" && !!folio, ped, pago, aprobacion: ap, pedidoId, pagoId: pago.body.pagoId,
    estado, folio, total: ped.body.total };
}

module.exports = { CONFIG, Navegador, idem, runValido, correos, comprarYPagar };
