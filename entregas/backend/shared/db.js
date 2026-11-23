// Cada servicio usa SU usuario y SU esquema (fk_<servicio>), con credencial obtenida del SecretProvider.
const mysql = require("mysql2/promise");
const log = require("./log");

// Resumen de una sentencia para el log de la demo: tipo + tabla(s) + filas. NUNCA los valores (pueden ser datos personales).
function resumirSql(sql) {
  const t = String(sql).replace(/\s+/g, " ").trim();
  let tipo = (/^(\w+)/.exec(t) || [, "SQL"])[1].toUpperCase();
  if (tipo === "SELECT" && /^SELECT\s+COUNT\(/i.test(t)) tipo = "SELECT COUNT";
  const tablas = new Set();
  const re = /\b(?:FROM|JOIN|INTO|UPDATE)\s+`?([a-z_][\w.]*)`?/gi;
  let m;
  while ((m = re.exec(t))) tablas.add(m[1]);
  if (tipo === "UPDATE") { const u = /^UPDATE\s+`?([\w.]+)/i.exec(t); if (u) tablas.add(u[1]); }
  return { tipo, tablas: [...tablas] };
}
function filasDe(tipo, res) {
  const r = Array.isArray(res) ? res[0] : res;
  if (Array.isArray(r)) return tipo === "SELECT COUNT" && r[0] ? `total ${Object.values(r[0])[0]}` : `${r.length} fila(s) leída(s)`;
  if (r && typeof r.affectedRows === "number") return `${r.affectedRows} fila(s) afectada(s)`;
  return "ok";
}
// Envuelve query/execute para dejar en el log del servicio qué consultó o modificó en SU esquema.
function conLog(obj, esquema) {
  if (!log.DETALLE) return obj;
  for (const fn of ["query", "execute"]) {
    const orig = obj[fn].bind(obj);
    obj[fn] = async (sql, ...args) => {
      const texto = typeof sql === "string" ? sql : sql && sql.sql;
      const { tipo, tablas } = resumirSql(texto || "");
      const t0 = Date.now();
      try {
        const res = await orig(sql, ...args);
        if (!["START", "COMMIT", "ROLLBACK", "SET"].includes(tipo)) {
          const accion = tipo.startsWith("SELECT") ? "CONSULTA" : ["INSERT", "UPDATE", "DELETE", "REPLACE"].includes(tipo) ? "MODIFICA" : tipo;
          log.paso(`BD ${esquema}: ${accion} ${tipo} ${tablas.join(", ") || "-"} -> ${filasDe(tipo, res)}`, { ms: Date.now() - t0 });
        }
        return res;
      } catch (e) {
        log.warn(`BD ${esquema}: ${tipo} ${tablas.join(", ") || "-"} falló (${e.code || e.message})`);
        throw e;
      }
    };
  }
  return obj;
}

async function createPool(secrets, servicio) {
  const password = await secrets.obtener(`db-${servicio}`);
  const cfg = {
    user: `fk_${servicio}`,
    password,
    database: `fk_${servicio}`,
    connectionLimit: Number(process.env.DB_POOL || 10),
    dateStrings: true,
    timezone: "Z",
    supportBigNumbers: true,
  };
  if (process.env.DB_SOCKET) cfg.socketPath = process.env.DB_SOCKET;
  else { cfg.host = process.env.DB_HOST || "mysql"; cfg.port = Number(process.env.DB_PORT || 3306); }
  const pool = conLog(mysql.createPool(cfg), `fk_${servicio}`);
  if (log.DETALLE) {
    const getConn = pool.getConnection.bind(pool);
    pool.getConnection = async () => conLog(await getConn(), `fk_${servicio}`);
  }
  log.paso(`BD: pool MySQL de fk_${servicio} con el usuario propio fk_${servicio} (contraseña desde el secreto 'db-${servicio}')`,
    { host: cfg.host || cfg.socketPath, puerto: cfg.port });
  // Modo estricto también en MariaDB/XAMPP (que por defecto no lo trae): datos inválidos = error, nunca truncado silencioso
  pool.on("connection", (c) => c.query("SET SESSION sql_mode = 'STRICT_ALL_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'"));
  return pool;
}

async function tx(pool, fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

module.exports = { createPool, tx };
