// clients — registro, perfil, direcciones (cifradas), verificación de correo (RF11) y contacto.
process.env.SERVICE_NAME = process.env.SERVICE_NAME || "clients";
const crypto = require("crypto");
const { createApp, finish, listen, h } = require("../../shared/service");
const { createSecretProvider } = require("../../shared/secrets");
const { createPool, tx } = require("../../shared/db");
const { serviceAuth, allowCallers, createJwks, userContext, requirePermiso, tienePermiso } = require("../../shared/auth");
const { callService } = require("../../shared/http");
const { E } = require("../../shared/errors");
const log = require("../../shared/log");
const V = require("../../shared/validate");
const { crearCifrador, sha256, tokenAleatorio } = require("../../shared/cifrado");
const { esUsuario } = require("../../shared/usuarios");
const { crearCorreo, html } = require("../../shared/correo");

const SEXOS = ["F", "M", "X"];
const AUTH = process.env.AUTH_URL || "http://auth:8086";
const PUBLIC_URL = process.env.PUBLIC_URL || "https://localhost";

async function main() {
  const secrets = createSecretProvider();
  const pool = await createPool(secrets, "clients");
  const jwks = createJwks(AUTH);
  const cif = crearCifrador(await secrets.obtener("rut-encryption-key"));
  const clientsAuthToken = secrets.porReferencia("clients-auth-token"); // se resuelve en cada llamada (rotación)
  await clientsAuthToken();
  const correo = await crearCorreo(secrets, { refSandbox: "mail-api-key-clients" });
  const tokens = [
    { caller: "gateway", ref: "gw-clients-token", value: await secrets.obtener("gw-clients-token") },
    { caller: "orders", ref: "orders-clients-token", value: await secrets.obtener("orders-clients-token") },
    { caller: "payments", ref: "payments-clients-token", value: await secrets.obtener("payments-clients-token") },
  ];

  // Envío de correo con reintentos (si el proveedor falla el registro no se pierde). Proveedor: Resend o sandbox.
  async function encolarCorreo(destinatario, asunto, texto, cuerpoHtml) {
    const id = crypto.randomUUID();
    await pool.query("INSERT INTO correos_pendientes (correo_id, destinatario, asunto, cuerpo) VALUES (?,?,?,?)",
      [id, destinatario, asunto, JSON.stringify({ texto, html: cuerpoHtml || null })]);
    enviarPendientes().catch(() => {});
  }
  const leerCuerpo = (c) => { try { const x = JSON.parse(c); return { text: x.texto, html: x.html || undefined }; } catch { return { text: c }; } };
  async function enviarPendientes() {
    const [rows] = await pool.query("SELECT * FROM correos_pendientes WHERE enviado = 0 AND intentos < 3 ORDER BY creado_en LIMIT 20");
    for (const c of rows) {
      try {
        const r = await correo.enviar({ to: c.destinatario, subject: c.asunto, ...leerCuerpo(c.cuerpo) });
        if (r.status === 422) { await pool.query("UPDATE correos_pendientes SET intentos = 3 WHERE correo_id = ?", [c.correo_id]); continue; }
        if (!r.ok) throw new Error(`mail ${r.status}`);
        await pool.query("UPDATE correos_pendientes SET enviado = 1, cuerpo = '[enviado]' WHERE correo_id = ?", [c.correo_id]);
      } catch (e) {
        await pool.query("UPDATE correos_pendientes SET intentos = intentos + 1 WHERE correo_id = ?", [c.correo_id]);
        log.warn("correo no enviado, se reintentará", { correoId: c.correo_id });
      }
    }
  }
  setInterval(() => enviarPendientes().catch(() => {}), Number(process.env.MAIL_RETRY_MS || 30000)).unref();

  // Retención: mensajes de contacto 12 meses; tokens de verificación usados o vencidos se eliminan
  const retencion = () => Promise.all([
    pool.query("DELETE FROM mensajes_contacto WHERE recibido_en < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 12 MONTH)"),
    pool.query("DELETE FROM tokens_verificacion WHERE usado = 1 OR expira_en < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 DAY)"),
  ]).catch(() => {});
  retencion();
  setInterval(retencion, 24 * 3600 * 1000).unref();

  const app = createApp();
  app.use(serviceAuth(tokens), userContext(jwks));

  function validarRegistro(b, esPresencial) {
    V.assertObject(b);
    const err = [];
    if (!V.runValido(b.run)) err.push("run");
    if (!V.isStr(b.nombre, 2, 120)) err.push("nombre");
    if (!V.isEmail(b.email)) err.push("email");
    if (!esPresencial && !V.isStr(b.password, 10, 200)) err.push("password");
    if (b.usuario !== undefined && b.usuario !== null && b.usuario !== "" && !esUsuario(String(b.usuario).trim().toLowerCase())) err.push("usuario");
    if (!V.isStr(b.telefono, 8, 20) || !/^\+?[\d\s]{8,20}$/.test(b.telefono)) err.push("telefono");
    if (!V.isDate(b.fechaNacimiento)) err.push("fechaNacimiento");
    if (!SEXOS.includes(b.sexo)) err.push("sexo");
    const d = b.direccion || {};
    if (!V.isStr(d.calle, 2, 120) || !V.isStr(String(d.numero || ""), 1, 20) || !V.isStr(d.comuna, 2, 60) || !V.isStr(d.provincia, 2, 60) || !V.isStr(d.region, 2, 60)) err.push("direccion");
    if (err.length) throw E.badRequest("Datos de registro inválidos", { campos: err });
  }

  // S03 — registro (anónimo) o registro presencial (ADMIN, sin contraseña)
  app.post("/clients", allowCallers("gateway"), h(async (req, res) => {
    if (req.user && !tienePermiso(req.user, "clientes.administrar")) throw E.forbidden("Ya tienes una cuenta");
    const presencial = tienePermiso(req.user, "clientes.administrar");
    const b = req.body;
    validarRegistro(b, presencial);
    const runNorm = V.normalizarRun(b.run);
    const runHash = cif.hash(runNorm);
    const [[dup]] = await pool.query("SELECT 1 FROM clientes WHERE run_hash = ?", [runHash]);
    if (dup) throw E.conflict("No fue posible registrar con esos datos");

    const r = await callService(`${AUTH}/internal/accounts`, { method: "POST", token: clientsAuthToken, correlationId: req.correlationId,
      body: { email: b.email, nombre: b.nombre, usuario: b.usuario ? String(b.usuario).trim().toLowerCase() : undefined, password: presencial ? null : b.password } });
    // el nombre de usuario es público (se elige al registrarse), así que avisar que está tomado no revela datos personales
    if (r.status === 409 && r.body && r.body.error && r.body.error.code === "USUARIO_EN_USO") throw E.conflict("Ese nombre de usuario ya está en uso, elige otro", "USUARIO_EN_USO");
    if (r.status === 409) throw E.conflict("No fue posible registrar con esos datos");
    if (r.status !== 201) throw E.unavailable("No fue posible crear la cuenta");
    const cuentaId = r.body.cuentaId;
    const token = tokenAleatorio(32);
    try {
      await tx(pool, async (conn) => {
        await conn.query(`INSERT INTO clientes (cliente_id, cuenta_id, run_cifrado, run_hash, nombre, email, telefono_cifrado, fecha_nac_cifrada, sexo_cifrado)
          VALUES (?,?,?,?,?,?,?,?,?)`, [cuentaId, cuentaId, cif.cifrar(runNorm), runHash, b.nombre.trim(), b.email.toLowerCase(),
          cif.cifrar(b.telefono), cif.cifrar(b.fechaNacimiento), cif.cifrar(b.sexo)]);
        const d = b.direccion;
        await conn.query(`INSERT INTO direcciones (direccion_id, cliente_id, calle_cifrada, numero_cifrado, comuna, provincia, region) VALUES (?,?,?,?,?,?,?)`,
          [crypto.randomUUID(), cuentaId, cif.cifrar(d.calle.trim()), cif.cifrar(String(d.numero).trim()), d.comuna.trim(), d.provincia.trim(), d.region.trim()]);
        await conn.query("INSERT INTO tokens_verificacion (token_hash, cuenta_id, expira_en, requiere_password) VALUES (?,?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 24 HOUR), ?)",
          [sha256(token), cuentaId, presencial ? 1 : 0]);
      });
    } catch (e) {
      // compensación: se elimina la cuenta recién creada en Auth
      await callService(`${AUTH}/internal/accounts/${cuentaId}`, { method: "DELETE", token: clientsAuthToken }).catch(() => {});
      if (e.code === "ER_DUP_ENTRY") throw E.conflict("No fue posible registrar con esos datos");
      throw e;
    }
    const enlace = `${PUBLIC_URL}/registro.php?verificar=${token}`;
    const usuario = r.body.usuario;
    await encolarCorreo(b.email, "Confirma tu correo — Fukusuke Sushi-Delivery",
      `Hola ${b.nombre}. Para activar tu cuenta abre este enlace (vence en 24 horas): ${enlace}\nTu usuario para entrar es: ${usuario} (también puedes usar tu correo).`,
      html("Confirma tu correo", [`Hola ${b.nombre}, gracias por registrarte en Fukusuke.`, "Para activar tu cuenta presiona el botón (el enlace vence en 24 horas).",
        `Tu usuario para entrar es: ${usuario} (también puedes usar tu correo).`, "Si no creaste esta cuenta, ignora este correo."], { texto: "Activar mi cuenta", url: enlace }));
    // entregaCorreo: "resend" = va al correo real; "sandbox" = bandeja de prueba local (no hay API key de Resend)
    res.status(201).json({ clienteId: cuentaId, email: b.email.toLowerCase(), usuario, estado: "PENDIENTE_VERIFICACION", entregaCorreo: correo.proveedor });
  }));

  // S04 — confirmar correo con token de un solo uso
  app.post("/email-verification", allowCallers("gateway"), h(async (req, res) => {
    V.assertObject(req.body);
    const { token, password } = req.body;
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]{40,60}$/.test(token)) throw E.badRequest("Token mal formado");
    const fila = await tx(pool, async (conn) => {
      const [[t]] = await conn.query("SELECT * FROM tokens_verificacion WHERE token_hash = ? FOR UPDATE", [sha256(token)]);
      if (!t || t.usado || new Date(t.expira_en + "Z") < new Date()) throw E.gone("El enlace venció o ya fue utilizado");
      if (t.requiere_password && !V.isStr(password, 10, 200)) throw E.badRequest("Debes definir una contraseña de al menos 10 caracteres");
      const r = await callService(`${AUTH}/internal/accounts/${t.cuenta_id}/verify`, { method: "POST", token: clientsAuthToken,
        body: t.requiere_password ? { password } : {} });
      if (r.status !== 200) throw E.unavailable("No fue posible activar la cuenta");
      await conn.query("UPDATE tokens_verificacion SET usado = 1 WHERE token_hash = ?", [t.token_hash]);
      return t;
    });
    res.json({ estado: "ACTIVO", cuentaId: fila.cuenta_id });
  }));

  // S20 — perfil propio (RUN enmascarado) y direcciones para elegir entrega
  app.get("/clients/me", allowCallers("gateway"), requirePermiso("perfil.ver"), h(async (req, res) => {
    const [[c]] = await pool.query("SELECT * FROM clientes WHERE cliente_id = ?", [req.user.sub]);
    if (!c) throw E.notFound();
    const [dirs] = await pool.query("SELECT * FROM direcciones WHERE cliente_id = ? ORDER BY creado_en", [c.cliente_id]);
    res.json({
      nombre: c.nombre, email: c.email, run: V.enmascararRun(cif.descifrar(c.run_cifrado)),
      direcciones: dirs.map((d) => ({ direccionId: d.direccion_id, calle: cif.descifrar(d.calle_cifrada), numero: cif.descifrar(d.numero_cifrado), comuna: d.comuna })),
    });
  }));

  // ---- CU3 Mantenedor de clientes (S22–S26, solo ADMIN) ----
  const ESTADO_CLIENTE = { ACTIVA: "ACTIVO", BLOQUEADA: "INACTIVO", PENDIENTE: "PENDIENTE_VERIFICACION" };
  async function estadosDeCuentas(ids, correlationId) {
    const m = new Map();
    if (!ids.length) return m;
    try {
      const r = await callService(`${AUTH}/internal/accounts?ids=${ids.join(",")}`, { token: clientsAuthToken, correlationId, timeoutMs: 2000 });
      if (r.status === 200) r.body.forEach((a) => m.set(a.cuentaId, ESTADO_CLIENTE[a.estado] || a.estado));
    } catch { /* Auth no responde: el listado se entrega con estado DESCONOCIDO */ }
    return m;
  }
  const direccionPrincipal = async (conn, clienteId) =>
    (await conn.query("SELECT * FROM direcciones WHERE cliente_id = ? ORDER BY creado_en LIMIT 1", [clienteId]))[0][0];
  async function clienteVigente(conn, id, bloquear = false) {
    const [[c]] = await conn.query(`SELECT * FROM clientes WHERE cliente_id = ? AND eliminado_en IS NULL${bloquear ? " FOR UPDATE" : ""}`, [id]);
    if (!c) throw E.notFound("Cliente no encontrado");
    return c;
  }

  // S22 — listar y buscar clientes (por nombre, correo o RUN exacto). Sin teléfono, nacimiento ni sexo; RUN enmascarado.
  app.get("/clients", allowCallers("gateway"), requirePermiso("clientes.ver"), h(async (req, res) => {
    const q = String(req.query.q || "").trim();
    const page = req.query.page === undefined ? 1 : Number(req.query.page);
    const size = req.query.size === undefined ? 20 : Number(req.query.size);
    if (q.length > 60 || !Number.isInteger(page) || page < 1 || !Number.isInteger(size) || size < 1 || size > 50) throw E.badRequest("Filtros o paginación inválidos");
    let where = "c.eliminado_en IS NULL";
    const params = [];
    if (q && V.runValido(q)) { where += " AND c.run_hash = ?"; params.push(cif.hash(V.normalizarRun(q))); }
    else if (q) { const like = `%${q.replace(/[\\%_]/g, (x) => "\\" + x)}%`; where += " AND (c.nombre LIKE ? OR c.email LIKE ?)"; params.push(like, like.toLowerCase()); }
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM clientes c WHERE ${where}`, params);
    const [rows] = await pool.query(`SELECT c.*, (SELECT d.comuna FROM direcciones d WHERE d.cliente_id = c.cliente_id ORDER BY d.creado_en LIMIT 1) AS comuna
      FROM clientes c WHERE ${where} ORDER BY c.creado_en DESC, c.nombre LIMIT ? OFFSET ?`, [...params, size, (page - 1) * size]);
    const estados = await estadosDeCuentas(rows.map((c) => c.cuenta_id), req.correlationId);
    res.json({
      items: rows.map((c) => ({ clienteId: c.cliente_id, nombre: c.nombre, email: c.email, run: V.enmascararRun(cif.descifrar(c.run_cifrado)),
        comuna: c.comuna, estado: estados.get(c.cuenta_id) || "DESCONOCIDO", creadoEn: c.creado_en })),
      page, size, total,
    });
  }));

  // S23 — ficha editable de un cliente (ADMIN): incluye teléfono y dirección principal para el formulario del mantenedor
  app.get("/clients/:id", allowCallers("gateway"), requirePermiso("clientes.ver"), h(async (req, res) => {
    const id = V.requireUUID(req.params.id, "clienteId");
    const c = await clienteVigente(pool, id);
    const d = await direccionPrincipal(pool, id);
    const estados = await estadosDeCuentas([c.cuenta_id], req.correlationId);
    res.json({ clienteId: c.cliente_id, nombre: c.nombre, email: c.email, run: V.enmascararRun(cif.descifrar(c.run_cifrado)),
      telefono: cif.descifrar(c.telefono_cifrado), estado: estados.get(c.cuenta_id) || "DESCONOCIDO",
      direccion: d ? { calle: cif.descifrar(d.calle_cifrada), numero: cif.descifrar(d.numero_cifrado), comuna: d.comuna, provincia: d.provincia, region: d.region } : null });
  }));

  // S24 — reemplazar los datos editables (nombre, teléfono y dirección principal). RUN y correo identifican al cliente y no se cambian aquí.
  app.put("/clients/:id", allowCallers("gateway"), requirePermiso("clientes.administrar"), h(async (req, res) => {
    const id = V.requireUUID(req.params.id, "clienteId");
    const b = req.body;
    V.assertObject(b);
    const d = b.direccion || {};
    const err = [];
    if (!V.isStr(b.nombre, 2, 120)) err.push("nombre");
    if (!V.isStr(b.telefono, 8, 20) || !/^\+?[\d\s]{8,20}$/.test(b.telefono)) err.push("telefono");
    if (!V.isStr(d.calle, 2, 120) || !V.isStr(String(d.numero || ""), 1, 20) || !V.isStr(d.comuna, 2, 60) || !V.isStr(d.provincia, 2, 60) || !V.isStr(d.region, 2, 60)) err.push("direccion");
    if (err.length) throw E.badRequest("Datos inválidos", { campos: err });
    await tx(pool, async (conn) => {
      const c = await clienteVigente(conn, id, true);
      await conn.query("UPDATE clientes SET nombre = ?, telefono_cifrado = ? WHERE cliente_id = ?", [b.nombre.trim(), cif.cifrar(b.telefono.trim()), c.cliente_id]);
      const dp = await direccionPrincipal(conn, c.cliente_id);
      if (dp) await conn.query("UPDATE direcciones SET calle_cifrada = ?, numero_cifrado = ?, comuna = ?, provincia = ?, region = ? WHERE direccion_id = ?",
        [cif.cifrar(d.calle.trim()), cif.cifrar(String(d.numero).trim()), d.comuna.trim(), d.provincia.trim(), d.region.trim(), dp.direccion_id]);
    });
    // el nombre de la cuenta (el que muestra la sesión) lo administra Auth
    await callService(`${AUTH}/internal/accounts/${id}`, { method: "PATCH", token: clientsAuthToken, correlationId: req.correlationId, body: { nombre: b.nombre.trim() } }).catch(() => {});
    res.json({ clienteId: id, nombre: b.nombre.trim(), direccion: { calle: d.calle.trim(), numero: String(d.numero).trim(), comuna: d.comuna.trim(), provincia: d.provincia.trim(), region: d.region.trim() } });
  }));

  // S25 — habilitar o deshabilitar al cliente (Auth es la autoridad de la cuenta; deshabilitar revoca sus sesiones)
  app.patch("/clients/:id/estado", allowCallers("gateway"), requirePermiso("clientes.administrar"), h(async (req, res) => {
    const id = V.requireUUID(req.params.id, "clienteId");
    V.assertObject(req.body);
    const destino = { ACTIVO: "ACTIVA", INACTIVO: "BLOQUEADA" }[req.body.estado];
    if (!destino) throw E.badRequest("estado debe ser ACTIVO o INACTIVO");
    await clienteVigente(pool, id);
    const r = await callService(`${AUTH}/internal/accounts/${id}`, { method: "PATCH", token: clientsAuthToken, correlationId: req.correlationId, body: { estado: destino } });
    if (r.status !== 200) throw E.unavailable("No fue posible actualizar la cuenta");
    res.json({ clienteId: id, estado: ESTADO_CLIENTE[r.body.estado] || r.body.estado });
  }));

  // S26 — eliminar los datos personales a solicitud del titular (anonimización): se borran RUN, teléfono, nacimiento, sexo y direcciones;
  // el registro queda como "Cliente eliminado" para conservar pedidos y boletas (historial y obligación tributaria).
  app.delete("/clients/:id", allowCallers("gateway"), requirePermiso("clientes.administrar"), h(async (req, res) => {
    const id = V.requireUUID(req.params.id, "clienteId");
    await clienteVigente(pool, id);
    // primero Auth: si no responde, no se borra nada y el ADMIN puede reintentar
    const r = await callService(`${AUTH}/internal/accounts/${id}/anonimizar`, { method: "POST", token: clientsAuthToken, correlationId: req.correlationId, body: {} });
    if (r.status !== 204) throw E.unavailable("No fue posible eliminar la cuenta");
    await tx(pool, async (conn) => {
      await clienteVigente(conn, id, true);
      const vacio = cif.cifrar("");
      await conn.query(`UPDATE clientes SET nombre = 'Cliente eliminado', email = ?, run_cifrado = ?, run_hash = ?, telefono_cifrado = ?, fecha_nac_cifrada = ?,
        sexo_cifrado = ?, eliminado_en = UTC_TIMESTAMP() WHERE cliente_id = ?`, [`eliminado-${id}@fukusuke.invalid`, vacio, sha256(`eliminado:${id}`), vacio, vacio, vacio, id]);
      await conn.query("DELETE FROM direcciones WHERE cliente_id = ?", [id]);
      await conn.query("DELETE FROM tokens_verificacion WHERE cuenta_id = ?", [id]);
    });
    log.info("datos de cliente eliminados", { clienteId: id, por: req.user.sub });
    res.status(204).end();
  }));

  // S14 — contacto
  app.post("/contact", allowCallers("gateway"), h(async (req, res) => {
    V.assertObject(req.body);
    const { nombre, email, asunto, mensaje } = req.body;
    if (!V.isStr(nombre, 2, 120) || !V.isEmail(email) || !V.isStr(asunto, 2, 120) || !V.isStr(mensaje, 2, 1000)) throw E.badRequest("Revisa los campos del formulario");
    await pool.query("INSERT INTO mensajes_contacto (contacto_id, nombre, email, asunto, mensaje) VALUES (?,?,?,?,?)",
      [crypto.randomUUID(), nombre.trim(), email.toLowerCase(), asunto.trim(), mensaje.trim()]);
    res.status(201).end();
  }));

  // Interno (orders): dirección de entrega, verificando que pertenece al cliente
  app.get("/internal/clients/:id/addresses/:dirId", allowCallers("orders"), h(async (req, res) => {
    const id = V.requireUUID(req.params.id);
    const dirId = V.requireUUID(req.params.dirId, "direccionId");
    const [[d]] = await pool.query("SELECT * FROM direcciones WHERE direccion_id = ? AND cliente_id = ?", [dirId, id]);
    if (!d) throw E.notFound("Dirección no encontrada");
    res.json({ calle: cif.descifrar(d.calle_cifrada), numero: cif.descifrar(d.numero_cifrado), comuna: d.comuna, provincia: d.provincia, region: d.region });
  }));

  // Interno (orders): nombres de clientes para la lista de pedidos en curso (solo se pide si quien mira tiene clientes.ver)
  app.post("/internal/clients/nombres", allowCallers("orders"), h(async (req, res) => {
    const ids = Array.isArray(req.body && req.body.ids) ? req.body.ids : null;
    if (!ids || ids.length > 100 || !ids.every((x) => V.isUUID(x))) throw E.badRequest("ids inválidos");
    if (!ids.length) return res.json({});
    const [rows] = await pool.query("SELECT cliente_id, nombre FROM clientes WHERE cliente_id IN (?) AND eliminado_en IS NULL", [ids]);
    res.json(Object.fromEntries(rows.map((r) => [r.cliente_id, r.nombre])));
  }));

  // Interno (payments): destinatario para enviar la boleta
  app.get("/internal/clients/:id/contacto", allowCallers("payments"), h(async (req, res) => {
    const id = V.requireUUID(req.params.id);
    const [[c]] = await pool.query("SELECT nombre, email FROM clientes WHERE cliente_id = ?", [id]);
    if (!c) throw E.notFound();
    res.json({ nombre: c.nombre, email: c.email });
  }));

  finish(app);
  listen(app, Number(process.env.PORT || 8083));
}
main().catch((e) => { console.error(e); process.exit(1); });
