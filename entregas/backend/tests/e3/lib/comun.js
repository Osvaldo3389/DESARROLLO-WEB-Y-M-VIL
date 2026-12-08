// Utilidades compartidas por las pruebas E3.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { interpretar } = require("../../../shared/secrets");

// Prueba que no se puede ejecutar por una condición previa (queda "bloqueada", no "fallida")
class Bloqueo extends Error {}
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

const SECRETS = path.resolve(process.env.SECRETS_DIR || path.join(__dirname, "..", "..", "..", "secrets"));
// El ejecutor de pruebas actúa como OPERADOR: lee de la carpeta protegida del equipo (ignorada por git) solo lo que
// necesita (contraseñas iniciales de las cuentas, clave del simulador para firmar un aviso alterado). Nunca lo imprime.
function secreto(ref) {
  const f = path.join(SECRETS, ref);
  if (!fs.existsSync(f)) throw new Bloqueo(`falta el secreto de operador ${ref} en secrets/`);
  return interpretar(fs.readFileSync(f, "utf8")).vigente;
}

// Aviso de Servipag firmado (HMAC-SHA256 "t.body"), como lo envía el proveedor
function firmarWebhook(datos) {
  const body = JSON.stringify(datos);
  const ts = Math.floor(Date.now() / 1000);
  const firma = crypto.createHmac("sha256", secreto("servipag-webhook-secret")).update(`${ts}.${body}`).digest("hex");
  return { body, header: `t=${ts},v1=${firma}` };
}

module.exports = { Bloqueo, esperar, secreto, firmarWebhook, SECRETS };
