// Auth Service — credenciales, emisión/rotación/revocación de tokens y JWKS pública.
process.env.SERVICE_NAME = process.env.SERVICE_NAME || "auth";
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { createApp, finish, listen, h } = require("../../shared/service");
const { createSecretProvider } = require("../../shared/secrets");
const { createPool, tx } = require("../../shared/db");
const { serviceAuth, allowCallers, userContext, requireUser, ISSUER, AUDIENCE, requirePermiso } = require("../../shared/auth");
const { E } = require("../../shared/errors");
const { isEmail, isStr, isUUID, assertObject } = require("../../shared/validate");
const { sha256, tokenAleatorio } = require("../../shared/cifrado");
const { esUsuario, usuarioLibre, claveTemporal } = require("../../shared/usuarios");
const { crearCorreo, html } = require("../../shared/correo");
const log = require("../../shared/log");
const PUBLIC_URL = process.env.PUBLIC_URL || "https://localhost";

const ACCESS_TTL = 15 * 60;            // 15 min
const REFRESH_TTL = 7 * 24 * 3600;     // 7 días
const MAX_INTENTOS = 5;
const BLOQUEO_MIN = 15;
const BCRYPT_COSTO = Number(process.env.BCRYPT_COST || 12);

async function main() {
  const secrets = createSecretProvider();
  const pool = await createPool(secrets, "auth");
  const privatePem = await secrets.obtener("auth-jwt-private-key");
  const privateKey = crypto.createPrivateKey(privatePem);
  const publicJwk = crypto.createPublicKey(privateKey).export({ format: "jwk" });
  const kid = sha256(JSON.stringify(publicJwk)).slice(0, 16);
  const tokens = [
    { caller: "gateway", ref: "gw-auth-token", value: await secrets.obtener("gw-auth-token") },
    { caller: "clients", ref: "clients-auth-token", value: await secrets.obtener("clients-auth-token") },
  ];
  log.info(`Auth Service: clave de firma RS256 cargada (kid ${kid}); solo la clave pública se publica en /.well-known/jwks.json`);

  const HASH_FICTICIO = bcrypt.hashSync(crypto.randomUUID(), BCRYPT_COSTO);
  const app = createApp();

  // JWKS pública (solo clave pública; la privada nunca sale del servicio)
  app.get("/.well-known/jwks.json", (req, res) => res.json({ keys: [{ ...publicJwk, kid, alg: "RS256", use: "sig" }] }));

  // Auth re-verifica el JWT del usuario con su propia clave pública (mismo control que los demás servicios con la JWKS)
  const publicKey = crypto.createPublicKey(privateKey);
  const jwksLocal = { getKey: async (k) => { if (k !== kid) throw E.unauthorized("Token con clave desconocida"); return publicKey; } };
  app.use(serviceAuth(tokens), userContext(jwksLocal));

  // COOKIE_SECURE=off solo en la demo local por HTTP (http://localhost); con HTTPS siempre Secure
  const SECURE = process.env.COOKIE_SECURE === "off" ? "" : " Secure;";
  const cookie = (name, value, maxAge, pathAttr) =>
    `${name}=${value}; Path=${pathAttr}; Max-Age=${maxAge}; HttpOnly;${SECURE} SameSite=Strict`;

  // Permisos del rol guardados en la BD (fk_auth.rol_permisos). Van en el JWT: el gateway autoriza cada ruta con ellos.
  async function permisosDe(conn, rol) {
    const [rows] = await conn.query("SELECT permiso FROM rol_permisos WHERE rol = ? ORDER BY permiso", [rol]);
    return rows.map((r) => r.permiso);
  }
  async function emitirAccess(conn, c) {
    const claims = { rol: c.rol, nombre: c.nombre, usr: c.usuario || undefined, per: await permisosDe(conn, c.rol) };
    if (c.debe_cambiar_clave) claims.cc = 1; // contraseña temporal: el gateway solo deja ver la cuenta y cambiar la clave
    return jwt.sign(claims, privateKey, {
      algorithm: "RS256", keyid: kid, subject: c.cuenta_id, issuer: ISSUER, audience: AUDIENCE, expiresIn: ACCESS_TTL,
    });
  }
  const PROTEGIDOS_ADMIN = ["usuarios.administrar", "roles.administrar"];
  // Correo al trabajador (como ConviData): usuario y contraseña temporal; debe cambiarla al primer ingreso. No bloquea.
  const correo = await crearCorreo(secrets, { refSandbox: "mail-api-key-auth" });
  const avisarCuenta = (c, clave, motivo) => {
    const entrar = `${PUBLIC_URL}/registro.php`;
    const lineas = [`Hola ${c.nombre}.`, motivo, `Usuario: ${c.usuario} (también puedes entrar con ${c.email}).`,
      clave ? `Contraseña temporal: ${clave}` : "La contraseña temporal te la entrega en persona quien creó tu cuenta.",
      "Al entrar el sistema te pedirá cambiarla por una propia (mínimo 10 caracteres)."];
    correo.enviar({ to: c.email, subject: "Tu cuenta en Fukusuke Sushi-Delivery", text: `${lineas.join("\n")}\nEntrar: ${entrar}`,
      html: html("Tu cuenta del personal", lineas, { texto: "Entrar a Fukusuke", url: entrar }) })
      .then((r) => { if (!r.ok) log.warn("correo de cuenta no enviado", { status: r.status }); })
      .catch(() => log.warn("correo de cuenta no enviado"));
  };
  const revocarSesiones = (conn, cuentaId) => conn.query("UPDATE refresh_tokens SET revocado = 1 WHERE cuenta_id = ? AND revocado = 0", [cuentaId]);
  const sesionDTO = (c) => ({ nombre: c.nombre, rol: c.rol, usuario: c.usuario, debeCambiarClave: !!c.debe_cambiar_clave });
  const existeUsuario = async (u) => { const [[x]] = await pool.query("SELECT 1 AS si FROM cuentas WHERE usuario = ?", [u]); return !!x; };
  const esDuplicadoUsuario = (e) => e.code === "ER_DUP_ENTRY" && /uq_cuentas_usuario|'usuario'/.test(e.sqlMessage || e.message || "");
  async function emitirRefresh(conn, cuentaId, familia) {
    const rt = tokenAleatorio(32);
    await conn.query("INSERT INTO refresh_tokens (token_hash, cuenta_id, familia, expira_en) VALUES (?,?,?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND))",
      [sha256(rt), cuentaId, familia, REFRESH_TTL]);
    return rt;
  }
  function setSesion(res, at, rt) {
    res.setHeader("Set-Cookie", [cookie("fk_at", at, ACCESS_TTL, "/"), cookie("fk_rt", rt, REFRESH_TTL, "/api/v1/auth")]);
  }
  const leerCookie = (req, name) => {
    const m = new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(req.headers.cookie || "");
    return m ? m[1] : null;
  };

  // Introspección (solo el gateway): ¿esta sesión es válida y puede usar esta ruta? Antes de enrutar cualquier llamada con
  // sesión, el gateway pregunta aquí. Se verifica la firma RS256 con la clave propia, emisor, audiencia y vencimiento, que la
  // cuenta siga ACTIVA en la BD y los permisos ACTUALES del rol (fk_auth.rol_permisos), así un permiso quitado rige al tiro.
  app.post("/introspect", allowCallers("gateway"), h(async (req, res) => {
    assertObject(req.body);
    const token = typeof req.body.token === "string" ? req.body.token : "";
    const permiso = req.body.permiso ? String(req.body.permiso) : null;
    const ruta = req.body.ruta ? String(req.body.ruta).slice(0, 10) : "-";
    const cid = req.correlationId;
    log.paso(`Validación pedida por el gateway para ${ruta}${permiso ? ` (permiso ${permiso})` : ""}`, { correlationId: cid });
    const noValida = (motivo, codigo = "UNAUTHORIZED", mensaje = "Sesión inválida") => {
      log.warn(`AUTENTICACIÓN [RECHAZADA] ${motivo}`, { ruta, correlationId: cid });
      return res.json({ active: false, motivo, codigo, mensaje });
    };
    let p;
    try {
      p = jwt.verify(token, publicKey, { algorithms: ["RS256"], issuer: ISSUER, audience: AUDIENCE });
    } catch (err) {
      if (err.name === "TokenExpiredError") return noValida("token vencido", "TOKEN_EXPIRED", "Sesión expirada");
      return noValida("firma o formato del token inválido");
    }
    const minutos = Math.max(0, Math.round((p.exp * 1000 - Date.now()) / 60000));
    log.paso(`AUTENTICACIÓN [OK] firma RS256 válida (kid ${kid}), emisor ${ISSUER}, vence en ${minutos} min`, { correlationId: cid });
    const [[c]] = await pool.query("SELECT cuenta_id, usuario, nombre, rol, estado, debe_cambiar_clave FROM cuentas WHERE cuenta_id = ?", [p.sub]);
    if (!c || c.estado !== "ACTIVA") return noValida("la cuenta ya no está activa en la BD");
    const permisos = await permisosDe(pool, c.rol);
    const autorizado = (!permiso || permisos.includes(permiso)) && (!Array.isArray(req.body.roles) || req.body.roles.includes(c.rol));
    if (permiso) {
      if (autorizado) log.info(`AUTORIZACIÓN [CONCEDIDA] usuario=${c.usuario || "-"} rol=${c.rol} tiene el permiso ${permiso} (fk_auth.rol_permisos)`, { ruta, correlationId: cid });
      else log.warn(`AUTORIZACIÓN [DENEGADA] usuario=${c.usuario || "-"} rol=${c.rol} NO tiene el permiso ${permiso}`, { ruta, correlationId: cid });
    } else {
      log.info(`AUTENTICACIÓN [OK] sesión válida usuario=${c.usuario || "-"} rol=${c.rol} (ruta sin permiso especial)`, { ruta, correlationId: cid });
    }
    res.json({ active: true, sub: c.cuenta_id, usuario: c.usuario, nombre: c.nombre, rol: c.rol, permisos, cc: c.debe_cambiar_clave ? 1 : 0, autorizado });
  }));

  // R05 — S05 iniciar sesión con nombre de usuario o correo (campo "usuario"; "email" se acepta por compatibilidad)
  app.post("/login", allowCallers("gateway"), h(async (req, res) => {
    assertObject(req.body);
    const { password } = req.body;
    const id = String(req.body.usuario || req.body.email || "").trim().toLowerCase();
    const porCorreo = id.includes("@");
    if ((porCorreo ? !isEmail(id) : !esUsuario(id)) || !isStr(password, 1, 200)) throw E.unauthorized("Credenciales inválidas");
    const [[c]] = await pool.query(`SELECT * FROM cuentas WHERE ${porCorreo ? "email" : "usuario"} = ?`, [id]);
    // mismo mensaje y costo de cómputo si la cuenta no existe (evita enumeración)
    const hash = c && c.password_hash ? c.password_hash : HASH_FICTICIO;
    if (c && c.bloqueado_hasta && new Date(c.bloqueado_hasta + "Z") > new Date()) throw E.tooMany("Cuenta bloqueada temporalmente. Intenta más tarde.");
    const ok = await bcrypt.compare(password, hash);
    if (!c || !ok || !c.password_hash) {
      if (c) {
        const intentos = c.intentos_fallidos + 1;
        await pool.query("UPDATE cuentas SET intentos_fallidos = ?, bloqueado_hasta = IF(? >= ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE), NULL) WHERE cuenta_id = ?",
          [intentos >= MAX_INTENTOS ? 0 : intentos, intentos, MAX_INTENTOS, BLOQUEO_MIN, c.cuenta_id]);
        if (intentos >= MAX_INTENTOS) throw E.tooMany("Cuenta bloqueada temporalmente. Intenta más tarde.");
      }
      log.warn("LOGIN [RECHAZADO] credenciales inválidas (no se registra qué se escribió)", { correlationId: req.correlationId });
      throw E.unauthorized("Credenciales inválidas");
    }
    log.paso(`LOGIN: contraseña verificada con bcrypt contra el hash guardado en fk_auth.cuentas (usuario=${c.usuario || "-"})`, { correlationId: req.correlationId });
    if (!c.email_verificado) throw E.forbidden("Debes confirmar tu correo antes de ingresar");
    if (c.estado !== "ACTIVA") throw E.forbidden("Cuenta no habilitada");
    const rt = await tx(pool, async (conn) => {
      await conn.query("UPDATE cuentas SET intentos_fallidos = 0, bloqueado_hasta = NULL, ultimo_acceso = UTC_TIMESTAMP() WHERE cuenta_id = ?", [c.cuenta_id]);
      // Sesión única para el personal (como ConviData): entrar en otro equipo cierra la sesión anterior, que ya no se
      // puede renovar (su acceso vence en ≤ 15 min). Los clientes pueden tener la página abierta en varios equipos.
      if (c.rol !== "CLIENTE") await revocarSesiones(conn, c.cuenta_id);
      return emitirRefresh(conn, c.cuenta_id, crypto.randomUUID());
    });
    setSesion(res, await emitirAccess(pool, c), rt);
    log.info(`LOGIN [OK] usuario=${c.usuario || "-"} rol=${c.rol}: sesión emitida (JWT RS256 de 15 min + renovación de 7 días en cookies HttpOnly)`, { correlationId: req.correlationId });
    res.json(sesionDTO(c));
  }));

  // R20 — renovar sesión con rotación; reutilización => revoca toda la familia
  app.post("/refresh", allowCallers("gateway"), h(async (req, res) => {
    const rt = leerCookie(req, "fk_rt");
    if (!rt) throw E.unauthorized("Sin sesión");
    const out = await tx(pool, async (conn) => {
      const [[t]] = await conn.query("SELECT * FROM refresh_tokens WHERE token_hash = ? FOR UPDATE", [sha256(rt)]);
      if (!t) throw E.unauthorized("Sesión inválida");
      if (t.revocado) {
        await conn.query("UPDATE refresh_tokens SET revocado = 1 WHERE familia = ?", [t.familia]);
        return { reuse: true };
      }
      if (new Date(t.expira_en + "Z") < new Date()) throw E.unauthorized("Sesión expirada");
      await conn.query("UPDATE refresh_tokens SET revocado = 1 WHERE token_hash = ?", [t.token_hash]);
      const [[c]] = await conn.query("SELECT * FROM cuentas WHERE cuenta_id = ?", [t.cuenta_id]);
      if (!c || c.estado !== "ACTIVA") throw E.unauthorized("Sesión inválida");
      const nuevo = await emitirRefresh(conn, c.cuenta_id, t.familia);
      return { c, nuevo };
    });
    if (out.reuse) throw E.unauthorized("Sesión revocada por reutilización de token");
    setSesion(res, await emitirAccess(pool, out.c), out.nuevo);
    res.json(sesionDTO(out.c));
  }));

  app.post("/logout", allowCallers("gateway"), h(async (req, res) => {
    const rt = leerCookie(req, "fk_rt");
    if (rt) await pool.query("UPDATE refresh_tokens SET revocado = 1 WHERE token_hash = ?", [sha256(rt)]);
    res.setHeader("Set-Cookie", [cookie("fk_at", "", 0, "/"), cookie("fk_rt", "", 0, "/api/v1/auth")]);
    res.status(204).end();
  }));

  // S33 — cambiar la contraseña propia (obligatorio si es temporal). Revoca las demás sesiones y entrega una nueva.
  app.post("/password", allowCallers("gateway"), requireUser(), h(async (req, res) => {
    assertObject(req.body);
    const { actual, nueva } = req.body;
    if (!isStr(actual, 1, 200)) throw E.badRequest("Ingresa tu contraseña actual");
    const [[c]] = await pool.query("SELECT * FROM cuentas WHERE cuenta_id = ?", [req.user.sub]);
    if (!c || c.estado !== "ACTIVA" || !c.password_hash) throw E.unauthorized("Sesión inválida");
    if (!(await bcrypt.compare(actual, c.password_hash))) throw E.badRequest("La contraseña actual no es correcta", { campos: ["actual"] });
    const bajo = String(nueva || "").toLowerCase();
    if (!isStr(nueva, 10, 200) || nueva === actual || (c.usuario && bajo.includes(c.usuario)) || bajo === c.email)
      throw E.badRequest("La nueva contraseña debe tener al menos 10 caracteres, ser distinta de la actual y no contener tu usuario", { campos: ["nueva"] });
    const hash = await bcrypt.hash(nueva, BCRYPT_COSTO);
    const rt = await tx(pool, async (conn) => {
      await conn.query("UPDATE cuentas SET password_hash = ?, debe_cambiar_clave = 0, clave_cambiada_en = UTC_TIMESTAMP() WHERE cuenta_id = ?", [hash, c.cuenta_id]);
      await revocarSesiones(conn, c.cuenta_id);
      return emitirRefresh(conn, c.cuenta_id, crypto.randomUUID());
    });
    const actualizada = { ...c, debe_cambiar_clave: 0 };
    setSesion(res, await emitirAccess(pool, actualizada), rt);
    res.json(sesionDTO(actualizada));
  }));

  // S34 — mi cuenta: usuario, rol y permisos actuales (desde la BD)
  app.get("/me", allowCallers("gateway"), requireUser(), h(async (req, res) => {
    const [[c]] = await pool.query(`SELECT c.cuenta_id, c.usuario, c.nombre, c.email, c.rol, c.debe_cambiar_clave, c.ultimo_acceso, c.clave_cambiada_en,
      r.nombre AS rol_nombre, r.tipo FROM cuentas c JOIN roles r ON r.rol = c.rol WHERE c.cuenta_id = ?`, [req.user.sub]);
    if (!c) throw E.notFound();
    const [detalle] = await pool.query("SELECT p.permiso, p.descripcion FROM rol_permisos rp JOIN permisos p ON p.permiso = rp.permiso WHERE rp.rol = ? ORDER BY p.permiso", [c.rol]);
    res.json({ cuentaId: c.cuenta_id, usuario: c.usuario, nombre: c.nombre, email: c.email, rol: c.rol, rolNombre: c.rol_nombre, tipo: c.tipo,
      permisos: detalle.map((x) => x.permiso), detallePermisos: detalle, debeCambiarClave: !!c.debe_cambiar_clave,
      ultimoAcceso: c.ultimo_acceso, claveCambiadaEn: c.clave_cambiada_en });
  }));

  // S36 — roles y permisos guardados en la BD (se ven y se editan en el panel: pestaña Roles y permisos)
  app.get("/roles", allowCallers("gateway"), requirePermiso("roles.administrar"), h(async (req, res) => {
    const [roles] = await pool.query("SELECT rol, nombre, tipo, descripcion FROM roles ORDER BY FIELD(tipo, 'CLIENTE', 'TRABAJADOR', 'JEFE'), rol");
    const [permisos] = await pool.query("SELECT permiso, ambito, descripcion FROM permisos ORDER BY FIELD(ambito, 'CLIENTE', 'TODOS', 'PERSONAL'), permiso");
    const [rp] = await pool.query("SELECT rol, permiso FROM rol_permisos");
    const [cuentas] = await pool.query("SELECT rol, COUNT(*) AS n FROM cuentas WHERE estado = 'ACTIVA' GROUP BY rol");
    res.json({
      roles: roles.map((r) => ({ ...r, cuentasActivas: Number((cuentas.find((x) => x.rol === r.rol) || { n: 0 }).n),
        permisos: rp.filter((x) => x.rol === r.rol).map((x) => x.permiso).sort() })),
      permisos,
      // lo que quien consulta puede dar o quitar (solo los permisos que su propio rol tiene en la BD)
      puedoAsignar: await permisosDe(pool, req.user.rol),
      protegidos: { ADMIN: PROTEGIDOS_ADMIN },
    });
  }));

  // S38 — dar o quitar permisos a un rol (ADMIN o jefe con roles.administrar). Reglas: solo se dan o quitan permisos que
  // uno mismo tiene; el rol CLIENTE no recibe permisos del personal (ni el personal los del cliente); el rol ADMIN no
  // pierde usuarios.administrar ni roles.administrar. Rige desde la próxima renovación de sesión (máx. 15 min).
  app.put("/roles/:rol/permisos", allowCallers("gateway"), requirePermiso("roles.administrar"), h(async (req, res) => {
    assertObject(req.body);
    const rol = String(req.params.rol);
    const lista = req.body.permisos;
    if (!Array.isArray(lista) || lista.length > 60 || !lista.every((x) => isStr(x, 3, 40))) throw E.badRequest("permisos debe ser una lista de nombres");
    const nuevos = [...new Set(lista)].sort();
    const out = await tx(pool, async (conn) => {
      const [[r]] = await conn.query("SELECT rol, tipo FROM roles WHERE rol = ?", [rol]);
      if (!r) throw E.notFound("Rol no encontrado");
      const [catalogo] = await conn.query("SELECT permiso, ambito FROM permisos");
      const ambito = Object.fromEntries(catalogo.map((x) => [x.permiso, x.ambito]));
      const desconocidos = nuevos.filter((x) => !ambito[x]);
      if (desconocidos.length) throw E.badRequest("Permiso desconocido", { campos: desconocidos });
      const fuera = nuevos.filter((x) => (r.tipo === "CLIENTE" ? ambito[x] === "PERSONAL" : ambito[x] === "CLIENTE"));
      if (fuera.length) throw E.badRequest(r.tipo === "CLIENTE" ? "Al rol cliente no se le pueden dar permisos del personal" : "Esos permisos son solo para clientes", { campos: fuera });
      const [act] = await conn.query("SELECT permiso FROM rol_permisos WHERE rol = ? FOR UPDATE", [rol]);
      const actuales = act.map((x) => x.permiso);
      const agregar = nuevos.filter((x) => !actuales.includes(x));
      const quitar = actuales.filter((x) => !nuevos.includes(x));
      const propios = await permisosDe(conn, req.user.rol);
      const ajenos = [...agregar, ...quitar].filter((x) => !propios.includes(x));
      if (ajenos.length) throw E.forbidden(`Solo puedes dar o quitar permisos que tú tienes: ${ajenos.join(", ")}`);
      if (rol === "ADMIN" && quitar.some((x) => PROTEGIDOS_ADMIN.includes(x)))
        throw E.conflict("El rol ADMIN no puede perder usuarios.administrar ni roles.administrar (el sistema se quedaría sin quien lo administre)");
      if (quitar.length) await conn.query("DELETE FROM rol_permisos WHERE rol = ? AND permiso IN (?)", [rol, quitar]);
      if (agregar.length) await conn.query("INSERT INTO rol_permisos (rol, permiso) VALUES ?", [agregar.map((x) => [rol, x])]);
      return { rol, permisos: nuevos, agregados: agregar, quitados: quitar };
    });
    res.json(out);
  }));

  // ---- Contratos internos (solo clients) ----
  app.post("/internal/accounts", allowCallers("clients"), h(async (req, res) => {
    assertObject(req.body);
    const { email, password, nombre } = req.body;
    const usuarioPedido = req.body.usuario ? String(req.body.usuario).trim().toLowerCase() : null;
    if (!isEmail(email) || !isStr(nombre, 2, 120)) throw E.badRequest("Datos de cuenta inválidos");
    if (usuarioPedido !== null && !esUsuario(usuarioPedido)) throw E.badRequest("Nombre de usuario inválido (3 a 30: letras minúsculas, números, punto, guion o guion bajo)", { campos: ["usuario"] });
    if (password !== null && password !== undefined && !isStr(password, 10, 200)) throw E.badRequest("Contraseña inválida");
    const cuentaId = crypto.randomUUID();
    const passwordHash = password ? await bcrypt.hash(password, BCRYPT_COSTO) : null;
    const usuario = usuarioPedido || await usuarioLibre(email, existeUsuario);
    try {
      await pool.query("INSERT INTO cuentas (cuenta_id, email, usuario, nombre, password_hash, rol) VALUES (?,?,?,?,?, 'CLIENTE')",
        [cuentaId, email.toLowerCase(), usuario, nombre.trim(), passwordHash]);
    } catch (e) {
      if (esDuplicadoUsuario(e)) throw E.conflict("Ese nombre de usuario ya está en uso", "USUARIO_EN_USO");
      if (e.code === "ER_DUP_ENTRY") throw E.conflict("Cuenta ya registrada");
      throw e;
    }
    res.status(201).json({ cuentaId, usuario });
  }));

  app.delete("/internal/accounts/:id", allowCallers("clients"), h(async (req, res) => {
    if (!isUUID(req.params.id)) throw E.badRequest();
    await pool.query("DELETE FROM cuentas WHERE cuenta_id = ? AND email_verificado = 0", [req.params.id]);
    res.status(204).end();
  }));

  app.post("/internal/accounts/:id/verify", allowCallers("clients"), h(async (req, res) => {
    if (!isUUID(req.params.id)) throw E.badRequest();
    const password = req.body && req.body.password;
    const [[c]] = await pool.query("SELECT cuenta_id, password_hash FROM cuentas WHERE cuenta_id = ?", [req.params.id]);
    if (!c) throw E.notFound();
    if (!c.password_hash && !isStr(password, 10, 200)) throw E.badRequest("Debes definir una contraseña de al menos 10 caracteres");
    const nuevoHash = !c.password_hash ? await bcrypt.hash(password, BCRYPT_COSTO) : c.password_hash;
    await pool.query("UPDATE cuentas SET email_verificado = 1, estado = 'ACTIVA', password_hash = ? WHERE cuenta_id = ?", [nuevoHash, c.cuenta_id]);
    res.json({ estado: "ACTIVO" });
  }));

  // ---- CU2 Mantenedor de usuarios del personal (S27–S29 y S35, solo ADMIN) ----
  const ROLES_PERSONAL = ["ADMIN", "DESPACHO", "DUENO"];
  // Anti-escalamiento (misma regla que los privilegios): solo se crean, cambian o restablecen cuentas de roles cuyos permisos
  // uno mismo tiene. Así un jefe con usuarios.administrar no puede crearse una cuenta ADMIN ni tomar la de un administrador.
  async function rolesGestionables(conn, rolPropio) {
    const [rows] = await conn.query("SELECT rol, permiso FROM rol_permisos WHERE rol IN (?)", [ROLES_PERSONAL]);
    const propios = new Set(rows.filter((x) => x.rol === rolPropio).map((x) => x.permiso));
    return ROLES_PERSONAL.filter((rol) => rows.filter((x) => x.rol === rol).every((x) => propios.has(x.permiso)));
  }
  async function exigirGestionable(conn, user, ...roles) {
    const ok = await rolesGestionables(conn, user.rol);
    const no = [...new Set(roles)].filter((r) => !ok.includes(r));
    if (no.length) throw E.forbidden(`Solo puedes crear o administrar cuentas de roles cuyos permisos tú también tienes (no: ${no.join(", ")})`);
  }
  const usuarioDTO = (c) => ({ cuentaId: c.cuenta_id, usuario: c.usuario, nombre: c.nombre, email: c.email, rol: c.rol, estado: c.estado,
    debeCambiarClave: !!c.debe_cambiar_clave, ultimoAcceso: c.ultimo_acceso, creadoEn: c.creado_en });

  // S27 — listar usuarios del personal (nunca devuelve hashes)
  app.get("/users", allowCallers("gateway"), requirePermiso("usuarios.administrar"), h(async (req, res) => {
    const [rows] = await pool.query("SELECT cuenta_id, usuario, nombre, email, rol, estado, debe_cambiar_clave, ultimo_acceso, creado_en FROM cuentas WHERE rol IN ('ADMIN','DESPACHO','DUENO') ORDER BY rol, nombre");
    res.json({ items: rows.map(usuarioDTO), rolesGestionables: await rolesGestionables(pool, req.user.rol) });
  }));

  // S28 — crear usuario del personal con nombre de usuario y contraseña TEMPORAL (como ConviData): si el administrador no
  // escribe una, se genera y se muestra una sola vez; en el primer ingreso el usuario debe cambiarla.
  app.post("/users", allowCallers("gateway"), requirePermiso("usuarios.administrar"), h(async (req, res) => {
    assertObject(req.body);
    const { nombre, email, rol, password } = req.body;
    const usuarioPedido = req.body.usuario ? String(req.body.usuario).trim().toLowerCase() : null;
    const err = [];
    if (!isStr(nombre, 2, 120)) err.push("nombre");
    if (!isEmail(email)) err.push("email");
    if (!ROLES_PERSONAL.includes(rol)) err.push("rol");
    if (usuarioPedido !== null && !esUsuario(usuarioPedido)) err.push("usuario");
    if (password !== undefined && password !== null && password !== "" && !isStr(password, 10, 200)) err.push("password");
    if (err.length) throw E.badRequest("Datos de usuario inválidos", { campos: err });
    await exigirGestionable(pool, req.user, rol);
    const generada = !password;
    const clave = generada ? claveTemporal() : password;
    const cuentaId = crypto.randomUUID();
    const usuario = usuarioPedido || await usuarioLibre(email, existeUsuario);
    try {
      await pool.query("INSERT INTO cuentas (cuenta_id, email, usuario, nombre, password_hash, rol, email_verificado, estado, debe_cambiar_clave) VALUES (?,?,?,?,?,?,1,'ACTIVA',1)",
        [cuentaId, email.toLowerCase(), usuario, nombre.trim(), await bcrypt.hash(clave, BCRYPT_COSTO), rol]);
    } catch (e) {
      if (esDuplicadoUsuario(e)) throw E.conflict("Ese nombre de usuario ya está en uso", "USUARIO_EN_USO");
      if (e.code === "ER_DUP_ENTRY") throw E.conflict("Ya existe una cuenta con ese correo");
      throw e;
    }
    const [[c]] = await pool.query("SELECT * FROM cuentas WHERE cuenta_id = ?", [cuentaId]);
    avisarCuenta(c, generada ? clave : null, "Se creó tu cuenta del personal en Fukusuke Sushi-Delivery.");
    res.status(201).json({ ...usuarioDTO(c), ...(generada ? { claveTemporal: clave } : {}) });
  }));

  // S35 — restablecer la contraseña de un usuario del personal: nueva clave temporal (se muestra una vez), desbloquea la
  // cuenta, cierra sus sesiones y le exige cambiarla al entrar.
  app.post("/users/:id/reset-password", allowCallers("gateway"), requirePermiso("usuarios.administrar"), h(async (req, res) => {
    if (!isUUID(req.params.id)) throw E.badRequest("id inválido");
    if (req.params.id === req.user.sub) throw E.conflict("Para tu propia cuenta usa Cambiar contraseña");
    const clave = claveTemporal();
    const hash = await bcrypt.hash(clave, BCRYPT_COSTO);
    const c = await tx(pool, async (conn) => {
      const [[x]] = await conn.query("SELECT * FROM cuentas WHERE cuenta_id = ? AND rol IN ('ADMIN','DESPACHO','DUENO') FOR UPDATE", [req.params.id]);
      if (!x) throw E.notFound("Usuario no encontrado");
      await exigirGestionable(conn, req.user, x.rol);
      await conn.query("UPDATE cuentas SET password_hash = ?, debe_cambiar_clave = 1, intentos_fallidos = 0, bloqueado_hasta = NULL WHERE cuenta_id = ?", [hash, x.cuenta_id]);
      await revocarSesiones(conn, x.cuenta_id);
      return x;
    });
    avisarCuenta(c, clave, "Se restableció tu contraseña (tu cuenta quedó desbloqueada y se cerraron tus sesiones).");
    res.json({ cuentaId: c.cuenta_id, usuario: c.usuario, claveTemporal: clave, debeCambiarClave: true });
  }));

  // S29 — cambiar rol o habilitar/deshabilitar; deshabilitar revoca todas las sesiones de esa cuenta
  app.patch("/users/:id", allowCallers("gateway"), requirePermiso("usuarios.administrar"), h(async (req, res) => {
    if (!isUUID(req.params.id)) throw E.badRequest("id inválido");
    assertObject(req.body);
    const { rol, estado } = req.body;
    if (rol === undefined && estado === undefined) throw E.badRequest("Indica rol o estado");
    if (rol !== undefined && !ROLES_PERSONAL.includes(rol)) throw E.badRequest("Rol inválido");
    if (estado !== undefined && !["ACTIVA", "BLOQUEADA"].includes(estado)) throw E.badRequest("Estado inválido");
    if (req.params.id === req.user.sub) throw E.conflict("No puedes cambiar el rol ni deshabilitar tu propia cuenta");
    const out = await tx(pool, async (conn) => {
      const [[c]] = await conn.query("SELECT * FROM cuentas WHERE cuenta_id = ? AND rol IN ('ADMIN','DESPACHO','DUENO') FOR UPDATE", [req.params.id]);
      if (!c) throw E.notFound("Usuario no encontrado");
      const nuevoRol = rol || c.rol;
      const nuevoEstado = estado || c.estado;
      await exigirGestionable(conn, req.user, c.rol, nuevoRol);
      if (c.rol === "ADMIN" && (nuevoRol !== "ADMIN" || nuevoEstado !== "ACTIVA")) {
        const [[{ n }]] = await conn.query("SELECT COUNT(*) AS n FROM cuentas WHERE rol = 'ADMIN' AND estado = 'ACTIVA' AND cuenta_id <> ?", [c.cuenta_id]);
        if (n === 0) throw E.conflict("Debe quedar al menos un administrador activo");
      }
      await conn.query("UPDATE cuentas SET rol = ?, estado = ? WHERE cuenta_id = ?", [nuevoRol, nuevoEstado, c.cuenta_id]);
      if (nuevoEstado !== "ACTIVA" || nuevoRol !== c.rol) await revocarSesiones(conn, c.cuenta_id);
      return { ...c, rol: nuevoRol, estado: nuevoEstado };
    });
    res.json(usuarioDTO(out));
  }));

  // ---- Contratos internos para CU3 (solo clients) ----
  // Estado de varias cuentas de cliente (para el listado del mantenedor)
  app.get("/internal/accounts", allowCallers("clients"), h(async (req, res) => {
    const ids = String(req.query.ids || "").split(",").filter(Boolean);
    if (!ids.length || ids.length > 100 || !ids.every(isUUID)) throw E.badRequest("ids inválidos");
    const [rows] = await pool.query("SELECT cuenta_id, estado, email_verificado FROM cuentas WHERE rol = 'CLIENTE' AND cuenta_id IN (?)", [ids]);
    res.json(rows.map((r) => ({ cuentaId: r.cuenta_id, estado: r.estado, emailVerificado: !!r.email_verificado })));
  }));

  // Habilitar/deshabilitar o renombrar una cuenta de cliente; deshabilitar revoca sus sesiones
  app.patch("/internal/accounts/:id", allowCallers("clients"), h(async (req, res) => {
    if (!isUUID(req.params.id)) throw E.badRequest();
    assertObject(req.body);
    const { estado, nombre } = req.body;
    if (estado !== undefined && !["ACTIVA", "BLOQUEADA"].includes(estado)) throw E.badRequest("Estado inválido");
    if (nombre !== undefined && !isStr(nombre, 2, 120)) throw E.badRequest("Nombre inválido");
    const out = await tx(pool, async (conn) => {
      const [[c]] = await conn.query("SELECT * FROM cuentas WHERE cuenta_id = ? AND rol = 'CLIENTE' FOR UPDATE", [req.params.id]);
      if (!c) throw E.notFound();
      // reactivar una cuenta que nunca confirmó su correo la deja PENDIENTE (RF11 se mantiene)
      const nuevoEstado = estado === undefined ? c.estado : estado === "ACTIVA" && !c.email_verificado ? "PENDIENTE" : estado;
      await conn.query("UPDATE cuentas SET estado = ?, nombre = ? WHERE cuenta_id = ?", [nuevoEstado, nombre ? nombre.trim() : c.nombre, c.cuenta_id]);
      if (nuevoEstado !== "ACTIVA") await revocarSesiones(conn, c.cuenta_id);
      return nuevoEstado;
    });
    res.json({ cuentaId: req.params.id, estado: out });
  }));

  // Anonimizar la cuenta de un cliente que pidió eliminar sus datos (S25): sin correo real, sin contraseña, sin sesiones
  app.post("/internal/accounts/:id/anonimizar", allowCallers("clients"), h(async (req, res) => {
    if (!isUUID(req.params.id)) throw E.badRequest();
    await tx(pool, async (conn) => {
      const [[c]] = await conn.query("SELECT cuenta_id FROM cuentas WHERE cuenta_id = ? AND rol = 'CLIENTE' FOR UPDATE", [req.params.id]);
      if (!c) throw E.notFound();
      await conn.query("UPDATE cuentas SET email = ?, nombre = 'Cliente eliminado', password_hash = NULL, estado = 'BLOQUEADA' WHERE cuenta_id = ?",
        [`eliminado-${c.cuenta_id}@fukusuke.invalid`, c.cuenta_id]);
      await revocarSesiones(conn, c.cuenta_id);
    });
    res.status(204).end();
  }));

  finish(app);
  listen(app, Number(process.env.PORT || 8086));
}

main().catch((e) => { console.error(e); process.exit(1); });
