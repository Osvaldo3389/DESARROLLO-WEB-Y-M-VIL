// Muestra los usuarios para entrar a la página (trabajadores y cliente de prueba) con su contraseña INICIAL,
// y los deja en CUENTAS.txt (archivo local, ignorado por git: nunca se sube).
// Las contraseñas se generan al instalar (carpeta secrets/), así cada PC tiene las suyas.
// Uso: npm run cuentas
const { RAIZ } = require("../shared/env");
const fs = require("fs");
const path = require("path");
const { createSecretProvider } = require("../shared/secrets");

const CUENTAS = [
  { usuario: "admin@fukusuke.cl", rol: "ADMIN (trabajador)", pagina: "admin.php — productos, clientes, usuarios, depósitos, reporte y bitácora", ref: "seed-admin-password" },
  { usuario: "despacho@fukusuke.cl", rol: "DESPACHO (trabajador)", pagina: "despacho.php — cola de pedidos pagados", ref: "seed-despacho-password" },
  { usuario: "dueno@fukusuke.cl", rol: "DUEÑO (trabajador)", pagina: "admin.php#reporte — reporte de ventas y descargas", ref: "seed-dueno-password" },
  { usuario: "cliente@fukusuke.cl", rol: "CLIENTE", pagina: "menu.php — carta, carrito, pago y boleta (con dirección en Maipú)", ref: "seed-cliente-base-password" },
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
    const [rows] = await db.query("SELECT email, estado FROM fk_auth.cuentas WHERE email IN (?)", [CUENTAS.map((c) => c.usuario)]);
    estados = Object.fromEntries(rows.map((r) => [r.email, r.estado]));
    await db.end();
  } catch { estados = null; }

  const lineas = [
    "FUKUSUKE — USUARIOS PARA ENTRAR A LA PÁGINA (https://localhost:8443 → Ingresar)",
    "Archivo local generado por `npm run cuentas`. NO se sube a git. Las contraseñas son las INICIALES:",
    "si alguien las cambia desde la página, valen las nuevas.",
    "",
  ];
  for (const f of filas) {
    const estado = estados ? (estados[f.usuario] || "NO EXISTE (ejecuta npm run seed)") : "(MySQL apagado: no se pudo revisar)";
    lineas.push(`${f.rol}`);
    lineas.push(`  Usuario:    ${f.usuario}`);
    lineas.push(`  Contraseña: ${f.clave}`);
    lineas.push(`  Entra a:    ${f.pagina}`);
    lineas.push(`  Estado:     ${estado}`);
    lineas.push("");
  }
  lineas.push("Clientes nuevos: se registran en la página (registro.php); el correo de verificación llega a http://localhost:8025");
  const texto = lineas.join("\n");
  fs.writeFileSync(path.join(RAIZ, "CUENTAS.txt"), texto.replace(/\n/g, "\r\n") + "\r\n");
  console.log(texto);
  console.log("\n(guardado también en CUENTAS.txt)");
}
main().catch((e) => { console.error("cuentas falló:", e.message); process.exit(1); });
