// MongoDB por servicio: cada servicio que guarda documentos (analytics, audit) usa SU base (fk_<servicio>)
// y SU usuario (<servicio>_svc, rol readWrite solo en esa base), con la clave obtenida del SecretProvider.
//   MONGO_HOST / MONGO_PORT  → servidor (por defecto 127.0.0.1:27017, el servicio "MongoDB Server" de Windows)
//   MONGO_AUTH=0             → sin usuario (solo para servidores de prueba que no manejan usuarios)
const { MongoClient } = require("mongodb");

const BASES = { analytics: "fk_analytics", audit: "fk_auditoria" };

function uriMongo({ usuario, clave, base } = {}) {
  const host = process.env.MONGO_HOST || "127.0.0.1";
  const port = process.env.MONGO_PORT || "27017";
  if (!usuario || process.env.MONGO_AUTH === "0") return `mongodb://${host}:${port}/${base || ""}`;
  return `mongodb://${encodeURIComponent(usuario)}:${encodeURIComponent(clave)}@${host}:${port}/${base}?authSource=${base}`;
}

async function conectarMongo(secrets, servicio) {
  const base = BASES[servicio];
  const clave = process.env.MONGO_AUTH === "0" ? null : await secrets.obtener(`mongo-${servicio}`);
  const client = new MongoClient(uriMongo({ usuario: `${servicio}_svc`, clave, base }), {
    serverSelectionTimeoutMS: 4000, appName: `fukusuke-${servicio}`, maxPoolSize: Number(process.env.MONGO_POOL || 10),
  });
  await client.connect();
  return { client, db: client.db(base) };
}

// Error de clave duplicada (inserción idempotente)
const esDuplicado = (e) => e && (e.code === 11000 || e.code === 11001);

module.exports = { BASES, uriMongo, conectarMongo, esDuplicado };
