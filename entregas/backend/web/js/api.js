// Cliente de la API de Fukusuke: todas las llamadas pasan por el API Gateway (mismo origen, o el contenedor del gateway
// definido en js/config.js cuando el frontend corre en su propio contenedor).
// La sesión vive en cookies HttpOnly (el JavaScript no puede leer los tokens).
// Este archivo solo guarda en sessionStorage el nombre, el usuario y el rol para pintar el menú (los permisos
// reales los decide el servidor con fk_auth.rol_permisos; ocultar un botón no es control de acceso).
const Api = (() => {
    const BASE = (window.FUKUSUKE_API_URL || "") + "/api/v1";
    // "include" envía las cookies de sesión también cuando el gateway está en otro puerto del mismo host (demo en contenedores)
    const CRED = window.FUKUSUKE_API_URL ? "include" : "same-origin";
    const CATEGORIAS = { rolls: "Rolls", temaki: "Temaki", sashimi: "Sashimi", combos: "Combos", entradas: "Entradas", bebidas: "Bebidas" };

    const leerCookie = (n) => {
        const m = document.cookie.match(new RegExp("(?:^|; )" + n + "=([^;]*)"));
        return m ? m[1] : "";
    };

    // La cookie anti-CSRF la entrega el gateway; si la página viene de otro contenedor, se pide antes del primer envío
    async function asegurarCsrf() {
        if (!leerCookie("fk_csrf")) await fetch(BASE + "/csrf", { credentials: CRED });
    }

    async function pedir(method, ruta, body, headers = {}, reintentar = true) {
        const h = { ...headers };
        if (method !== "GET") await asegurarCsrf();
        if (body !== undefined) h["Content-Type"] = "application/json";
        if (method !== "GET") h["X-CSRF-Token"] = leerCookie("fk_csrf");
        const r = await fetch(BASE + ruta, {
            method, headers: h, credentials: CRED,
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        let data = null;
        try { data = await r.json(); } catch (e) { data = null; }
        if (r.status === 401 && reintentar && data && data.error && data.error.code === "TOKEN_EXPIRED") {
            const rr = await fetch(BASE + "/auth/refresh", { method: "POST", credentials: CRED,
                headers: { "Content-Type": "application/json", "X-CSRF-Token": leerCookie("fk_csrf") }, body: "{}" });
            if (rr.ok) return pedir(method, ruta, body, headers, false);
            Sesion.limpiar();
        }
        // contraseña temporal pendiente: el gateway solo deja usar "Mi cuenta" hasta cambiarla
        if (r.status === 403 && data && data.error && data.error.code === "PASSWORD_CHANGE_REQUIRED" && !location.pathname.endsWith("cuenta.php")) {
            window.location = "cuenta.php?cambiar=1";
        }
        if (!r.ok) {
            const e = new Error((data && data.error && data.error.message) || ("Error " + r.status));
            e.status = r.status;
            e.code = data && data.error && data.error.code;
            e.data = data;
            throw e;
        }
        return data;
    }

    // Carta desde el backend (S01) con la misma forma que usaba datos-productos.js
    async function cargarCarta() {
        const r = await pedir("GET", "/products?size=50");
        return r.items.map((p) => ({
            id: p.id, nombre: p.nombre, precio: p.precio, categoria: p.categoria,
            categoriaNombre: CATEGORIAS[p.categoria] || p.categoria, piezas: p.formato, imagen: p.imagen, descripcion: p.descripcion,
        }));
    }

    const graphql = (operationName, variables) => pedir("POST", "/graphql", { operationName, variables });
    const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
        (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));

    // Descarga un archivo protegido (PDF o Excel) con la sesión actual y lo guarda con su nombre
    async function descargar(ruta, nombre, reintentar = true) {
        const r = await fetch(BASE + ruta, { credentials: CRED });
        if (r.status === 401 && reintentar) {
            const rr = await fetch(BASE + "/auth/refresh", { method: "POST", credentials: CRED,
                headers: { "Content-Type": "application/json", "X-CSRF-Token": leerCookie("fk_csrf") }, body: "{}" });
            if (rr.ok) return descargar(ruta, nombre, false);
        }
        if (!r.ok) {
            let msg = "Error " + r.status;
            try { const d = await r.json(); msg = (d.error && d.error.message) || msg; } catch (e) { /* sin detalle */ }
            const e = new Error(msg); e.status = r.status; throw e;
        }
        const cd = r.headers.get("Content-Disposition") || "";
        const m = /filename="([^"]+)"/.exec(cd);
        const blob = await r.blob();
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = (m && m[1]) || nombre;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }

    // Arma las <option> de un <select> recorriendo el arreglo data de la respuesta (técnica de la práctica de la
    // Semana 3 del curso: createElement + setAttribute + innerText). No usa innerHTML, así un texto que venga del
    // servidor nunca se interpreta como HTML.
    function llenarSelect(cmb, data, campoValor = "id", campoTexto = "nombre") {
        cmb.replaceChildren();
        data.forEach((item) => {
            const opt = document.createElement("option");
            opt.setAttribute("value", item[campoValor]);
            opt.innerText = item[campoTexto];
            cmb.appendChild(opt);
        });
    }

    // Comunas con despacho (S39, GET /api/v1/comunas → {status, message, data}). Llena el <select> de comuna y, al
    // elegir una, completa provincia y región. Si la API no responde, deja la comuna del local para no bloquear el formulario.
    const RESPALDO_COMUNAS = [{ id: "maipu", nombre: "Maipú", provincia: "Santiago", region: "Metropolitana" }];
    async function cargarComunas(idComuna, idProvincia, idRegion) {
        const cmb = document.getElementById(idComuna);
        const prov = document.getElementById(idProvincia);
        const reg = document.getElementById(idRegion);
        let comunas;
        try {
            const mods = await modulos();
            if (mods && !mods.includes("orders")) throw new Error("módulo de pedidos no desplegado en esta demo");
            const r = await pedir("GET", "/comunas");
            if (r === null || typeof r !== "object" || r.status !== 200 || !Array.isArray(r.data) || r.data.length === 0) {
                throw new Error((r && r.message) || "respuesta inesperada");
            }
            comunas = r.data;
        } catch (err) {
            comunas = RESPALDO_COMUNAS;
            cmb.title = "No se pudo cargar la lista de comunas (" + err.message + "); se muestra la del local.";
        }
        const elegida = cmb.value;
        llenarSelect(cmb, comunas, "nombre", "nombre");
        if (comunas.some((c) => c.nombre === elegida)) cmb.value = elegida;
        const completar = () => {
            const c = comunas.find((x) => x.nombre === cmb.value);
            const conocida = !!(c && c.provincia && c.region);
            if (conocida) { prov.value = c.provincia; reg.value = c.region; }
            prov.readOnly = reg.readOnly = conocida;
        };
        cmb.onchange = completar;
        completar();
        return comunas;
    }

    // Módulos desplegados en el gateway (demo modular). Si no responde, se asume el sistema completo.
    async function modulos() {
        try { const r = await fetch(BASE + "/modulos", { credentials: CRED }); if (r.ok) return (await r.json()).modulos; } catch (e) { /* completo */ }
        return null;
    }

    // URL completa de una ruta de la API (para EventSource) y si se envían las cookies a otro origen
    const url = (ruta) => BASE + ruta;
    const conCookies = CRED === "include";

    return { pedir, cargarCarta, graphql, uuid, descargar, llenarSelect, cargarComunas, modulos, url, conCookies, CATEGORIAS };
})();

const Sesion = {
    actual() {
        try { return JSON.parse(sessionStorage.getItem("fukusukeSesion")); } catch (e) { return null; }
    },
    guardar(s) { sessionStorage.setItem("fukusukeSesion", JSON.stringify({ nombre: s.nombre, rol: s.rol, usuario: s.usuario, debeCambiarClave: !!s.debeCambiarClave })); },
    limpiar() { sessionStorage.removeItem("fukusukeSesion"); sessionStorage.removeItem("fukusukePedido"); },
    // se entra con nombre de usuario o con correo
    async iniciar(usuario, password) {
        const s = await Api.pedir("POST", "/auth/login", { usuario, password });
        this.guardar(s);
        return s;
    },
    async cerrar() {
        try { await Api.pedir("POST", "/auth/logout", {}); } catch (e) { /* sin sesión */ }
        this.limpiar();
        window.location = "index.php";
    },
    destinoPorRol(rol) {
        return { ADMIN: "admin.php", DUENO: "admin.php#reporte", DESPACHO: "despacho.php" }[rol] || "menu.php";
    },
    destino(s) { return s.debeCambiarClave ? "cuenta.php?cambiar=1" : this.destinoPorRol(s.rol); },
};

const escapar = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Menú: muestra el nombre y el acceso del rol cuando hay sesión
document.addEventListener("DOMContentLoaded", () => {
    const s = Sesion.actual();
    const boton = document.querySelector(".boton-ingresar");
    if (!s || !boton) return;
    boton.textContent = "Salir (" + s.nombre.split(" ")[0] + ")";
    boton.href = "#";
    boton.addEventListener("click", (e) => { e.preventDefault(); Sesion.cerrar(); });
    const cuenta = document.createElement("li");
    cuenta.className = "nav-item";
    cuenta.innerHTML = '<a class="nav-link" href="cuenta.php">Mi cuenta</a>';
    boton.parentElement.parentElement.insertBefore(cuenta, boton.parentElement);
    if (s.rol !== "CLIENTE") {
        const li = document.createElement("li");
        li.className = "nav-item";
        li.innerHTML = s.rol === "DESPACHO"
            ? '<a class="nav-link" href="despacho.php">Despacho</a>'
            : '<a class="nav-link" href="admin.php">Panel</a>';
        boton.parentElement.parentElement.insertBefore(li, boton.parentElement);
    }
});
