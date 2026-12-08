// Navegador real (Playwright/Chromium) sobre el frontend del despliegue E3. Registra la red del navegador hacia el
// API Gateway (método, ruta, estado y X-Correlation-Id) para vincular cada acción de la interfaz con su traza.
const { CONFIG } = require("./api");

const VIEWPORTS = {
  escritorio: { nombre: "escritorio", viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  movil: { nombre: "movil", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" },
};

let pw = null;
let browser = null;
async function abrirNavegador() {
  if (!pw) pw = require("playwright");
  if (!browser) browser = await pw.chromium.launch({ headless: process.env.E3_HEADED !== "1" });
  return browser;
}
async function cerrarNavegador() { if (browser) await browser.close(); browser = null; }
function versionNavegador() { return browser ? `Chromium ${browser.version()} (Playwright, ${process.env.E3_HEADED === "1" ? "con ventana" : "headless"})` : "—"; }

async function contexto(tipo = "escritorio") {
  const b = await abrirNavegador();
  const v = VIEWPORTS[tipo];
  const ctx = await b.newContext({ viewport: v.viewport, deviceScaleFactor: v.deviceScaleFactor, isMobile: v.isMobile, hasTouch: v.hasTouch,
    userAgent: v.userAgent, acceptDownloads: true, locale: "es-CL", timezoneId: "America/Santiago" });
  const page = await ctx.newPage();
  const red = [];
  const consola = [];
  const dialogos = [];
  page.on("response", async (r) => {
    if (!r.url().startsWith(CONFIG.api + "/api/")) return;
    const req = r.request();
    if (req.method() === "OPTIONS") return;
    const h = await r.allHeaders().catch(() => ({}));
    let cuerpo = null;
    try { if ((h["content-type"] || "").includes("json")) cuerpo = await r.json(); } catch { cuerpo = null; }
    red.push({ hora: new Date().toISOString(), metodo: req.method(), ruta: r.url().replace(CONFIG.api, ""), status: r.status(), cid: h["x-correlation-id"] || null,
      destino: h["x-destino"] || null, cuerpo });
  });
  page.on("console", (m) => { if (m.type() === "error") consola.push(m.text()); });
  page.on("dialog", (d) => { dialogos.push(d.message()); (d.type() === "prompt" ? d.accept("Me equivoqué de bebida") : d.accept()).catch(() => {}); });
  return { ctx, page, red, consola, dialogos, tipo, v };
}

async function login(page, usuario, password) {
  await page.goto(`${CONFIG.front}/registro.php`);
  await page.fill("#login-email", usuario);
  await page.fill("#login-password", password);
  await page.click("#tab-login button.btn-principal");
  await page.waitForLoadState("networkidle");
}

// Espera una condición evaluada desde Node (la CSP de la página no permite el eval de waitForFunction con texto)
async function esperar(cond, ms = 10000, paso = 150) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) { if (await cond()) return true; await new Promise((r) => setTimeout(r, paso)); }
  return false;
}

module.exports = { VIEWPORTS, abrirNavegador, cerrarNavegador, versionNavegador, contexto, login, esperar };
