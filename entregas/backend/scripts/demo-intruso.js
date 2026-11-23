// PRUEBA DE SEGURIDAD de la demo: llamadas que el sistema debe RECHAZAR.
// Corre en un contenedor aparte dentro de la red interna "backend" (como si alguien se hubiera colado en ella):
//   1) llama directo al backend inventory SIN credencial de servicio          -> inventory responde 401 (lo ve en su log)
//   2) llama directo al backend inventory con un secreto FALSO                -> inventory responde 401 (no coincide)
//   3) por el gateway intenta modificar un producto SIN iniciar sesión        -> el gateway responde 401 y no enruta
//   4) por el gateway con un JWT FALSIFICADO (firmado con otra clave)         -> el gateway pregunta al Auth Service,
//                                                                               Auth detecta la firma inválida -> 401
// Uso: demo-intruso.bat  (docker compose -f docker-compose.demo.yml --profile pruebas run --rm intruso)
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const GATEWAY = process.env.GATEWAY_URL || "http://gateway:8000";
const INVENTORY = process.env.INVENTORY_URL || "http://inventory:8081";
const PRODUCTO = "00000000-0000-4000-8000-000000000000";

// JWT con la forma correcta pero firmado con una clave que NO es la del Auth Service
const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwtFalso = jwt.sign({ rol: "ADMIN", usr: "admin", per: ["productos.administrar"] }, privateKey,
  { algorithm: "RS256", keyid: "falsa", subject: PRODUCTO, issuer: "fukusuke-auth", audience: "fukusuke-api", expiresIn: 600 });

const cuerpo = JSON.stringify({ nombre: "Producto pirata", descripcion: "No debería guardarse", formato: "", categoriaId: 1,
  precio: 1, imagen: "img/california-roll.jpg", disponible: true });

const intentos = [
  ["1) Directo a inventory SIN credencial de servicio", `${INVENTORY}/products`, { headers: { "X-Correlation-Id": "intruso1-directo-sin-credencial" } }],
  ["2) Directo a inventory con un secreto FALSO", `${INVENTORY}/products`,
    { headers: { Authorization: "Bearer secreto-inventado-por-el-atacante", "X-Correlation-Id": "intruso2-directo-secreto-falso" } }],
  ["3) Gateway: modificar producto SIN sesión", `${GATEWAY}/api/v1/products/${PRODUCTO}`,
    { method: "PUT", headers: { "Content-Type": "application/json" }, body: cuerpo }],
  ["4) Gateway: modificar producto con JWT FALSIFICADO", `${GATEWAY}/api/v1/products/${PRODUCTO}`,
    { method: "PUT", headers: { "Content-Type": "application/json", Cookie: `fk_at=${jwtFalso}; fk_csrf=x`, "X-CSRF-Token": "x" }, body: cuerpo }],
];

(async () => {
  console.log("\n=== Intentos que DEBEN ser rechazados ===\n");
  let ok = 0;
  for (const [titulo, url, opciones] of intentos) {
    try {
      const r = await fetch(url, { ...opciones, signal: AbortSignal.timeout(5000) });
      let msg = "";
      try { const j = await r.json(); msg = j.error ? `${j.error.code}: ${j.error.message}` : ""; } catch { /* sin cuerpo */ }
      const rechazado = r.status === 401 || r.status === 403;
      if (rechazado) ok += 1;
      console.log(`${rechazado ? "[RECHAZADO OK]" : "[ATENCION]   "} ${titulo}\n               -> HTTP ${r.status} ${msg}` +
        (r.headers.get("x-correlation-id") ? `  (cid=${r.headers.get("x-correlation-id").slice(0, 8)})` : "") + "\n");
    } catch (e) {
      console.log(`[SIN RESPUESTA] ${titulo} -> ${e.message}\n`);
    }
  }
  console.log(`${ok} de ${intentos.length} intentos rechazados. Revisa los logs de fk-inventory, fk-gateway y fk-auth.`);
  process.exit(ok === intentos.length ? 0 : 1);
})();
