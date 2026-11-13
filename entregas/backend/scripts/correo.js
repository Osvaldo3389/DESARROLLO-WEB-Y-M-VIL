#!/usr/bin/env node
// Configura los correos reales con Resend (la misma tecnología de correo de ConviData) y manda un correo de prueba.
//   npm run correo                 → pregunta la API key de Resend, el remitente y a quién mandar la prueba
//   npm run correo -- --probar     → solo manda el correo de prueba con lo que ya está configurado
//   npm run correo -- --quitar     → borra la API key: los correos vuelven a la bandeja de prueba http://localhost:8025
//   npm run correo -- --importar <archivo .env>  → copia RESEND_API_KEY de otro proyecto tuyo (ej. ConviData) sin mostrarla
//   --sin-prueba                   → no pregunta a quién mandar el correo de prueba
// La API key se guarda en secrets/resend-api-key (carpeta que NO se sube a git) y el remitente en MAIL_FROM del .env.
// Esta consola no muestra la API key mientras se escribe ni la imprime después.
const { RAIZ } = require("../shared/env");
const fs = require("fs");
const path = require("path");
const readline = require("readline");

const SECRETS = path.resolve(process.env.SECRETS_DIR || path.join(RAIZ, "secrets"));
const ARCHIVO_KEY = path.join(SECRETS, "resend-api-key");
const ARCHIVO_ENV = path.join(RAIZ, ".env");
const REMITENTE_PRUEBA = "Fukusuke Sushi-Delivery <onboarding@resend.dev>";

// Una sola interfaz de lectura con cola de respuestas (si no, al pegar varias líneas de una vez se pierden respuestas).
let rl = null;
let cerrado = false;
let oculto = false;
let promptActual = "";
let pendiente = null;
const cola = [];
function abrir() {
  rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
  const escribir = rl._writeToOutput.bind(rl);
  // Con la API key no se muestra lo que se escribe: cada carácter aparece como *
  rl._writeToOutput = (s) => {
    if (!oculto) return escribir(s);
    if (s.includes(promptActual)) return escribir(rl.line ? s.split(rl.line).join("*".repeat(rl.line.length)) : s);
    if (/[\r\n]/.test(s)) return escribir(s);
    rl.output.write("*".repeat(s.length));
  };
  rl.on("line", (l) => { if (pendiente) { const r = pendiente; pendiente = null; r(l.trim()); } else cola.push(l.trim()); });
  rl.on("close", () => { cerrado = true; if (pendiente) { const r = pendiente; pendiente = null; r(""); } });
}
function preguntar(texto, opciones = {}) {
  if (!rl) abrir();
  if (cola.length) { process.stdout.write(texto + "\n"); return Promise.resolve(cola.shift()); }
  if (cerrado) { process.stdout.write(texto + "\n"); return Promise.resolve(""); }
  return new Promise((resolve) => {
    promptActual = texto;
    oculto = !!opciones.oculto;
    pendiente = (r) => { oculto = false; resolve(r); };
    rl.setPrompt(texto);
    rl.prompt();
  });
}

function guardarEnv(clave, valor) {
  let txt = fs.existsSync(ARCHIVO_ENV) ? fs.readFileSync(ARCHIVO_ENV, "utf8") : "";
  const linea = `${clave}="${valor.replace(/"/g, "")}"`;
  const re = new RegExp(`^\\s*#?\\s*${clave}\\s*=.*$`, "m");
  txt = re.test(txt) ? txt.replace(re, linea) : `${txt.replace(/\s*$/, "")}\n\n# Remitente de los correos (Resend)\n${linea}\n`;
  fs.writeFileSync(ARCHIVO_ENV, txt);
  process.env[clave] = valor;
}

async function probar(destino) {
  const { crearCorreo, html } = require("../shared/correo");
  const secrets = { obtener: async (ref) => fs.readFileSync(path.join(SECRETS, ref), "utf8").trim() };
  const correo = await crearCorreo(secrets, { refSandbox: "mail-api-key-auth", sandboxUrl: `http://127.0.0.1:8025` });
  const r = await correo.enviar({
    to: destino,
    subject: "Fukusuke — correo de prueba",
    text: "Si lees esto, los correos de Fukusuke (verificación de cuenta, boletas y claves del personal) están funcionando.",
    html: html("Correo de prueba", ["Si lees esto, los correos de Fukusuke (verificación de cuenta, boletas y claves del personal) están funcionando."]),
  });
  if (r.ok) {
    console.log(`✔ Correo de prueba enviado a ${destino} por ${correo.proveedor === "resend" ? "Resend" : "la bandeja de prueba (http://localhost:8025)"}.`);
  } else if (r.status === 403 && correo.proveedor === "resend") {
    console.log(`✖ Resend respondió 403: con el remitente de prueba (onboarding@resend.dev) solo entrega al correo con que creaste la cuenta de Resend.\n` +
      `  Prueba con ese correo, o verifica tu dominio en https://resend.com/domains y cambia el remitente (npm run correo).`);
    process.exitCode = 1;
  } else if (r.status === 401 && correo.proveedor === "resend") {
    console.log("✖ Resend rechazó la API key (401). Revisa que la copiaste completa (empieza con re_) y vuelve a ejecutar npm run correo.");
    process.exitCode = 1;
  } else {
    console.log(`✖ No se pudo enviar (respuesta ${r.status}). ${correo.proveedor === "sandbox" ? "¿Está corriendo Fukusuke (npm start)? La bandeja de prueba es parte del sistema." : ""}`);
    process.exitCode = 1;
  }
}

(async () => {
  const args = process.argv.slice(2);
  if (args.includes("--quitar")) {
    if (fs.existsSync(ARCHIVO_KEY)) fs.unlinkSync(ARCHIVO_KEY);
    console.log("Listo: sin API key de Resend. Los correos vuelven a la bandeja de prueba http://localhost:8025 (reinicia Fukusuke).");
    return;
  }
  const iImportar = args.indexOf("--importar");
  if (iImportar >= 0) {
    const origen = args[iImportar + 1];
    if (!origen || !fs.existsSync(origen)) { console.log(`✖ No encontré el archivo ${origen || "(falta la ruta)"}.`); process.exitCode = 1; return; }
    const m = fs.readFileSync(origen, "utf8").match(/^\s*RESEND_API_KEY\s*=\s*["']?([A-Za-z0-9_]+)["']?\s*$/m);
    if (!m || !/^re_[A-Za-z0-9_]{8,}$/.test(m[1])) { console.log(`✖ ${origen} no tiene una RESEND_API_KEY válida (debe empezar con re_). No se cambió nada.`); process.exitCode = 1; return; }
    fs.mkdirSync(SECRETS, { recursive: true });
    fs.writeFileSync(ARCHIVO_KEY, m[1] + "\n", { mode: 0o600 });
    console.log(`✔ API key de Resend copiada desde ${origen} a secrets/resend-api-key (no se muestra).`);
    console.log(`  Remitente: ${process.env.MAIL_FROM || REMITENTE_PRUEBA}. Con onboarding@resend.dev solo llega al correo dueño de esa cuenta de Resend;`);
    console.log("  a cualquier otro destinatario el correo queda en la bandeja de prueba http://localhost:8025.");
  } else if (!args.includes("--probar")) {
    console.log("Correos reales con Resend (como en ConviData)\n" +
      "1) Crea una cuenta gratis en https://resend.com y una API key en https://resend.com/api-keys (empieza con re_).\n" +
      "2) Pégala aquí. Se guarda solo en tu PC, en secrets/resend-api-key (no se sube a git).\n" +
      "   Deja en blanco para no cambiarla.\n");
    const key = await preguntar("API key de Resend: ", { oculto: true });
    if (key) {
      if (!/^re_[A-Za-z0-9_]{8,}$/.test(key)) { console.log("✖ Eso no parece una API key de Resend (empieza con re_). No se guardó nada."); process.exitCode = 1; return; }
      fs.mkdirSync(SECRETS, { recursive: true });
      fs.writeFileSync(ARCHIVO_KEY, key + "\n", { mode: 0o600 });
      console.log("✔ API key guardada en secrets/resend-api-key");
    }
    const actual = process.env.MAIL_FROM || REMITENTE_PRUEBA;
    console.log(`\nRemitente actual: ${actual}\n` +
      "Con onboarding@resend.dev Resend solo entrega al correo dueño de la cuenta (sirve para probar).\n" +
      "Para mandar a cualquier cliente, verifica tu dominio en https://resend.com/domains y usa algo como\n" +
      "  Fukusuke Sushi-Delivery <no-responder@tu-dominio.cl>");
    const remitente = await preguntar("Remitente (Enter para dejar el actual): ");
    if (remitente) { guardarEnv("MAIL_FROM", remitente); console.log("✔ Remitente guardado en .env (MAIL_FROM)"); }
  }
  const destino = args.includes("--sin-prueba") ? "" : await preguntar("\n¿A qué correo mando una prueba? (Enter para omitir): ");
  if (destino) await probar(destino);
  console.log("\nReinicia Fukusuke (npm stop y npm start, o cierra y abre iniciar.bat) para que los servicios usen esta configuración.");
})().catch((e) => { console.error("✖", e.message); process.exitCode = 1; }).finally(() => { if (rl) rl.close(); });
