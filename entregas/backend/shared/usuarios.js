// Nombre de usuario (nick) para entrar con "usuario o correo": minúsculas, letras, números, punto, guion y guion bajo.
const crypto = require("crypto");

const USUARIO_RE = /^[a-z0-9][a-z0-9._-]{2,29}$/;
const esUsuario = (u) => typeof u === "string" && USUARIO_RE.test(u);

// Base para sugerir un usuario a partir del correo (parte antes de @, sin tildes ni símbolos)
function baseDesdeCorreo(email) {
  const local = String(email || "").split("@")[0].normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  let b = local.replace(/[^a-z0-9._-]/g, "").replace(/^[._-]+/, "").slice(0, 24);
  if (b.length < 3) b = `usuario${b}`;
  return b;
}

// Primer usuario libre: base, base2, base3, ... (existe(u) consulta la BD)
async function usuarioLibre(email, existe) {
  const base = baseDesdeCorreo(email);
  if (!(await existe(base))) return base;
  for (let i = 2; i < 1000; i++) {
    const u = `${base.slice(0, 26)}${i}`;
    if (!(await existe(u))) return u;
  }
  return `${base.slice(0, 20)}${crypto.randomInt(100000, 999999)}`;
}

// Contraseña temporal legible (sin 0/O, 1/l/I): 12 caracteres ≈ 70 bits
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
const claveTemporal = (n = 12) => Array.from({ length: n }, () => ALFABETO[crypto.randomInt(ALFABETO.length)]).join("");

module.exports = { USUARIO_RE, esUsuario, baseDesdeCorreo, usuarioLibre, claveTemporal };
