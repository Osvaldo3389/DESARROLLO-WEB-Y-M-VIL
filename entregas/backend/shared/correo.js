// Envío de correos transaccionales (verificación de cuenta, boletas, cuentas del personal).
// Igual que en ConviData, el proveedor real es Resend (API HTTP): si existe el secreto `resend-api-key`
// (archivo secrets/resend-api-key o Vault) los correos salen a la bandeja real del destinatario; si no existe,
// se usan el simulador local (sandbox de correo, http://localhost:8025) y la API key de cada servicio.
//   MAIL_FROM   remitente; con Resend debe ser de un dominio verificado (para probar: "Fukusuke <onboarding@resend.dev>",
//               que solo entrega al correo dueño de la cuenta de Resend).
//   RESEND_URL  solo para pruebas (por defecto https://api.resend.com).
const { callService } = require("./http");
const log = require("./log");

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Plantilla HTML sencilla con los colores del sitio; el texto plano va siempre como alternativa.
function html(titulo, parrafos, boton) {
  const cuerpo = parrafos.map((p) => `<p style="margin:0 0 12px">${esc(p)}</p>`).join("");
  const accion = boton ? `<p style="margin:20px 0"><a href="${esc(boton.url)}" style="background:#b3202a;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">${esc(boton.texto)}</a></p>` : "";
  return `<!doctype html><html><body style="margin:0;background:#f4f1ec;font-family:Arial,sans-serif;color:#222">
<div style="max-width:560px;margin:0 auto;padding:24px"><div style="background:#111;color:#fff;padding:14px 20px;border-radius:8px 8px 0 0;font-weight:bold">FUKUSUKE · Sushi-Delivery</div>
<div style="background:#fff;padding:20px;border-radius:0 0 8px 8px"><h2 style="margin:0 0 14px;font-size:20px">${esc(titulo)}</h2>${cuerpo}${accion}
<p style="margin:18px 0 0;font-size:12px;color:#777">Maipú, Región Metropolitana · Este correo se envió automáticamente, no lo respondas.</p></div></div></body></html>`;
}

async function crearCorreo(secrets, { refSandbox, sandboxUrl } = {}) {
  let resendKey = null;
  try { resendKey = (await secrets.obtener("resend-api-key")) || null; } catch { resendKey = null; }
  const desde = process.env.MAIL_FROM || "Fukusuke Sushi-Delivery <onboarding@resend.dev>";
  const sandbox = sandboxUrl || process.env.MAIL_URL || "http://mail-sandbox:8025";
  const sandboxKey = refSandbox ? await secrets.obtener(refSandbox) : null;
  const proveedor = resendKey ? "resend" : "sandbox";
  log.info("correo listo", { proveedor });

  // Devuelve { ok, status, id }. status 202 = aceptado por el proveedor; 422 = buzón inexistente (no reintentar).
  async function enviar({ to, subject, text, html: cuerpoHtml }) {
    if (resendKey) {
      const url = `${(process.env.RESEND_URL || "https://api.resend.com").replace(/\/$/, "")}/emails`;
      const r = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: desde, to: [to], subject, text, ...(cuerpoHtml ? { html: cuerpoHtml } : {}) }),
        signal: AbortSignal.timeout(5000),
      });
      const body = await r.json().catch(() => ({}));
      if (r.ok) return { ok: true, status: 202, id: body.id || null };
      return { ok: false, status: r.status === 422 ? 422 : r.status, id: null };
    }
    const r = await callService(`${sandbox}/api/send`, { method: "POST", token: sandboxKey, body: { to, subject, text, html: cuerpoHtml }, timeoutMs: 3000 });
    return { ok: r.status === 202, status: r.status, id: r.body && r.body.id };
  }
  return { enviar, proveedor };
}

module.exports = { crearCorreo, html };
