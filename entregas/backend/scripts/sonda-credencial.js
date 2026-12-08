// Sonda para pruebas de rotación y mínimo privilegio. Se ejecuta DENTRO de un contenedor de la red interna
// (docker exec -i fk-payments node scripts/sonda-credencial.js <url> [GET|POST]) y lee la credencial por la entrada
// estándar, para que el valor no quede en la línea de comandos, en variables de entorno ni en el log.
// La entrada puede ser solo la credencial o un JSON {"credencial": "...", "jwt": "..."} (JWT de usuario a probar).
// Imprime solo: código HTTP, código de error y la huella de la credencial usada.
const crypto = require("crypto");

const [url, metodo = "GET", cid = `sonda-${Date.now()}`] = process.argv.slice(2);
let entrada = "";
process.stdin.on("data", (d) => { entrada += d; });
process.stdin.on("end", async () => {
  let token = entrada.trim();
  let jwt = null;
  if (token.startsWith("{")) { try { const j = JSON.parse(token); token = j.credencial || ""; jwt = j.jwt || null; } catch { /* texto plano */ } }
  const huella = token ? crypto.createHash("sha256").update(token).digest("hex").slice(0, 8) : null;
  try {
    const r = await fetch(url, { method: metodo, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(jwt ? { "X-User-Token": jwt } : {}), "X-Correlation-Id": cid },
      signal: AbortSignal.timeout(5000) });
    const j = await r.json().catch(() => null);
    console.log(JSON.stringify({ status: r.status, codigo: j && j.error ? j.error.code : null, mensaje: j && j.error ? j.error.message : null, huella, cid }));
  } catch (e) {
    console.log(JSON.stringify({ status: 0, codigo: "SIN_CONEXION", mensaje: e.message, huella, cid }));
  }
});
