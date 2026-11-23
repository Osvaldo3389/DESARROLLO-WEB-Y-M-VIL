<!DOCTYPE html>
<html lang="es">

<head>
    <title>Mi cuenta | Fukusuke Sushi-Delivery</title>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">

    <link href="vendor/bootstrap/dist/css/bootstrap.min.css" rel="stylesheet">
    <script src="vendor/bootstrap/dist/js/bootstrap.bundle.min.js"></script>

    <link href="css/paleta-de-colores.css" rel="stylesheet">
    <link href="css/estilos.css" rel="stylesheet">
</head>

<body>

    <nav class="navbar navbar-expand-lg navbar-dark">
        <div class="container">
            <a class="navbar-brand" href="index.php"><img src="img/logo-fukusuke.png" alt="Fukusuke"> FUKUSUKE</a>
            <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#menuPrincipal" aria-controls="menuPrincipal" aria-expanded="false" aria-label="Abrir menú">
                <span class="navbar-toggler-icon"></span>
            </button>
            <div class="collapse navbar-collapse" id="menuPrincipal">
                <ul class="navbar-nav ms-auto align-items-lg-center">
                    <li class="nav-item"><a class="nav-link" href="index.php">Inicio</a></li>
                    <li class="nav-item"><a class="nav-link" href="menu.php">Carta</a></li>
                    <li class="nav-item"><a class="nav-link" href="nosotros.php">Nosotros</a></li>
                    <li class="nav-item"><a class="nav-link" href="contacto.php">Contacto</a></li>
                    <li class="nav-item"><a class="nav-link boton-ingresar" href="registro.php">Ingresar / Registrarme</a></li>
                    <li class="nav-item"><a class="nav-link carrito-link" href="carrito.php">🛒 Carrito <span id="contador-carrito" class="carrito-contador">0</span></a></li>
                </ul>
            </div>
        </div>
    </nav>

    <section class="seccion">
        <div class="container" style="max-width: 900px;">
            <div class="seccion-titulo">
                <h2>Mi cuenta</h2>
                <p>Tu usuario, tu rol y lo que ese rol puede hacer en el sistema.</p>
            </div>
            <div id="aviso-cuenta" class="alerta-radio mb-3 d-none"></div>
            <div id="sin-sesion" class="d-none"><p class="text-muted">Ingresa para ver tu cuenta. <a href="registro.php">Ingresar</a></p></div>
            <div class="row g-4 d-none" id="contenido-cuenta">
                <div class="col-lg-6">
                    <div class="tarjeta-formulario">
                        <h5>Datos de acceso</h5>
                        <dl class="row mb-0 small" id="datos-cuenta"></dl>
                    </div>
                </div>
                <div class="col-lg-6">
                    <div class="tarjeta-formulario" id="tarjeta-clave">
                        <h5>Cambiar contraseña</h5>
                        <form onsubmit="return cambiarClave(event)">
                            <input type="text" id="cc-usuario" autocomplete="username" class="d-none" readonly>
                            <label class="form-label small mb-0" for="cc-actual">Contraseña actual (o la temporal que te entregaron)</label>
                            <input class="form-control mb-2" id="cc-actual" type="password" autocomplete="current-password" required>
                            <label class="form-label small mb-0" for="cc-nueva">Nueva contraseña (mín. 10 caracteres, sin tu usuario)</label>
                            <input class="form-control mb-2" id="cc-nueva" type="password" minlength="10" autocomplete="new-password" required>
                            <label class="form-label small mb-0" for="cc-repetir">Repite la nueva contraseña</label>
                            <input class="form-control mb-3" id="cc-repetir" type="password" minlength="10" autocomplete="new-password" required>
                            <button class="btn-principal w-100" style="color:#fff;">Guardar contraseña</button>
                        </form>
                    </div>
                </div>
                <div class="col-12">
                    <div class="tarjeta-formulario">
                        <h5>Permisos de tu rol</h5>
                        <p class="small text-muted mb-2">Se guardan en la base de datos (tabla <code>rol_permisos</code>). El servidor revisa cada permiso en cada solicitud: si un botón no aparece es porque tu rol no lo tiene, y aunque se llame directo a la API la respuesta es 403.</p>
                        <ul class="mb-0" id="lista-permisos"></ul>
                    </div>
                </div>
            </div>
        </div>
    </section>

    <footer>
        <div class="container">
            <div class="copyright">&copy; 2026 Fukusuke Sushi-Delivery. Todos los derechos reservados.</div>
        </div>
    </footer>

    <script src="js/config.js"></script>
    <script src="js/api.js"></script>
    <script src="js/carrito.js"></script>
    <script>
        // S34 (mi cuenta) y S33 (cambiar contraseña). Con contraseña temporal pendiente el gateway solo deja usar esta página.
        const aviso = document.getElementById("aviso-cuenta");
        const params = new URLSearchParams(location.search);
        const TIPO = { CLIENTE: "Cliente", TRABAJADOR: "Trabajador", JEFE: "Jefe" };
        const fecha = (f) => f ? new Date(String(f).replace(" ", "T") + (String(f).endsWith("Z") ? "" : "Z")).toLocaleString("es-CL") : "—";
        function mostrarAviso(t, error) {
            aviso.classList.remove("d-none");
            aviso.classList.toggle("alerta-error", !!error);
            aviso.textContent = t;
        }

        async function cargarCuenta() {
            let c;
            try { c = await Api.pedir("GET", "/auth/me"); } catch (e) {
                document.getElementById("sin-sesion").classList.remove("d-none");
                return;
            }
            document.getElementById("contenido-cuenta").classList.remove("d-none");
            document.getElementById("cc-usuario").value = c.usuario || c.email;
            document.getElementById("datos-cuenta").innerHTML = [
                ["Usuario", c.usuario], ["Nombre", c.nombre], ["Correo", c.email],
                ["Rol", `${c.rolNombre} (${TIPO[c.tipo] || c.tipo})`], ["Último acceso", fecha(c.ultimoAcceso)],
                ["Contraseña cambiada", c.claveCambiadaEn ? fecha(c.claveCambiadaEn) : "nunca"],
            ].map(([k, v]) => `<dt class="col-5">${k}</dt><dd class="col-7">${escapar(v)}</dd>`).join("");
            document.getElementById("lista-permisos").innerHTML = c.detallePermisos.length
                ? c.detallePermisos.map(p => `<li><code>${escapar(p.permiso)}</code> — ${escapar(p.descripcion)}</li>`).join("")
                : "<li>Sin permisos asignados.</li>";
            if (c.debeCambiarClave || params.get("cambiar")) {
                mostrarAviso(c.debeCambiarClave
                    ? "Estás usando una contraseña temporal. Por seguridad debes cambiarla antes de seguir usando el sistema."
                    : "Cambia tu contraseña.", c.debeCambiarClave);
                document.getElementById("cc-actual").focus();
            }
        }

        async function cambiarClave(e) {
            e.preventDefault();
            const actual = document.getElementById("cc-actual").value;
            const nueva = document.getElementById("cc-nueva").value;
            if (nueva !== document.getElementById("cc-repetir").value) { mostrarAviso("Las contraseñas nuevas no coinciden.", true); return false; }
            try {
                const s = await Api.pedir("POST", "/auth/password", { actual, nueva });
                Sesion.guardar(s);
                e.target.reset();
                mostrarAviso("Contraseña actualizada. Se cerraron tus otras sesiones.");
                setTimeout(() => { window.location = Sesion.destinoPorRol(s.rol); }, 1200);
            } catch (err) { mostrarAviso(err.message, true); }
            return false;
        }

        cargarCuenta();
    </script>
</body>

</html>
