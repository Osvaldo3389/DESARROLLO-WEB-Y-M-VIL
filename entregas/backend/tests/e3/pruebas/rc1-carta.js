// RC1 — Carta (lectura): PR01, PR02, PR03
const { Bloqueo, esperar } = require("../lib/comun");

module.exports = {
  // PR01 — carta en la interfaz = R01 = BD (escritorio y móvil)
  async PR01(ctx, P) {
    const { A, D, UI } = ctx;
    const sqlTxt = D.sql("SELECT producto_id, nombre, precio FROM fk_inventory.productos WHERE disponible = 1 ORDER BY nombre;");
    const enBd = Number(D.sqlValor("SELECT COUNT(*) FROM fk_inventory.productos WHERE disponible = 1;"));
    P.evidencia("sql", "bd-productos-disponibles.txt", sqlTxt, "Persistencia: productos con disponible=1 en fk_inventory");
    const resultados = [];
    for (const vp of ctx.viewports) {
      const { ctx: bctx, page, red } = await UI.contexto(vp);
      try {
        await page.goto(`${A.CONFIG.front}/menu.php`);
        await page.waitForSelector("#lista-productos .tarjeta-producto", { timeout: 15000 });
        const tarjetas = await page.$$eval("#lista-productos .tarjeta-producto", (els) => els.map((e) => ({
          nombre: e.querySelector("h5").textContent.trim(), precio: Number(e.querySelector(".precio").textContent.replace(/[^\d]/g, "")) })));
        const png = await page.screenshot({ fullPage: vp === "movil" ? false : true });
        P.evidencia("captura", `ui-carta-${vp}.png`, png, `menu.php en ${vp} (${UI.VIEWPORTS[vp].viewport.width}×${UI.VIEWPORTS[vp].viewport.height})`);
        const r01 = red.find((x) => x.metodo === "GET" && x.ruta.startsWith("/api/v1/products"));
        if (!r01) throw new Error("la pantalla no llamó a R01");
        P.evidencia("red", `red-r01-${vp}.json`, r01, `Respuesta de R01 vista por el navegador (${vp})`, `cid=${r01.cid}`);
        P.vincular(`cid=${r01.cid}`);
        await esperar(700);
        P.evidencia("log", `traza-r01-${vp}.txt`, D.traza(["gateway", "inventory"], ctx.desde, r01.cid), `Logs gateway → inventory del cid ${String(r01.cid).slice(0, 8)} (puede venir de la caché del gateway)`, `cid=${r01.cid}`);
        const api = r01.cuerpo.items.map((p) => ({ nombre: p.nombre, precio: p.precio }));
        const igualesApi = tarjetas.length === api.length && api.every((p) => tarjetas.some((t) => t.nombre === p.nombre && t.precio === p.precio));
        const ok = igualesApi && api.length === enBd && r01.status === 200;
        P.paso(`${vp}: tarjetas UI = productos R01 = filas BD`, ok, `UI ${tarjetas.length}; R01 ${api.length} (status ${r01.status}, ${r01.destino || ""}); BD ${enBd}`);
        resultados.push(ok);
      } finally { await bctx.close(); }
    }
    return { ok: resultados.every(Boolean), observado: P.pasos.map((p) => p.detalle).join(" | ") };
  },

  // PR02 — inventory detenido: R01 503 y mensaje en la UI; recuperación al reiniciar
  async PR02(ctx, P) {
    const { A, D, UI } = ctx;
    const anon = new A.Navegador("VISITANTE");
    D.detener("inventory");
    P.paso("docker stop fk-inventory", true, D.salud("inventory"));
    let resultado;
    try {
      // la carta anónima se guarda 60 s en el gateway: se deja vencer para probar la dependencia real
      let r = await anon.req("GET", "/api/v1/products?size=50");
      let esperas = 0;
      while (r.status === 200 && r.headers["x-cache"] === "HIT" && esperas < 14) { await esperar(5000); esperas += 1; r = await anon.req("GET", "/api/v1/products?size=50"); }
      P.paso("R01 con inventory detenido (caché del gateway vencida)", r.status === 503 && !(r.body && r.body.items), `${r.status} ${r.body && r.body.error ? r.body.error.code : ""} (esperas de caché: ${esperas})`);
      P.evidencia("red", "r01-inventory-detenido.json", anon.desde(0), "R01 durante la caída de inventory", `cid=${r.cid}`);
      P.vincular(`cid=${r.cid}`);
      const ui = [];
      for (const vp of ctx.viewports) {
        const { ctx: bctx, page } = await UI.contexto(vp);
        try {
          await page.goto(`${A.CONFIG.front}/menu.php`);
          await page.waitForSelector("#lista-productos .text-danger, #lista-productos .tarjeta-producto", { timeout: 15000 });
          const mensaje = (await page.textContent("#lista-productos")).replace(/\s+/g, " ").trim();
          const tarjetas = await page.locator("#lista-productos .tarjeta-producto").count();
          P.evidencia("captura", `ui-carta-sin-inventory-${vp}.png`, await page.screenshot(), `menu.php con inventory detenido (${vp})`);
          const okUi = /No pudimos cargar la carta/.test(mensaje) && tarjetas === 0;
          P.paso(`${vp}: la pantalla avisa el error y no muestra productos`, okUi, mensaje.slice(0, 90));
          ui.push(okUi);
        } finally { await bctx.close(); }
      }
      await esperar(500);
      P.evidencia("log", "traza-caida.txt", D.traza(["gateway"], ctx.desde, r.cid), "Log del gateway: inventory no respondió", `cid=${r.cid}`);
      resultado = { r503: r.status === 503, ui };
    } finally {
      D.iniciar("inventory");
    }
    const sano = await D.esperarSalud("inventory", 60000);
    P.paso("docker start fk-inventory y salud", sano, D.salud("inventory"));
    const ui2 = [];
    for (const vp of ctx.viewports) {
      const { ctx: bctx, page, red } = await UI.contexto(vp);
      try {
        await page.goto(`${A.CONFIG.front}/menu.php`);
        const cargo = await page.waitForSelector("#lista-productos .tarjeta-producto", { timeout: 20000 }).then(() => true).catch(() => false);
        P.evidencia("captura", `ui-carta-recuperada-${vp}.png`, await page.screenshot(), `menu.php después de reiniciar inventory (${vp})`);
        const r01 = red.find((x) => x.ruta.startsWith("/api/v1/products"));
        P.paso(`${vp}: la carta vuelve a cargarse`, cargo && r01 && r01.status === 200, `R01 ${r01 ? r01.status : "-"} cid=${r01 ? String(r01.cid).slice(0, 8) : "-"}`);
        ui2.push(cargo && r01 && r01.status === 200);
      } finally { await bctx.close(); }
    }
    const ok = resultado.r503 && resultado.ui.every(Boolean) && sano && ui2.every(Boolean);
    return { ok, observado: P.pasos.map((p) => `${p.texto}: ${p.detalle}`).join(" | ") };
  },

  // PR03 — producto deshabilitado por ADMIN desaparece; CLIENTE 403
  async PR03(ctx, P) {
    const { A, D } = ctx;
    const { admin, cliente } = ctx.nav;
    const m0 = admin.marca; const m1 = cliente.marca;
    const todos = await admin.req("GET", "/api/v1/products?todos=true&size=50");
    const prod = todos.body.items.find((p) => p.nombre === "Gyozas") || todos.body.items.find((p) => p.disponible) || todos.body.items[0];
    const CATS = ["rolls", "temaki", "sashimi", "combos", "entradas", "bebidas"]; // categoria_id 1..6 (fk_inventory.categorias)
    const cuerpo = { nombre: prod.nombre, descripcion: prod.descripcion, formato: prod.formato, categoriaId: CATS.indexOf(prod.categoria) + 1, precio: prod.precio, imagen: prod.imagen, disponible: true };
    P.vincular(`producto=${prod.id}`);
    const intento = await cliente.req("PUT", `/api/v1/products/${prod.id}`, { body: { ...cuerpo, precio: 1 } });
    P.paso("CLIENTE intenta cambiar el producto", intento.status === 403, `${intento.status}`);
    const antes = D.sql(`SELECT nombre, precio, disponible FROM fk_inventory.productos WHERE producto_id = '${prod.id}';`);
    const des = await admin.req("PUT", `/api/v1/products/${prod.id}`, { body: { ...cuerpo, disponible: false } });
    P.paso("ADMIN deshabilita (R16)", des.status === 200 && des.body.disponible === false, `${des.status}`);
    const conSesion = await cliente.req("GET", "/api/v1/products?size=50");
    const anon = new A.Navegador("VISITANTE");
    const sinCache = await anon.req("GET", "/api/v1/products?size=48");
    const ocultoCli = !conSesion.body.items.some((p) => p.id === prod.id);
    const ocultoAnon = !sinCache.body.items.some((p) => p.id === prod.id);
    P.paso("No aparece en R01 (cliente con sesión y visitante sin caché)", ocultoCli && ocultoAnon, `cliente: ${ocultoCli ? "oculto" : "VISIBLE"}; visitante: ${ocultoAnon ? "oculto" : "VISIBLE"} (X-Cache ${sinCache.headers["x-cache"]})`);
    // un pedido con el producto deshabilitado no se acepta (orders consulta disponibilidad en inventory)
    const ped = await cliente.req("POST", "/api/v1/orders", { body: { items: [{ productoId: prod.id, cantidad: 1 }], direccionId: ctx.est.dirCliente }, headers: { "Idempotency-Key": A.idem() } });
    P.paso("Pedido con el producto deshabilitado se rechaza", ped.status >= 400 && ped.status < 500, `${ped.status} ${ped.body && ped.body.error ? ped.body.error.code : ""}`);
    const durante = D.sql(`SELECT nombre, precio, disponible FROM fk_inventory.productos WHERE producto_id = '${prod.id}';`);
    const res = await admin.req("PUT", `/api/v1/products/${prod.id}`, { body: cuerpo });
    const despues = D.sql(`SELECT nombre, precio, disponible FROM fk_inventory.productos WHERE producto_id = '${prod.id}';`);
    P.paso("Restauración: ADMIN lo vuelve a habilitar", res.status === 200, `${res.status}`);
    P.evidencia("red", "intercambios.json", [...admin.desde(m0), ...cliente.desde(m1), ...anon.desde(0)], "Solicitudes y respuestas de la prueba (ADMIN, CLIENTE, visitante)", `producto=${prod.id}`);
    P.evidencia("sql", "bd-antes-durante-despues.txt", [antes, durante, despues].join("\n"), "fk_inventory.productos antes, durante y después", `producto=${prod.id}`);
    await esperar(500);
    P.evidencia("log", "traza-r16.txt", D.traza(["gateway", "auth", "inventory"], ctx.desde, des.cid), "Gateway → auth (permiso productos.administrar) → inventory UPDATE", `cid=${des.cid}`);
    P.evidencia("log", "traza-rechazo-cliente.txt", D.traza(["gateway", "auth", "inventory"], ctx.desde, intento.cid), "Rechazo 403 del CLIENTE (inventory no recibe la solicitud)", `cid=${intento.cid}`);
    P.vincular(`cid=${des.cid}`, `cid=${intento.cid}`);
    const disponibleFinal = D.sqlValor(`SELECT disponible FROM fk_inventory.productos WHERE producto_id = '${prod.id}';`);
    const visibleDeNuevo = (await cliente.req("GET", "/api/v1/products?size=50")).body.items.some((p) => p.id === prod.id);
    P.paso("Estado restaurado (disponible=1 y visible)", disponibleFinal === "1" && visibleDeNuevo, `disponible=${disponibleFinal}; visible ${visibleDeNuevo}`);
    const ok = intento.status === 403 && des.status === 200 && ocultoCli && ocultoAnon && ped.status >= 400 && ped.status < 500 && res.status === 200 && disponibleFinal === "1" && visibleDeNuevo;
    return { ok, observado: P.pasos.map((p) => `${p.texto}: ${p.detalle}`).join(" | ") };
  },
};
