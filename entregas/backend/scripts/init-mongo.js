// Prepara MongoDB (lo que se ve en MongoDB Compass): una base y un usuario por servicio documental.
//   fk_analytics.eventos   → eventos de venta (S19 se calcula con agregaciones sobre ellos)
//   fk_auditoria.eventos   → bitácora de auditoría (quién hizo qué, cuándo y con qué resultado)
// Crea los usuarios analytics_svc y audit_svc (readWrite solo en su base), índices y validación de esquema.
// La cuenta administradora (MONGO_ROOT_URI) solo se usa aquí; en Windows el servicio MongoDB viene sin clave de admin.
// Uso: node scripts/init-mongo.js        (también lo ejecuta npm run setup / npm run db:init)
require("../shared/env");
const { MongoClient } = require("mongodb");
const { createSecretProvider } = require("../shared/secrets");
const { BASES, uriMongo } = require("../shared/mongo");

const RETENCION_DIAS = Number(process.env.AUDIT_RETENCION_DIAS || 180);

const VALIDADORES = {
  fk_analytics: {
    $jsonSchema: {
      bsonType: "object",
      required: ["_id", "tipo", "fecha", "comuna", "total", "pedidos", "items", "recibidoEn"],
      properties: {
        tipo: { enum: ["PedidoPagado", "AjusteVenta", "PedidoEntregado"] },
        fecha: { bsonType: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
        comuna: { bsonType: "string", maxLength: 60 },
        total: { bsonType: ["int", "long", "double"] },
        pedidos: { bsonType: ["int", "long", "double"] },
        items: { bsonType: "array" },
        recibidoEn: { bsonType: "date" },
      },
    },
  },
  fk_auditoria: {
    $jsonSchema: {
      bsonType: "object",
      required: ["ts", "correlationId", "ruta", "metodo", "path", "status", "actor"],
      additionalProperties: false,
      properties: {
        _id: { bsonType: "objectId" },
        ts: { bsonType: "date" },
        correlationId: { bsonType: "string", maxLength: 64 },
        ruta: { bsonType: "string", pattern: "^R\\d{2}$" },
        metodo: { enum: ["GET", "POST", "PUT", "PATCH", "DELETE"] },
        path: { bsonType: "string", maxLength: 120 },
        recursoId: { bsonType: ["string", "null"], maxLength: 64 },
        status: { bsonType: "int" },
        resultado: { enum: ["OK", "RECHAZADO", "ERROR"] },
        motivo: { bsonType: ["string", "null"], maxLength: 40 },
        duracionMs: { bsonType: "int" },
        actor: {
          bsonType: "object", required: ["rol"], additionalProperties: false,
          properties: { id: { bsonType: ["string", "null"] }, rol: { bsonType: "string" } },
        },
        ipHash: { bsonType: "string", maxLength: 16 },
      },
    },
  },
};

const INDICES = {
  fk_analytics: [
    { key: { fecha: 1, tipo: 1 }, name: "fecha_tipo" },
  ],
  fk_auditoria: [
    { key: { ts: 1 }, name: "ts_ttl", expireAfterSeconds: RETENCION_DIAS * 86400 },
    { key: { "actor.id": 1, ts: -1 }, name: "actor_ts" },
    { key: { ruta: 1, ts: -1 }, name: "ruta_ts" },
    { key: { correlationId: 1 }, name: "correlation" },
  ],
};

// Cuenta administradora: MONGO_ROOT_URI, o MONGO_ROOT_USER + secreto mongo-root (Docker), o sin usuario (Windows por defecto)
async function uriAdministrador(secrets) {
  if (process.env.MONGO_ROOT_URI) return process.env.MONGO_ROOT_URI;
  if (process.env.MONGO_ROOT_USER) return uriMongo({ usuario: process.env.MONGO_ROOT_USER, clave: await secrets.obtener("mongo-root"), base: "admin" });
  return uriMongo({});
}

async function inicializar(secrets) {
  const uriAdmin = await uriAdministrador(secrets);
  const admin = new MongoClient(uriAdmin, { serverSelectionTimeoutMS: 4000, appName: "fukusuke-setup" });
  try {
    await admin.connect();
  } catch (e) {
    throw new Error(`No se pudo conectar a MongoDB en ${process.env.MONGO_HOST || "127.0.0.1"}:${process.env.MONGO_PORT || "27017"}. ` +
      "¿Está encendido? En Windows: Servicios → \"MongoDB Server\" → Iniciar. (" + e.message + ")");
  }
  try {
    const info = await admin.db("admin").command({ buildInfo: 1 });
    console.log(`Servidor: MongoDB ${info.version}`);
    for (const [servicio, base] of Object.entries(BASES)) {
      const db = admin.db(base);
      const existentes = (await db.listCollections({ name: "eventos" }).toArray()).length > 0;
      if (!existentes) await db.createCollection("eventos");
      try {
        await db.command({ collMod: "eventos", validator: VALIDADORES[base], validationLevel: "strict", validationAction: "error" });
      } catch (e) {
        console.log(`  ${base}: el servidor no soporta validación de esquema (${e.codeName || e.message}); se sigue sin ella`);
      }
      for (const ix of INDICES[base]) {
        const { key, ...opts } = ix;
        try {
          await db.collection("eventos").createIndex(key, opts);
        } catch (e) {
          if (!/not implemented|NotImplemented/i.test(`${e.codeName} ${e.message}`)) throw e;
          console.log(`  ${base}: el servidor no soporta el índice ${ix.name} (${e.message}); se sigue sin él`);
        }
      }
      if (process.env.MONGO_AUTH !== "0") {
        const usuario = `${servicio}_svc`;
        const pwd = await secrets.obtener(`mongo-${servicio}`);
        const ya = (await db.command({ usersInfo: usuario })).users.length > 0;
        const roles = [{ role: "readWrite", db: base }];
        await db.command(ya ? { updateUser: usuario, pwd, roles } : { createUser: usuario, pwd, roles });
      }
      console.log(`${base}: colección eventos, índices${process.env.MONGO_AUTH !== "0" ? ` y usuario ${servicio}_svc (readWrite solo en ${base})` : ""} listos`);
    }
  } finally {
    await admin.close();
  }
}

// Vacía las colecciones (lo usa seed --reset)
async function vaciar(secrets = createSecretProvider()) {
  const admin = new MongoClient(await uriAdministrador(secrets), { serverSelectionTimeoutMS: 4000 });
  await admin.connect();
  try {
    for (const base of Object.values(BASES)) await admin.db(base).collection("eventos").deleteMany({});
  } finally { await admin.close(); }
}

module.exports = { inicializar, vaciar };

if (require.main === module) {
  inicializar(createSecretProvider())
    .then(() => console.log("MongoDB listo (ábrelo en MongoDB Compass: mongodb://localhost:27017)."))
    .catch((e) => { console.error("init-mongo falló:", e.message); process.exit(1); });
}
