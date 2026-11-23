// audit — bitácora de auditoría (idea tomada de la trazabilidad de ConviData): quién hizo qué, cuándo y con
// qué resultado. Persistencia en MongoDB (base fk_auditoria, usuario audit_svc), visible en MongoDB Compass.
//  - Solo el API Gateway escribe (POST /internal/events, en lotes y sin bloquear las respuestas).
//  - Solo ADMIN lee (S31, vía R32).
//  - Nunca se guardan cuerpos, contraseñas, correos, RUN ni direcciones: solo ruta, método, resultado, id y rol
//    del usuario y un hash corto de la IP. Los documentos vencen solos a los 180 días (índice TTL).
process.env.SERVICE_NAME = process.env.SERVICE_NAME || "audit";
const { createApp, finish, listen, h } = require("../../shared/service");
const { createSecretProvider } = require("../../shared/secrets");
const { conectarMongo } = require("../../shared/mongo");
const { serviceAuth, allowCallers, createJwks, userContext, requirePermiso } = require("../../shared/auth");
const { E } = require("../../shared/errors");
const V = require("../../shared/validate");

const METODOS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
const ROLES = ["ANONIMO", "CLIENTE", "ADMIN", "DESPACHO", "DUENO"];

// Solo deja pasar los campos permitidos (lista blanca); cualquier otro campo se descarta
function limpiar(ev) {
  if (!ev || typeof ev !== "object") return null;
  const ts = new Date(ev.ts);
  if (Number.isNaN(ts.getTime()) || !/^R\d{2}$/.test(ev.ruta) || !METODOS.includes(ev.metodo) || !V.isStr(ev.correlationId, 8, 64) ||
      !V.isStr(ev.path, 1, 120) || !Number.isInteger(ev.status) || !ev.actor || !ROLES.includes(ev.actor.rol)) return null;
  const status = ev.status;
  return {
    ts,
    correlationId: ev.correlationId,
    ruta: ev.ruta,
    metodo: ev.metodo,
    path: ev.path,
    recursoId: V.isStr(ev.recursoId, 1, 64) ? ev.recursoId : null,
    status,
    resultado: status >= 500 ? "ERROR" : status >= 400 ? "RECHAZADO" : "OK",
    motivo: V.isStr(ev.motivo, 1, 40) ? ev.motivo : null,
    duracionMs: Number.isInteger(ev.duracionMs) ? Math.max(0, Math.min(ev.duracionMs, 600000)) : 0,
    actor: { id: V.isUUID(ev.actor.id) ? ev.actor.id.toLowerCase() : null, rol: ev.actor.rol },
    ipHash: V.isStr(ev.ipHash, 1, 16) ? ev.ipHash : "",
  };
}

async function main() {
  const secrets = createSecretProvider();
  const { db } = await conectarMongo(secrets, "audit");
  const eventos = db.collection("eventos");
  const jwks = createJwks(process.env.AUTH_URL || "http://auth:8086");
  const tokens = [{ caller: "gateway", ref: "gw-audit-token", value: await secrets.obtener("gw-audit-token") }];
  const app = createApp({ jsonLimit: "256kb" });
  app.use(serviceAuth(tokens), userContext(jwks));

  // Ingesta en lote desde el gateway (hasta 200 eventos por llamada)
  app.post("/internal/events", allowCallers("gateway"), h(async (req, res) => {
    const lote = req.body && req.body.eventos;
    if (!Array.isArray(lote) || lote.length < 1 || lote.length > 200) throw E.badRequest("Se esperan entre 1 y 200 eventos");
    const validos = lote.map(limpiar).filter(Boolean);
    if (validos.length) await eventos.insertMany(validos, { ordered: false });
    res.status(202).json({ recibidos: validos.length, descartados: lote.length - validos.length });
  }));

  // S31 — consultar la bitácora (ADMIN y el jefe/DUENO). Filtros: desde/hasta (AAAA-MM-DD), ruta, actorId, resultado.
  app.get("/audit", allowCallers("gateway"), requirePermiso("bitacora.ver"), h(async (req, res) => {
    const q = req.query;
    const filtro = {};
    if (q.desde || q.hasta) {
      if ((q.desde && !V.isDate(q.desde)) || (q.hasta && !V.isDate(q.hasta))) throw E.badRequest("desde y hasta deben tener formato AAAA-MM-DD");
      filtro.ts = {};
      if (q.desde) filtro.ts.$gte = new Date(`${q.desde}T00:00:00Z`);
      if (q.hasta) filtro.ts.$lt = new Date(Date.parse(`${q.hasta}T00:00:00Z`) + 86400000);
    }
    if (q.ruta) { if (!/^R\d{2}$/.test(q.ruta)) throw E.badRequest("ruta inválida (ej.: R06)"); filtro.ruta = q.ruta; }
    if (q.actorId) { if (!V.isUUID(q.actorId)) throw E.badRequest("actorId inválido"); filtro["actor.id"] = q.actorId.toLowerCase(); }
    if (q.resultado) { if (!["OK", "RECHAZADO", "ERROR"].includes(q.resultado)) throw E.badRequest("resultado inválido"); filtro.resultado = q.resultado; }
    if (q.correlationId) { if (!V.isStr(q.correlationId, 8, 64)) throw E.badRequest("correlationId inválido"); filtro.correlationId = q.correlationId; }
    const size = Math.min(Math.max(Number.parseInt(q.size, 10) || 50, 1), 100);
    const page = Math.max(Number.parseInt(q.page, 10) || 1, 1);
    const [items, total] = await Promise.all([
      eventos.find(filtro, { projection: { _id: 0 } }).sort({ ts: -1 }).skip((page - 1) * size).limit(size).toArray(),
      eventos.countDocuments(filtro),
    ]);
    res.json({ page, size, total, items: items.map((e) => ({ ...e, ts: e.ts.toISOString() })) });
  }));

  finish(app);
  listen(app, Number(process.env.PORT || 8087));
}
main().catch((e) => { console.error(e); process.exit(1); });
