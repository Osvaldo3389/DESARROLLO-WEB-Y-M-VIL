# Fukusuke Sushi-Delivery — Backend seguro + página (Evaluaciones Unidad 2 y Unidad 3)

Backend de microservicios para el **Caso 19 (Fukusuke Sushi-Delivery)** con MySQL + MongoDB. Usa los **datos del frontend de la
Evaluación 1** (la carta son los mismos 11 productos con los mismos precios) y funciona solo
(API + pruebas automáticas). La carpeta `web/` trae la misma página en versión v1.1, conectada a la API.

```
entregas/
├── frontend/   ← Evaluación 1: el frontend tal como se entregó (PHP + Bootstrap; funciona solo, sin backend)
└── backend/    ← Evaluación 2: este proyecto (microservicios, gateways, base de datos, scripts, pruebas, docs/)
    └── web/    ← la página v1.1 conectada a la API; el gateway la sirve en https://localhost:8443
```
Equipo: **Osvaldo Caraccioli · Benjamín Orellana** — Desarrollo web y móvil, UNAB.

---

## ▶ Evaluación Unidad 3: integración completa y validación con evidencias

**Despliegue E3** (`docker-compose.e3.yml`): todos los componentes reales en contenedores — frontend, API Gateway, Auth
Service, **HashiCorp Vault en modo servidor como administrador de secretos**, GraphQL Gateway, inventory, orders
(+ gRPC), clients, payments, analytics y audit (MongoDB), MySQL. Dobles de prueba declarados: simulador de Servipag y de correo.

Requisitos: **Docker Desktop** encendido y **Node.js 20.19+**. En Windows, doble clic:

| Archivo | Qué hace |
|---|---|
| `e3-desplegar.bat` | Genera los secretos de desarrollo que falten, levanta Vault (lo inicializa la 1.ª vez, deshace el sellado, activa KV v2, AppRole y su bitácora de auditoría), carga los secretos, crea un AppRole por servicio y levanta todo. Página: http://localhost:8080 |
| `e3-probar.bat RUN02` | Ejecuta el protocolo de validación (`tests/e3`, pruebas PR01–PR22) desde el frontend (Playwright, escritorio 1366×768 y móvil 390×844) y la API; deja las evidencias en `evidencias/RUN02/` (`registro.md`, `indice.csv`, capturas, red, logs por `X-Correlation-Id`, consultas a la BD) |
| `e3-restaurar.bat` | Vuelve al estado inicial de datos (carta real, cuentas del local y cliente de prueba); Vault se conserva |
| `e3-rotacion.bat` | **C5:** rota `payments-orders-token` en Vault mientras un ciclo de compra + pago sigue corriendo (resultado en `evidencias/C5/`) |
| `e3-minimo-privilegio.bat` | **C5:** AppRole por servicio (lee lo suyo 200, lo ajeno 403), `/run/secrets` de cada contenedor, usuarios de MySQL/MongoDB y red |
| `e3-escanear-secretos.bat` | **C5:** busca los valores de `secrets/` (también versiones rotadas) en el repositorio, todo el historial git, logs, auditoría de Vault e imagen |
| `e3-estado.bat` · `e3-logs.bat` · `e3-detener.bat [borrar]` | Estado (contenedores y versiones de cada secreto, sin valores), logs y detener |

Después de reiniciar el PC Vault queda **sellado**: vuelve a ejecutar `e3-desplegar.bat` (deshace el sellado con la llave
guardada en `secrets/vault/operador.json`, que nunca se sube a git).

**Resultados (versión final `10c6689`):** RUN02 y RUN04, ambas desde el estado inicial restaurado, 22/22 pruebas aprobadas.
RUN01 (línea base) quedó 19/22; sus incidencias INC01 e INC02 se corrigieron en `d7afd07`. RUN03 se conserva pero no cuenta
(se lanzó sin restaurar, ver `evidencias/RUN03/NOTA.md`). Índice: [`evidencias/README.md`](evidencias/README.md);
consolidación e indicadores: `node tests/e3/consolidar.js`. Informe, matriz y anexo C5 en `docs/`.

### Ciclo de vida de los secretos (recuperación del criterio C5 de la E2)

* **Administrador:** Vault en modo servidor con almacenamiento persistente (volumen `vault-data`) y auditoría
  (`/vault/logs/audit.log`, valores en HMAC). Cada servicio recibe como Docker secret **solo** su `role-id` y `secret-id`
  y lee por la red interna `secretos` únicamente sus referencias (política `fk-<servicio>`, `shared/mapa-secretos.js`).
  El operador usa un token con la política `fk-operador` (rotar y ver versiones), no el token raíz.
* **Rotación sin corte** (`scripts/rotar-secreto.js <ref> --gracia 120`): versión nueva en Vault con la anterior aceptada
  solo durante la gracia; `SIGHUP` primero al servicio que verifica y luego al que llama; además los servicios releen sus
  secretos cada 30 s (`SECRETS_TTL_MS`) y, ante una credencial desconocida o un 401 de servicio, releen y reintentan una vez.
  Vencida la gracia la credencial anterior se rechaza (`[RECHAZADO] … credencial ANTERIOR … revocada`).
* **En los logs** solo aparecen referencia, versión y huella (8 hex de SHA-256), nunca el valor.

---

## ▶ Cómo correrlo en tu PC (Windows con XAMPP, sin Docker)

**Necesitas:**

1. **Node.js 20.19 o superior** (sirve la versión LTS actual) → https://nodejs.org (botón "LTS"). Al instalar, deja todo por defecto.
2. **MySQL encendido.** Con XAMPP: abre el *XAMPP Control Panel* y presiona **Start** en **MySQL**
   (Apache NO hace falta). También sirve MySQL 8 instalado aparte.
3. **MongoDB encendido** (Community Server 7 o superior) → https://www.mongodb.com/try/download/community.
   El instalador lo deja como servicio de Windows ("MongoDB Server") que parte solo; si no, *Servicios → MongoDB Server → Iniciar*.
   Para mirar las bases: **MongoDB Compass** (viene con el instalador) → conectar a `mongodb://localhost:27017`.

**Primera vez (una sola vez):** doble clic en **`instalar.bat`**
→ instala las dependencias, crea el archivo `.env`, genera los secretos de desarrollo,
crea las bases de datos con un usuario por servicio (5 en MySQL y 2 en MongoDB) y carga **la carta real del local,
las cuentas del personal y un cliente de prueba** (sin pedidos inventados: esos se crean usando la página).
Al final escribe **`CUENTAS.txt`** con los usuarios y contraseñas para entrar (ese archivo no se sube a git).

**Cada vez que quieras usarlo:** doble clic en **`iniciar.bat`**
→ levanta todo y abre **https://localhost:8443** en el navegador.
Para detenerlo: cierra esa ventana negra o presiona `Ctrl + C`.

**Para probar que todo funciona:** con `iniciar.bat` abierto, doble clic en **`probar.bat`** → hace un pedido con el
cliente de prueba, lo paga en el simulador, descarga la boleta en PDF y el reporte en PDF/Excel, revisa la bitácora
y cuenta los documentos en MongoDB (deja 1 pedido pagado de ese cliente).

**¿Ya lo tenías instalado de antes?** Vuelve a hacer doble clic en `instalar.bat` (o `npm run setup`): aplica las
migraciones nuevas (por ejemplo `db/orders/V2__idempotencia_pedidos.sql`) **sin borrar tus datos**.

> El navegador mostrará *"La conexión no es privada"* porque el certificado HTTPS es de desarrollo.
> Haz clic en **Avanzado → Continuar a localhost**. (Opcional: instala `secrets/tls-ca-cert` como CA de confianza para que no aparezca.)

### Desde la terminal (Windows, macOS o Linux)

```bash
npm install
npm run setup        # .env + secretos + bases de datos + carta y cuentas del local (sin datos ficticios)
npm start            # página + API en https://localhost:8443  (Ctrl+C para detener)
npm run humo         # (en otra terminal) prueba rápida de punta a punta
npm run cuentas      # vuelve a mostrar los usuarios y contraseñas
```

| Qué | Dónde |
|---|---|
| **Página de Fukusuke** (frontend + API) | https://localhost:8443 |
| Bandeja de correos de prueba (verificación de cuenta, boletas, claves del personal) | http://localhost:8025 — o el **correo real** con Resend (ver abajo) |
| Pasarela Servipag de prueba (aprobar / rechazar pagos) | http://localhost:8090 |
| Logs de cada servicio | carpeta `.run/logs/` |
| Bases MongoDB (ventas para reportes y bitácora) | MongoDB Compass → `mongodb://localhost:27017` → `fk_analytics` y `fk_auditoria` |

**Cuentas para entrar** — se entra con el **nombre de usuario o el correo** + contraseña (las contraseñas se generan al
instalar; míralas en `CUENTAS.txt` o con `npm run cuentas`):

| Usuario | Correo | Tipo · rol | Qué puede hacer |
|---|---|---|---|
| `cliente` | cliente@fukusuke.cl | Cliente · CLIENTE | Comprar, pagar, ver y **descargar su boleta en PDF** (solo lo suyo) |
| `despacho` | despacho@fukusuke.cl | Trabajador · DESPACHO | Panel de despacho: cola de pedidos y estados |
| `admin` | admin@fukusuke.cl | Trabajador · ADMIN | Panel admin: **pedidos en curso**, productos, depósitos, **lista de clientes**, usuarios, **dar privilegios a los roles**, reporte y **bitácora** |
| `dueno` | dueno@fukusuke.cl | Jefe · DUENO | **Pedidos en curso**, reporte de ventas con **descarga en PDF / Excel**, bitácora, usuarios del personal y **privilegios** |

**Registro de clientes con correo:** en *Registro* el cliente escribe su correo, elige su nombre de usuario y su comuna
(lista de comunas con despacho que entrega la API, `GET /api/v1/comunas`) y recibe un correo
con el botón **Activar mi cuenta** (el enlace vence en 24 h); hasta activarla no puede entrar. Los trabajadores nuevos los crea
el ADMIN o el jefe (*Panel → Usuarios*) y les llega por correo su usuario y su contraseña temporal.

### Correos reales con Resend (la misma tecnología de ConviData)

Sin configurar nada, todos los correos llegan a la bandeja de prueba http://localhost:8025 (ahí se ve también la versión
HTML que recibiría el cliente). Para que lleguen al correo de verdad:

1. Crea una cuenta gratis en https://resend.com y una **API key** (empieza con `re_`).
2. Haz doble clic en **`configurar-correo.bat`** (o `npm run correo`): pega la API key (no se muestra en pantalla), elige el
   remitente y manda un correo de prueba. La key queda solo en `secrets/resend-api-key` (no se sube a git) y el remitente
   en `MAIL_FROM` del `.env`.
3. Reinicia Fukusuke.

Con el remitente de prueba `onboarding@resend.dev`, Resend **solo entrega al correo con que creaste la cuenta**; a otro
destinatario responde 403 y el correo queda en la bandeja de prueba (no se pierde). Para mandar a cualquier cliente,
verifica tu dominio en https://resend.com/domains y usa un remitente de ese dominio. Para reutilizar la API key de otro
proyecto tuyo (por ejemplo ConviData) sin copiarla a mano: `npm run correo -- --importar <ruta al .env de ese proyecto>`.
Para volver a la bandeja de prueba: `npm run correo -- --quitar`. Mientras no haya API key, la página avisa al registrarse
que el correo quedó en la bandeja de prueba y deja el enlace.

### Cómo funcionan los roles, permisos y credenciales (ideas tomadas de ConviData)

* **Todo queda en la base de datos MySQL `fk_auth`:** `cuentas` (usuario, correo, contraseña **solo como hash bcrypt**, rol,
  estado, intentos fallidos, último acceso, si debe cambiar la clave), `roles` (Cliente, Trabajador, Jefe), `permisos` y
  `rol_permisos` (qué puede hacer cada rol). Cada permiso tiene un **ámbito**: *solo cliente*, *solo personal* o *ambos*.
* **Cómo se aplica:** al entrar, el Auth Service lee los permisos del rol y los pone en el token; el API Gateway revisa el
  permiso de cada ruta (`gateway/routes.js`) y responde **403** si falta; además **cada servicio vuelve a revisar el mismo
  permiso**. Un cambio de permisos rige desde la próxima renovación de sesión de esas cuentas (máx. 15 min).
* **Dar privilegios desde la página:** el ADMIN o el jefe entran a *Panel → Roles y permisos*, marcan o desmarcan y
  presionan **Guardar** en la columna del rol (ej.: darle al jefe `clientes.ver` para que vea la lista de clientes). Reglas
  para que nadie se suba de privilegios: solo se dan o quitan permisos que **uno mismo tiene**; al rol Cliente no se le dan
  permisos del personal; el rol ADMIN no pierde `usuarios.administrar` ni `roles.administrar`; y solo se crean, cambian o
  restablecen cuentas de roles cuyos permisos uno también tiene (un jefe no puede crear un ADMIN). Todo queda en la bitácora.
* **Pedidos en curso y lista de clientes:** *Panel → Pedidos en curso* muestra los pedidos pagados, en preparación y en
  camino (del más antiguo al más nuevo, con filtro por estado); el nombre del cliente aparece solo si el rol tiene
  `clientes.ver`. *Panel → Clientes* lista a todos los clientes (RUN enmascarado) y permite buscarlos.
* **Contraseña temporal:** el ADMIN crea al trabajador con una clave temporal (si no escribe una, el sistema la genera y la
  muestra una sola vez). En el primer ingreso todo responde *"Debes cambiar tu contraseña temporal"* hasta cambiarla en
  **Mi cuenta**. El ADMIN también puede **Restablecer** la contraseña (desbloquea y cierra sesiones).
* **Bloqueo:** 5 intentos fallidos bloquean la cuenta 15 minutos. **Sesión única** para el personal: entrar en otro equipo
  cierra la sesión anterior.

### Si algo falla

| Mensaje | Solución |
|---|---|
| `No se pudo conectar a MySQL en 127.0.0.1:3306` | Enciende MySQL en XAMPP. Si usa otro puerto, cámbialo en `DB_PORT` del archivo `.env`. |
| `No se pudo conectar a MongoDB en 127.0.0.1:27017` | *Servicios de Windows → MongoDB Server → Iniciar*. Si usa otro puerto, cámbialo en `MONGO_PORT` del archivo `.env`. |
| MongoDB con usuarios activados (`--auth`) | Escribe en `.env` la línea `MONGO_ROOT_URI=mongodb://usuario:clave@127.0.0.1:27017/?authSource=admin` con tu usuario administrador y vuelve a correr `npm run setup`. |
| `MySQL rechazó al usuario "root"` | Tu MySQL tiene contraseña: escríbela en `DB_ROOT_PASSWORD` del archivo `.env` y vuelve a correr `npm run setup`. |
| `Puertos ocupados: 8443 ...` | Ya está corriendo en otra ventana (ciérrala o `npm stop`). Si es otro programa, cambia `GATEWAY_PORT` en `.env`. |
| `"node" no se reconoce como comando` | Instala Node.js (LTS) y abre una ventana nueva. |
| Quiero borrar los datos y empezar de cero | `npm run setup:reset` (borra TODO: pedidos, clientes y cambios en la carta) |

> **Importante:** abre la página por **https://localhost:8443**, no desde `htdocs` de XAMPP: el gateway sirve
> la página y la API desde el mismo origen (cookies seguras, anti-CSRF).

---

## Arquitectura

| Componente | Puerto | Naturaleza | Base de datos |
|---|---|---|---|
| `gateway` (API Gateway HTTPS; también sirve la página) | 8443 (Docker: **443**) | Borde | — |
| `auth` (Auth Service, JWT RS256 + JWKS) | 8086 | Seguridad | `fk_auth` |
| `inventory` | 8081 | Transaccional | `fk_inventory` |
| `orders` (+ servidor **gRPC** `KitchenOrders`) | 8082 · gRPC **50051** | Transaccional | `fk_orders` |
| `clients` | 8083 | Transaccional | `fk_clients` |
| `payments` (cajero virtual y boletas) | 8084 | Transaccional | `fk_payments` |
| `analytics` (reporte de ventas, exportación PDF/Excel) | 8085 | Analítica | **MongoDB** `fk_analytics` |
| `audit` (bitácora de acciones, idea tomada de ConviData) | 8087 | Trazabilidad | **MongoDB** `fk_auditoria` |
| `graphql` (GraphQL Gateway privado) | 4000 | Agregación | — |
| `servipag-sandbox`, `mail-sandbox` | 8090, 8025 | **Simuladores de proveedores externos** | — |

* En tu PC todos los servicios escuchan solo en `127.0.0.1`; en Docker los microservicios están en la red `backend` (`internal: true`), MySQL en `data` y solo el gateway publica un puerto.
* Cada servicio tiene **su esquema y su usuario de base de datos** (MySQL: solo SELECT/INSERT/UPDATE/DELETE sobre su esquema; MongoDB: rol `readWrite` solo sobre su base) y recibe **solo los secretos que necesita**. Las cuentas administradoras (root de MySQL y de MongoDB) solo las usa `npm run setup`.
* **Persistencia mixta:** pedidos, pagos, inventario, clientes y cuentas siguen en MySQL (transacciones); las ventas para reportes y la bitácora van a MongoDB (documentos, agregaciones, borrado automático de la bitácora a los 180 días con un índice TTL).
* **Bitácora:** el gateway registra cada acción que cambia datos, cada descarga y cada rechazo (401/403/429) con ruta, resultado, actor (id y rol) y la IP *hasheada*; sin datos personales. El ADMIN la ve en *Panel admin → Bitácora*.
* Rutas públicas: lista explícita R01–R42 en `gateway/routes.js` (todo lo demás responde 404/405); cada ruta con sesión pide un **permiso** que sale de `fk_auth.rol_permisos`. Nuevas: R32 bitácora, R33 reporte en PDF/Excel, R34 boleta en PDF, R35 cambiar contraseña, R36 mi cuenta, R37 restablecer contraseña, R38 roles y permisos, **R39 pedidos en curso** (S37), **R40 dar o quitar privilegios** (S38), **R41 comunas con despacho** (S39, pública), **R42 cola de cocina en vivo** (gRPC, ver abajo).
* **gRPC (contrato `proto/orders.proto`):** `orders` es servidor gRPC del servicio `fukusuke.orders.v1.KitchenOrders`
  (`StreamKitchenOrders`, *server streaming*, y `GetKitchenOrder`). El **API Gateway es el cliente gRPC**: en
  `GET /api/v1/orders/kitchen-stream` (R42, permiso `despacho.gestionar`) abre el stream y reenvía cada evento al
  navegador como Server-Sent Events. Así la pantalla de despacho recibe al instante `NUEVO` (pedido pagado),
  `CAMBIO_ESTADO` y `SALE_DE_COLA` (entregado o anulado) en vez de consultar cada 10 s; si el stream no está
  disponible, vuelve sola a la consulta GraphQL. El puerto 50051 solo existe en la red interna; cada llamada lleva
  en la *metadata* la credencial de servicio `gw-orders-token` (comparada en tiempo constante) y el JWT del usuario
  con el permiso `despacho.gestionar`, si no responde `UNAUTHENTICATED` / `PERMISSION_DENIED`.
* **Ideas de las prácticas del curso (Semana 3):** `GET /api/v1/comunas` responde con el formato `{status, message, data}` de `practica1.js`, y la página arma el `<select>` de comuna recorriendo `data` con `createElement` / `setAttribute` / `innerText` como en `practica2.js` (sin `innerHTML`); si la API no responde, `try/catch` deja la comuna del local (`js/api.js` → `llenarSelect` y `cargarComunas`).
* Correos: `shared/correo.js` usa **Resend** (API HTTP, como ConviData) si existe el secreto `resend-api-key`; si no, el simulador `mail-sandbox`. Lo usan clients (verificación de cuenta), payments (boleta) y auth (usuario y clave temporal del personal).
* Compatible con **MySQL 8** y **MariaDB 10.4+** (la de XAMPP).

## Demo modular en contenedores (integración de punta a punta por módulo)

Cada semana se muestra **un módulo integrado de punta a punta**, con un contenedor por pieza. El módulo 1 es
**Login + Productos** (con creación de cuentas):

```
navegador → fk-frontend (Apache, :8080) → fk-gateway (API Gateway, :8000) → fk-auth (Auth Service) → fk-inventory (backend) → fk-mysql
                                                                         └→ fk-clients (registro de clientes) → fk-correo (correo de prueba, :8025)
```

El módulo 2 es **Pedidos + pago + despacho en vivo (gRPC)**; agrega 4 contenedores:

```
cliente: carrito → fk-gateway → fk-auth → fk-orders (crea el pedido) → fk-mysql
         pago    → fk-gateway → fk-payments → fk-servipag (:8090, simulador) → aviso firmado → fk-gateway → fk-payments → fk-orders (PAGADO)
despacho: pantalla → fk-gateway ══gRPC StreamKitchenOrders══> fk-orders :50051   (cada evento vuelve al navegador por SSE)
boleta:  fk-gateway → fk-graphql → orders + inventory + payments
```

Requisito: **Docker Desktop** encendido. En Windows basta con doble clic:

| Archivo | Qué hace |
|---|---|
| `demo-modulo1.bat` | Construye y levanta los contenedores del módulo y abre http://localhost:8080 |
| `demo-modulo2.bat` | Igual, con el módulo 2: orders (servidor gRPC), payments, graphql y el simulador de Servipag |
| `demo-grpc.bat` | Prueba automática del módulo 2 (10 pasos): gRPC directo sin credencial o con una falsa → `UNAUTHENTICATED`, cliente sin permiso → 403, compra + pago en Servipag → la cocina recibe `NUEVO` al instante, despacho lo lleva a `ENTREGADO` |
| `demo-cuentas.bat` | Muestra los usuarios de la demo (admin, dueno, despacho, cliente) y sus contraseñas iniciales, y cómo crear cuentas nuevas |
| `demo-logs.bat` | Una ventana de log por contenedor: frontend, gateway, auth, backend y lo que los backend hacen en MySQL |
| `demo-logs-juntos.bat` | Todos los logs en una ventana (cada línea con el nombre de su contenedor) |
| `demo-intruso.bat` | Un contenedor "intruso" intenta saltarse la seguridad (4 intentos) y todos quedan `[RECHAZADO]` en los logs |
| `demo-traza.bat` | Pega el `X-Correlation-Id` que muestra el navegador y sigue esa llamada por gateway → auth → backend → BD |
| `demo-ver-bd.bat` | Muestra la tabla `fk_inventory.productos` dentro del contenedor MySQL |
| `demo-detener.bat` | Detiene la demo (`demo-detener.bat borrar` además borra la base) |

Qué deja cada contenedor en su log (formato legible, `LOG_FORMAT=pretty` y `LOG_DETALLE=on`):

- **fk-gateway**: `==> PUT /api/v1/products/... recibido desde http://localhost:8080`, `-> Auth Service: validar sesión y permiso`,
  `<- Auth Service: sesión VÁLIDA ... permiso productos.administrar CONCEDIDO`, `-> enrutando ... a inventory con la credencial 'gw-inventory-token'`.
- **fk-auth**: `AUTENTICACIÓN [OK] firma RS256 válida ...`, `AUTORIZACIÓN [CONCEDIDA] ... (fk_auth.rol_permisos)` o `[DENEGADA]`; `LOGIN [OK]`.
- **fk-inventory**: `[OK] Credencial de servicio verificada: llamador=gateway, coincide con el secreto 'gw-inventory-token'`
  (o `[RECHAZADO] ... no coincide con ninguno de mis secretos`), `BD fk_inventory: MODIFICA UPDATE productos -> 1 fila(s) afectada(s)`.
- **fk-orders (gRPC)**: `gRPC StreamKitchenOrders: [OK] credencial de servicio verificada, llamador=gateway`,
  `SNAPSHOT de N pedido(s) en cola leídos de fk_orders.pedidos`, `-> NUEVO: pedido c568… (PAGADO) enviado a 1 pantalla(s)`
  o `[RECHAZADO] llamada SIN credencial de servicio -> UNAUTHENTICATED`. En **fk-gateway**: `-> gRPC KitchenOrders/StreamKitchenOrders
  a orders (orders:50051)` y `<- gRPC NUEVO pedido … -> reenviado al navegador`.
- Todas las líneas de una misma llamada llevan el mismo `cid=` (los 8 primeros caracteres del `X-Correlation-Id`).

Cómo se arma: `docker-compose.demo.yml` (perfiles por módulo, `MODULOS=auth,inventory` en el gateway) y
`demo/frontend/Dockerfile` (la página apunta al gateway con `js/config.js`). Las rutas de módulos no desplegados
responden `503 MODULO_NO_DESPLEGADO` y el panel oculta sus pestañas. Cada módulo nuevo agrega sus servicios con su
perfil (`pedidos` en el módulo 2) y su nombre en `MODULOS`.

## Puesta en marcha con Docker (opcional)

Requisitos: Docker Desktop y Node.js 20+ (solo para generar los secretos). Docker levanta su propio MySQL y MongoDB.

```bash
npm install
npm run secrets                                  # crea ./secrets (ignorada por git): tokens, claves, TLS de desarrollo
docker compose up -d --build                     # mysql + mongo → db-init → servicios → gateway (+ frontend en Apache/PHP)
docker compose --profile tools run --rm seed     # carta y cuentas del local (agregar "node scripts/seed.js --demo" para datos ficticios)
```

Abrir **https://localhost**. Detener: `docker compose down` (agregar `-v` para borrar la base de datos).

## Pruebas

Las pruebas automáticas usan **datos ficticios de prueba** (lo que pide la pauta: 201 clientes inventados y
1.000 pedidos históricos), separados de la base real. Úsalos en una base de pruebas, no en la que usas con datos reales:

```bash
npm run seed:demo    # carga los datos ficticios de prueba (una vez)
npm run start:bg     # levanta todo en segundo plano
npm test             # integración + seguridad (T01–T23, V1–V14) → tests/resultados/resultados.json
npm stop
```

Prueba del contrato gRPC en contenedores (no necesita MongoDB): `demo-modulo2.bat` y luego `demo-grpc.bat`
(`docker compose -f docker-compose.demo.yml --profile pruebas run --rm prueba-grpc`).

Opcionales: `python tests/ui/flujo_ui.py` (recorrido en el navegador con Playwright) y
`k6 run tests/load/fukusuke.js` (carga; ver encabezado del archivo).

## Documentación (`docs/`)

| Archivo | Qué contiene |
|---|---|
| `Fukusuke_Evaluacion2_Backend.docx` | Informe de los 10 módulos (matrices, contratos, permisos, rutas, secretos, GraphQL, gRPC, ADR, pruebas) y, en la versión 2, el despliegue por módulos en Docker Desktop (10.7) |
| `Fukusuke_Diagramas.drawio` | UML del dominio y del API Gateway, mapa de componentes, secuencia pedido-pago y despliegue (Docker y XAMPP) |
| `Fukusuke.dsl` | Modelo C4 en Structurizr DSL: contexto, contenedores, componentes, flujos F01–F04 (cada uno con su prueba) y despliegue. Para verlo: pegarlo en https://structurizr.com/dsl |
| `Fukusuke_Evaluacion3_Integracion.docx` | **E3:** informe de integración y validación (línea base, protocolo, integración incremental, ejecuciones, correcciones, análisis, recuperación C5, defensa y bitácora) |
| `Fukusuke_E3_Matriz_Trazabilidad.xlsx` | **E3:** matriz requisito → flujo → criterio → prueba → ejecución → evidencia, resultados con la regla de consolidación e indicadores con fórmulas |
| `Fukusuke_E2_Recuperacion_C5.docx` | Anexo breve: rotación con continuidad del pago, rechazo de la credencial anterior, mínimo privilegio y ausencia de secretos (criterio C5 de la E2) |

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run setup` | Crea `.env`, secretos, bases de datos/usuarios, carta y cuentas del local (no borra datos existentes) |
| `npm run setup:reset` | Igual, pero borra todos los datos antes |
| `npm run seed:demo` | Agrega los datos ficticios de prueba (para `npm test`, prueba de carga e informe) |
| `npm start` / `npm run start:bg` / `npm stop` | Levantar en primer plano / en segundo plano / detener |
| `node scripts/start.js --solo <servicio>` | (Re)iniciar un solo servicio (ej. `inventory`) |
| `npm test` | Pruebas de integración y seguridad |
| `npm run humo` / `probar.bat` | Prueba rápida de punta a punta sin datos ficticios (requiere el sistema corriendo) |
| `npm run cuentas` | Muestra los usuarios (nombre de usuario y correo) y contraseñas iniciales y reescribe `CUENTAS.txt` |
| `npm run correo` / `configurar-correo.bat` | Configura Resend (API key y remitente) y manda un correo de prueba; `--probar` solo prueba, `--quitar` vuelve a la bandeja de prueba |

## Secretos

Los servicios piden secretos **por referencia** a un `SecretProvider`:

* `SECRET_PROVIDER=file` (por defecto): carpeta `./secrets` en tu PC, o Docker secrets en `/run/secrets/<referencia>` (cada contenedor recibe solo los suyos).
* `SECRET_PROVIDER=vault`: HashiCorp Vault (KV v2 + AppRole por servicio). Opcional: `docker compose -f docker-compose.yml -f docker-compose.vault.yml up -d` y luego `scripts/vault-init.sh`.

La carpeta `secrets/`, el archivo `.env` y `CUENTAS.txt` están en `.gitignore`: **nunca se suben al repositorio**. Cada equipo genera los suyos con `npm run setup`.
Rotación (desde la E3): `node scripts/rotar-secreto.js <referencia>` escribe una versión nueva (Vault o archivo) sin reiniciar servicios; ver *Ciclo de vida de los secretos* arriba.
