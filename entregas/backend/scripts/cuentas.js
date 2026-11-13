// Muestra los usuarios para entrar a la página (trabajadores y cliente de prueba) con su contraseña INICIAL,
// y los deja en CUENTAS.txt (archivo local, ignorado por git: nunca se sube).
// Las contraseñas se generan al instalar (carpeta secrets/), así cada PC tiene las suyas.
// Uso: npm run cuentas
const { RAIZ } = require("../shared/env");
const fs = require("fs");
const path = require("path");
const { createSecretProvider } = require("../shared/secrets");

const CUENTAS = [
  { correo: "admin@fukusuke.cl", rol: "ADMIN — Trabajador: administrador del local", pagina: "admin.php — pedidos en curso, productos, clientes, usuarios, privilegios de los roles, depósitos, reporte y bitácora", ref: "seed-admin-password" },
  { correo: "despacho@fukusuke.cl", rol: "DESPACHO — Trabajador de cocina y despacho", pagina: "despacho.php — cola de pedidos pagados", ref: "seed-despacho-password" },
  { correo: "dueno@fukusuke.cl", rol: "DUENO — Jefe (dueño)", pagina: "admin.php — pedidos en curso, reporte de ventas (PDF/Excel), bitácora, usuarios del personal y privilegios", ref: "seed-dueno-password" },
  { correo: "cliente@fukusuke.cl", rol: "CLIENTE — Cliente", pagina: "menu.php — carta, carrito, pago y boleta (con dirección en Maipú)", ref: "seed-cliente-base-password" },
];

async function main() {
  const secrets = createSecretProvider();
  const filas = [];
  for (const c of CUENTAS) {
    let clave = "(no generada: ejecuta npm run setup)";
    try { clave = await secrets.obtener(c.ref); } catch { /* sin secreto */ }
    filas.push({ ...c, clave });
  }
  // Estado real en la base (si MySQL está encendido)
  let estados = {};
  try {
    const { conexionAdmin } = require("./mysql-admin");
    const db = await conexionAdmin(secrets);
    const [rows] = await db.query("SELECT email, usuario, estado FROM fk_auth.cuentas WHERE email IN (?)", [CUENTAS.map((c) => c.correo)]);
    estados = Object.fromEntries(rows.map((r) => [r.email, r]));
    await db.end();
  } catch { estados = null; }

  const lineas = [
    "FUKUSUKE — USUARIOS PARA ENTRAR A LA PÁGINA (https://localhost:8443 → Ingresar)",
    "Se entra con el NOMBRE DE USUARIO o con el CORREO, más la contraseña. Las credenciales se guardan en MySQL",
    "(fk_auth.cuentas: la contraseña solo como hash bcrypt) y lo que puede hacer cada rol está en fk_auth.rol_permisos.",
    "Archivo local generado por `npm run cuentas`. NO se sube a git. Las contraseñas son las INICIALES:",
    "si alguien las cambia desde la página (Mi cuenta → Cambiar contraseña), valen las nuevas.",
    "",
  ];
  for (const f of filas) {
    const fila = estados ? estados[f.correo] : null;
    const estado = estados ? (fila ? fila.estado : "NO EXISTE (ejecuta npm run seed)") : "(MySQL apagado: no se pudo revisar)";
    lineas.push(`${f.rol}`);
    lineas.push(`  Usuario:    ${fila && fila.usuario ? fila.usuario : "(se asigna con npm run setup)"}`);
    lineas.push(`  Correo:     ${f.correo}`);
    lineas.push(`  Contraseña: ${f.clave}`);
    lineas.push(`  Entra a:    ${f.pagina}`);
    lineas.push(`  Estado:     ${estado}`);
    lineas.push("");
  }
  const conResend = fs.existsSync(path.join(path.resolve(process.env.SECRETS_DIR || path.join(RAIZ, "secrets")), "resend-api-key"));
  const buzon = conResend ? "su correo real (Resend configurado)" : "la bandeja de prueba http://localhost:8025 (para correos reales: configurar-correo.bat)";
  lineas.push(`Clientes nuevos: se registran en la página (registro.php) con su correo y su nombre de usuario; el enlace para activar la cuenta llega a ${buzon}.`);
  lineas.push("Trabajadores nuevos: los crea el ADMIN o el jefe en Panel → Usuarios con una contraseña TEMPORAL (llega también por correo) que se debe cambiar al primer ingreso.");
  lineas.push("Privilegios: Panel → Roles y permisos (ADMIN o jefe): marcar o desmarcar y Guardar; solo se dan permisos que uno mismo tiene.");
  const texto = lineas.join("\n");
  fs.writeFileSync(path.join(RAIZ, "CUENTAS.txt"), texto.replace(/\n/g, "\r\n") + "\r\n");
  console.log(texto);
  console.log("\n(guardado también en CUENTAS.txt)");
}
main().catch((e) => { console.error("cuentas falló:", e.message); process.exit(1); });
