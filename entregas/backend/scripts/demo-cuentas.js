// Muestra las cuentas para la DEMO en contenedores (usuarios y contraseñas INICIALES, leídas de ./secrets).
// Solo para este PC: no se guardan en git. Uso: demo-cuentas.bat  (o: node scripts/demo-cuentas.js)
require("../shared/env");
const { createSecretProvider } = require("../shared/secrets");

const CUENTAS = [
  ["JEFE (dueño)", "dueno", "dueno@fukusuke.cl", "seed-dueno-password", "Panel: Usuarios (crea trabajadores) y Roles y permisos"],
  ["ADMINISTRADOR", "admin", "admin@fukusuke.cl", "seed-admin-password", "Panel: Productos, Clientes, Registro presencial, Usuarios, Roles y permisos"],
  ["DESPACHO (cocina)", "despacho", "despacho@fukusuke.cl", "seed-despacho-password", "Despacho: su cola de pedidos llega con el módulo de pedidos (hoy solo inicia sesión)"],
  ["CLIENTE de prueba", "cliente", "cliente@fukusuke.cl", "seed-cliente-base-password", "Carta, carrito y Mi cuenta"],
];

(async () => {
  const secrets = createSecretProvider();
  console.log("\n=== CUENTAS PARA LA DEMO  ·  página: http://localhost:8080 → Ingresar ===");
  console.log("Se entra con el USUARIO (o el correo) y la contraseña. Son las contraseñas INICIALES.\n");
  for (const [rol, usuario, correo, ref, puede] of CUENTAS) {
    let clave = "(no generada: ejecuta npm run secrets)";
    try { clave = await secrets.obtener(ref); } catch { /* sin secreto */ }
    console.log(`${rol}\n   Usuario: ${usuario}    Correo: ${correo}\n   Contraseña: ${clave}\n   Qué ve: ${puede}\n`);
  }
  console.log("=== CREAR CUENTAS NUEVAS ===");
  console.log("Cliente nuevo:  Ingresar → pestaña \"Crear cuenta\" → llenar el formulario (RUN válido, ej. 12.345.678-5 o 11.111.111-1)");
  console.log("                → abrir http://localhost:8025 (correo de prueba) → \"Activar mi cuenta\" → ya puede iniciar sesión.");
  console.log("Trabajador:     entrar como admin o dueno → Panel → Usuarios → crear (Despacho, Administrador o Jefe)");
  console.log("                → la página muestra una contraseña TEMPORAL → al entrar por primera vez el sistema pide cambiarla.\n");
})().catch((e) => { console.error(e.message); process.exit(1); });
