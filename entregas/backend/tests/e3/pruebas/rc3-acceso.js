// RC3 — Acceso protegido: PR09, PR10, PR11, PR12
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { Bloqueo, esperar, secreto } = require("../lib/comun");

const resumen = (P) => P.pasos.map((s) => `${s.texto}: ${s.detalle}`).join(" | ");
const todoOk = (P) => P.pasos.every((s) => s.ok !== false);

module.exports = {
  // PR09 — sin sesión y sesión expirada
  async PR09(ctx, P) {
    const { A, D, UI } = ctx;
    const compra = ctx.est.compra || ctx.est.pedidoPagadoApi;
    if (!compra) throw new Bloqueo("no hay pedido de referencia (PR04/PR05)");
    const anon = new A.Navegador("VISITANTE");
    const r1 = await anon.req("GET", `/api/v1/orders/${compra.pedidoId}`);
    const r2 = await anon.req("POST", "/api/v1/orders", { body: { items: [], direccionId: ctx.est.dirCliente }, headers: { "Idempotency-Key": A.idem() } });
    // JWT con la firma real del Auth Service pero vencido (clave leída por el operador desde secrets/, nunca se imprime)
    const real = jwt.decode(ctx.nav.cliente.cookies.fk_at);
    const clave = crypto.createPrivateKey(secreto("auth-jwt-private-key"));
    const kid = crypto.createHash("sha256").update(JSON.stringify(crypto.createPublicKey(clave).export({ format: "jwk" }))).digest("hex").slice(0, 16);
    const ahora = Math.floor(Date.now() / 1000);
    const vencido = jwt.sign({ rol: real.rol, nombre: real.nombre, per: real.per, usr: real.usr, iat: ahora - 960, exp: ahora - 60 }, clave,
      { algorithm: "RS256", keyid: kid, subject: real.sub, issuer: real.iss, audience: real.aud });
    const exp = new A.Navegador("CLIENTE (sesión expirada)");
    exp.cookies = { fk_at: vencido, fk_csrf: ctx.nav.cliente.cookies.fk_csrf };
    const r3 = await exp.req("GET", `/api/v1/orders/${compra.pedidoId}`);
    await esperar(800);
    const enOrders = (cid) => D.logs("orders", ctx.desde, cid).length;
    P.paso("GET R09 sin sesión → 401; orders no recibe la solicitud", r1.status === 401 && enOrders(r1.cid) === 0, `${r1.status}; líneas en orders con su cid: ${enOrders(r1.cid)}`);
    P.paso("POST R06 sin sesión → 401; orders no recibe la solicitud", r2.status === 401 && enOrders(r2.cid) === 0, `${r2.status}; líneas en orders: ${enOrders(r2.cid)}`);
    const sinDatos = !JSON.stringify(r3.body || {}).includes(compra.pedidoId);
    P.paso("JWT vencido → 401 TOKEN_EXPIRED sin datos del pedido; orders no la recibe", r3.status === 401 && r3.body.error.code === "TOKEN_EXPIRED" && sinDatos && enOrders(r3.cid) === 0,
      `${r3.status} ${r3.body && r3.body.error ? r3.body.error.code : ""}; sin datos ${sinDatos}; líneas en orders: ${enOrders(r3.cid)}`);
    P.evidencia("red", "intercambios.json", [...anon.desde(0), ...exp.desde(0)], "Solicitudes sin sesión y con sesión expirada (JWT enmascarado)");
    P.evidencia("log", "traza-sin-sesion.txt", [D.traza(["gateway", "orders"], ctx.desde, r1.cid), D.traza(["gateway", "auth", "orders"], ctx.desde, r3.cid)].join("\n"),
      "Gateway rechaza y no enruta; orders sin líneas para esos cid", `cid=${r1.cid}`);
    P.vincular(`cid=${r1.cid}`, `cid=${r2.cid}`, `cid=${r3.cid}`);
    for (const vp of ctx.viewports) {
      const { ctx: bctx, page } = await UI.contexto(vp);
      try {
        await page.goto(`${A.CONFIG.front}/cuenta.php`);
        const visible = await page.waitForSelector("#sin-sesion:not(.d-none)", { timeout: 10000 }).then(() => true).catch(() => false);
        P.evidencia("captura", `ui-cuenta-sin-sesion-${vp}.png`, await page.screenshot(), `cuenta.php sin sesión (${vp})`);
        await page.goto(`${A.CONFIG.front}/boleta.php?pedidoId=${compra.pedidoId}&pagoId=${compra.pagoId}`);
        await page.waitForTimeout(2500);
        const txt = (await page.textContent("#items-boleta")).trim();
        P.evidencia("captura", `ui-boleta-sin-sesion-${vp}.png`, await page.screenshot(), `boleta.php de un pedido real sin sesión (${vp})`);
        P.paso(`${vp}: la interfaz sin sesión pide ingresar y no muestra datos`, visible && /Inicia sesión/i.test(txt), `cuenta.php: aviso ${visible}; boleta.php: "${txt.slice(0, 60)}"`);
      } finally { await bctx.close(); }
    }
    return { ok: todoOk(P), observado: resumen(P) };
  },

  // PR10 — rol sin permiso
  async PR10(ctx, P) {
    const { A, D, UI } = ctx;
    const { cliente, despacho } = ctx.nav;
    const m1 = cliente.marca; const m2 = despacho.marca;
    const cuentasAntes = D.sqlValor("SELECT COUNT(*) FROM fk_auth.cuentas;");
    const pruebas = [
      ["CLIENTE", "R24 GET /clients", await cliente.req("GET", "/api/v1/clients")],
      ["CLIENTE", "R29 GET /users", await cliente.req("GET", "/api/v1/users")],
      ["CLIENTE", "R17 GET /orders/dispatch-queue", await cliente.req("GET", "/api/v1/orders/dispatch-queue")],
      ["CLIENTE", "R42 GET /orders/kitchen-stream", await cliente.req("GET", "/api/v1/orders/kitchen-stream", { timeoutMs: 5000 })],
      ["CLIENTE", "R19 GET /reports/sales", await cliente.req("GET", "/api/v1/reports/sales?desde=2026-12-01&hasta=2026-12-08")],
      ["DESPACHO", "R30 POST /users", await despacho.req("POST", "/api/v1/users", { body: { nombre: "Intruso", email: `intruso.${Date.now()}@example.com`, rol: "ADMIN" } })],
    ];
    const cuentasDespues = D.sqlValor("SELECT COUNT(*) FROM fk_auth.cuentas;");
    for (const [rol, ruta, r] of pruebas) P.paso(`${rol} → ${ruta}`, r.status === 403, `${r.status} ${r.body && r.body.error ? r.body.error.code : ""} cid=${String(r.cid).slice(0, 8)}`);
    P.paso("Sin cambios en fk_auth.cuentas", cuentasAntes === cuentasDespues, `${cuentasAntes} → ${cuentasDespues}`);
    ctx.est.cid403 = pruebas[0][2].cid;
    P.evidencia("red", "intercambios.json", [...cliente.desde(m1), ...despacho.desde(m2)], "Llamadas protegidas con roles sin el permiso");
    await esperar(700);
    P.evidencia("log", "traza-denegado.txt", [D.traza(["gateway", "auth", "clients"], ctx.desde, pruebas[0][2].cid), D.traza(["gateway", "auth"], ctx.desde, pruebas[5][2].cid)].join("\n"),
      "Auth: permiso DENEGADO (fk_auth.rol_permisos); el gateway no enruta", `cid=${pruebas[0][2].cid}`);
    P.vincular(...pruebas.map((x) => `cid=${x[2].cid}`));
    for (const vp of ctx.viewports) {
      const { ctx: bctx, page } = await UI.contexto(vp);
      try {
        await UI.login(page, "cliente", ctx.claves.cliente);
        await page.goto(`${A.CONFIG.front}/admin.php`);
        await page.waitForTimeout(2500);
        const tabs = await page.locator(".nav-pills .nav-link").count();
        const txt = (await page.textContent(".tab-content")).trim();
        P.evidencia("captura", `ui-admin-como-cliente-${vp}.png`, await page.screenshot(), `admin.php abierto por un CLIENTE (${vp})`);
        P.paso(`${vp}: admin.php como CLIENTE sin pestañas y con aviso`, tabs === 0 && /cuenta del personal/i.test(txt), `pestañas ${tabs}; "${txt.slice(0, 70)}"`);
      } finally { await bctx.close(); }
    }
    return { ok: todoOk(P), observado: resumen(P) };
  },

  // PR11 — recurso ajeno
  async PR11(ctx, P) {
    const { D } = ctx;
    const compra = ctx.est.compra || ctx.est.pedidoPagadoApi;
    if (!compra) throw new Bloqueo("no hay pedido pagado del cliente A (PR04/PR05)");
    const B = await ctx.clienteB();
    const A = ctx.nav.cliente;
    const mA = A.marca; const mB = B.marca;
    const antes = D.sql(`SELECT pedido_id, estado, total FROM fk_orders.pedidos WHERE pedido_id='${compra.pedidoId}';`);
    const vars = { operationName: "ResumenPedido", variables: { pedidoId: compra.pedidoId } };
    const propio = [await A.req("GET", `/api/v1/orders/${compra.pedidoId}`), await A.req("GET", `/api/v1/payments/${compra.pagoId}/boleta`), await A.req("POST", "/api/v1/graphql", { body: vars })];
    const ajeno = [await B.req("GET", `/api/v1/orders/${compra.pedidoId}`), await B.req("GET", `/api/v1/payments/${compra.pagoId}/boleta`),
      await B.req("GET", `/api/v1/payments/${compra.pagoId}/boleta/pdf`), await B.req("POST", "/api/v1/graphql", { body: vars })];
    const despues = D.sql(`SELECT pedido_id, estado, total FROM fk_orders.pedidos WHERE pedido_id='${compra.pedidoId}';`);
    P.paso("Cliente A (dueño): pedido 200, boleta 200, G01 con datos", propio[0].status === 200 && propio[1].status === 200 && propio[2].body.data.resumenPedido, `${propio[0].status} / ${propio[1].status} / G01 ${propio[2].body.data.resumenPedido ? "con datos" : "null"}`);
    const filtra = ajeno.some((r) => JSON.stringify(r.body || {}).includes(String(compra.total)) && r.status === 200);
    P.paso("Cliente B: pedido 404, boleta 404, PDF 404, G01 NOT_FOUND; sin datos del pedido",
      ajeno[0].status === 404 && ajeno[1].status === 404 && ajeno[2].status === 404 && ajeno[3].body.data.resumenPedido === null && ajeno[3].body.errors[0].extensions.code === "NOT_FOUND" && !filtra,
      `${ajeno[0].status} / ${ajeno[1].status} / ${ajeno[2].status} / G01 ${ajeno[3].body.errors ? ajeno[3].body.errors[0].extensions.code : "?"}`);
    P.paso("BD sin cambios", antes.split("\n").slice(1).join() === despues.split("\n").slice(1).join(), "pedido idéntico antes y después");
    P.evidencia("red", "intercambios.json", [...A.desde(mA), ...B.desde(mB)], "Dueño vs. otro cliente (REST y GraphQL)", `pedido=${compra.pedidoId}`);
    P.evidencia("sql", "bd-antes-despues.txt", `${antes}\n${despues}`, "El pedido no cambia", `pedido=${compra.pedidoId}`);
    await esperar(600);
    P.evidencia("log", "traza-ajeno.txt", [D.traza(["gateway", "orders"], ctx.desde, ajeno[0].cid), D.traza(["gateway", "graphql", "orders", "payments"], ctx.desde, ajeno[3].cid)].join("\n"),
      "orders/graphql responden NOT_FOUND al no ser el dueño", `cid=${ajeno[0].cid}`);
    P.vincular(`pedido=${compra.pedidoId}`, ...ajeno.map((r) => `cid=${r.cid}`));
    return { ok: todoOk(P), observado: resumen(P) };
  },

  // PR12 — acceso directo a servicios privados desde la red interna
  async PR12(ctx, P) {
    const { D } = ctx;
    const compra = ctx.est.compra || ctx.est.pedidoPagadoApi;
    const id = compra ? compra.pedidoId : crypto.randomUUID();
    const desde = "inventory"; // contenedor "comprometido" dentro de la red backend
    const url = `http://orders:8082/orders/${id}`;
    const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    const forjado = jwt.sign({ rol: "ADMIN", per: ["pedidos.ver", "pedidos.listar"] }, privateKey, { algorithm: "RS256", keyid: "falso", subject: crypto.randomUUID(), issuer: "fukusuke-auth", audience: "fukusuke-api", expiresIn: 600 });
    const s1 = D.sonda(desde, url, "", { cid: "intruso-sin-credencial" });
    const s2 = D.sonda(desde, url, "credencial-inventada-por-un-intruso", { cid: "intruso-credencial-falsa" });
    const s3 = D.sonda(desde, url, JSON.stringify({ credencial: secreto("gw-orders-token"), jwt: forjado }), { cid: "intruso-jwt-forjado" });
    const g = D.docker(["exec", D.c(desde), "node", "scripts/sonda-grpc.js", "orders:50051"], { permitirFallo: true });
    let grpcR = {};
    try { grpcR = JSON.parse(g.stdout.trim().split(/\r?\n/).pop()); } catch { grpcR = { error: g.salida.slice(0, 200) }; }
    P.paso("Sin credencial de servicio → 401", s1.status === 401, JSON.stringify(s1));
    P.paso("Credencial inventada → 401", s2.status === 401, JSON.stringify(s2));
    P.paso("Credencial válida + JWT forjado con otra clave → 401", s3.status === 401, JSON.stringify({ ...s3, huella: "(credencial real, se omite)" }));
    P.paso("gRPC StreamKitchenOrders sin credencial y con una inventada → UNAUTHENTICATED", grpcR.sinCredencial === "UNAUTHENTICATED" && grpcR.credencialFalsa === "UNAUTHENTICATED", JSON.stringify(grpcR));
    const puertos = D.docker(["ps", "--filter", "name=fk-", "--format", "{{.Names}}\t{{.Ports}}"], { permitirFallo: true }).stdout.trim();
    const publicos = puertos.split(/\r?\n/).filter((l) => /->/.test(l)).map((l) => l.split("\t")[0]);
    const permitidos = ["fk-frontend", "fk-gateway", "fk-servipag", "fk-correo", "fk-vault"];
    const extra = publicos.filter((n) => !permitidos.includes(n));
    const vaultLocal = !/fk-vault\t.*0\.0\.0\.0:8200/.test(puertos);
    P.paso("Solo frontend, gateway y simuladores publican puertos (Vault solo en 127.0.0.1)", extra.length === 0 && vaultLocal, `publican: ${publicos.join(", ")}${extra.length ? `; NO PERMITIDOS: ${extra.join(", ")}` : ""}`);
    P.evidencia("salida", "sondas.json", { desde: `fk-${desde} (red backend)`, url: url.replace(id, id.slice(0, 8) + "…"), sinCredencial: s1, credencialFalsa: s2, jwtForjado: { ...s3, huella: null }, grpc: grpcR }, "Resultado de las sondas desde dentro de la red interna");
    P.evidencia("salida", "puertos-publicados.txt", puertos, "docker ps: puertos publicados por cada contenedor");
    await esperar(600);
    const lineas = D.logs("orders", ctx.desde).filter((l) => /intruso-|grpc-sin|grpc-cre|RECHAZADO/.test(l)).slice(-30);
    P.evidencia("log", "orders-rechazos.txt", lineas.join("\n"), "fk-orders: [RECHAZADO] para cada intento");
    P.vincular("cid=intruso-sin-credencial", "cid=intruso-credencial-falsa", "cid=intruso-jwt-forjado");
    return { ok: todoOk(P), observado: resumen(P) };
  },
};
