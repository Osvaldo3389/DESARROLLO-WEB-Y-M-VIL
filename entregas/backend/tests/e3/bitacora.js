// Bitácora de integración (incrementos) e incidencias de la E3. La usan tests/e3/consolidar.js, el informe y la matriz.
// Cada incremento queda en un commit identificable; cada incidencia remite a la ejecución y la evidencia que la originó.

const LINEA_BASE = {
  version: "ec75ee7 (rama final, 01-12-2026) — entrega de la Evaluación 2 v2",
  integrado: [
    "Frontend PHP/Bootstrap conectado a la API (web/ v1.1): carta, registro con verificación de correo, carrito → pedido, pago Servipag (simulador), boleta por GraphQL, despacho en vivo por gRPC, panel admin.",
    "Demo modular en Docker Desktop: módulo 1 (login, productos, cuentas) y módulo 2 (pedidos, pago, gRPC) con frontend, gateway, auth, inventory, clients, orders, payments, graphql y MySQL.",
    "Suite de la E2 (npm test, T01–T23 y V1–V14) en modo local (XAMPP + MongoDB de Windows).",
  ],
  incompleto: [
    "analytics y audit (MongoDB) no estaban en ningún despliegue en contenedores: solo en modo local.",
    "Administrador de secretos: Vault solo en modo dev (no persistente) y opcional; por defecto Docker secrets de archivo.",
    "Rotación de secretos = regenerar el archivo y reiniciar los servicios (cortaba el servicio y no rechazaba la credencial anterior de forma demostrable). Brecha C5 de la E2 (nivel 3).",
    "Sin protocolo con criterios previos, ejecuciones identificadas ni evidencias vinculadas por identificador de correlación desde el frontend.",
  ],
  problemas: [
    "La boleta mostraba datos parciales de GraphQL como completos (solo console.warn) — detectado al revisar el contrato G01 (IT03).",
    "El despliegue de la demo y el de la E2 usan los mismos nombres de contenedor (fk-*) y puertos que la E3.",
  ],
};

// Incrementos (Etapa 3). estado: "integrado" | "corregido" | "pendiente"
const INCREMENTOS = [
  { id: "IT01", fecha: "2026-12-08", commit: "33f0790", flujo: "F13 (todos los servicios)", diferencia: "Los secretos quedaban fijos al arrancar; un servicio no podía aceptar una credencial nueva sin reiniciarse ni rechazar la anterior.",
    cambio: "SecretProvider con caché que vence (30 s), recarga por SIGHUP, versión vigente + anterior con gracia; verificadores HTTP y gRPC; llamadores con relectura ante 401; scripts/rotar-secreto.js.", prueba: "PR19, PR12", estado: "integrado", siguiente: "Vault en modo servidor (IT02)." },
  { id: "IT02", fecha: "2026-12-08", commit: "3ae2145", flujo: "F13; despliegue completo", diferencia: "No existía un despliegue en contenedores con todos los componentes ni un administrador de secretos persistente.",
    cambio: "docker-compose.e3.yml con todos los componentes reales; Vault modo servidor con auditoría; AppRole y política por servicio; token de operador acotado; e3-*.bat.", prueba: "PR20, PR21 (y todas)", estado: "integrado", siguiente: "Protocolo y ejecutor (IT04)." },
  { id: "IT03", fecha: "2026-12-08", commit: "c6bc3ef", flujo: "F05/F06 (G01 → boleta.php)", diferencia: "Contrato G01: el gateway GraphQL entrega 'errors' con datos parciales (INVENTORY_UNAVAILABLE) y la pantalla los ignoraba (presentaba la boleta como completa).",
    cambio: "boleta.php muestra 'Boleta incompleta…' y reintenta cuando la respuesta trae errores.", prueba: "PR08", estado: "integrado", siguiente: "Validar en RUN01." },
  { id: "IT04", fecha: "2026-12-08", commit: "cb63e2b", flujo: "Todos", diferencia: "—", cambio: "Protocolo PROTO-1.0 (16 requisitos, 13 flujos, CA01–CA22, PR01–PR22), ejecutor con evidencias, pruebas de rotación, mínimo privilegio y escaneo.",
    prueba: "PR01–PR22", estado: "integrado", siguiente: "Desplegar y ejecutar RUN01." },
  { id: "IT05", fecha: "2026-12-08", commit: "7d476c7", flujo: "Despliegue", diferencia: "Primer despliegue en Docker Desktop: 'compose down' de la demo no bajó los contenedores de sus perfiles y la E3 falló por nombre en uso (fk-servipag). Falla de despliegue, antes de RUN01.",
    cambio: "e3.js baja la demo y la E2 con --profile \"*\" y elimina restos del proyecto fukusuke-demo.", prueba: "Despliegue (02-desplegar)", estado: "corregido", siguiente: "RUN01." },
  { id: "IT06", fecha: "2026-12-08", commit: "d7afd07", flujo: "F01, F05 (dependencia caída)", diferencia: "INC01 e INC02 de RUN01 (ver incidencias).",
    cambio: "dns_opt timeout:1/attempts:1; circuito por destino en el gateway que se cierra con el /health del destino; mensaje al cliente sin detalles internos.", prueba: "PR02, PR07, PR08 + regresión completa (RUN02, RUN04)", estado: "corregido", siguiente: "Restaurar y ejecutar RUN02 y RUN04 (RUN03 sin restaurar, excluida)." },
  { id: "IT07", fecha: "2026-12-08", commit: "10c6689", flujo: "Protocolo", diferencia: "En RUN01 la espera de la interfaz interrumpió PR08 (quedó bloqueada en vez de registrar el resultado observado).",
    cambio: "PROTO-1.1: PR08 registra la boleta que no carga como paso fallido con captura. Sin cambios de criterio.", prueba: "PR08", estado: "integrado", siguiente: "RUN02." },
];

// Incidencias (Etapa 5)
const INCIDENCIAS = [
  { id: "INC01", origen: "RUN01 · PR02 (RUN01-E008, RUN01-E011) y PR08 (bloqueada)", prioridad: "Alta",
    sintoma: "Con inventory detenido, R01 respondió 504 GATEWAY_TIMEOUT a los 2,5 s en vez de 503; en PR08 la boleta no cargó en 20 s con inventory detenido.",
    impacto: "Cada llamada a una dependencia caída esperaba el tiempo de espera completo; las esperas se acumulaban y demoraban rutas sanas (la boleta). Mensaje correcto en pantalla, pero lento.",
    pasos: "docker stop fk-inventory; esperar que venza la caché de la carta (60 s); GET /api/v1/products?size=50.",
    esperado: "503 inmediato sin productos y mensaje 'No pudimos cargar la carta'.",
    causa: "Confirmada: en una red interna de Docker el nombre de un contenedor detenido deja de existir y la consulta DNS se reenvía a un servidor externo inalcanzable; el cliente esperaba hasta su propio tiempo de espera (log: 'inventory no respondió (tiempo agotado)', ms=2508; payments→orders 2008 ms en PR07).",
    correccion: "dns_opt timeout:1 attempts:1 en los servicios Node; circuito por destino en el gateway (503 inmediato mientras está caído, se cierra cuando responde su /health).",
    version: "d7afd07", nueva: "RUN02 y RUN04 (PR02, PR08)", regresion: "Suite completa en RUN02 y RUN04", estado: "Cerrada" },
  { id: "INC02", origen: "RUN01 · PR07 (captura RUN01 PR07, traza del cid 25a180c6)", prioridad: "Media",
    sintoma: "Con orders detenido, pago.php mostró 'Dependencia no disponible (orders:8082)'.",
    impacto: "El cliente veía el nombre y puerto de un servicio interno (exposición de topología) y un mensaje poco comprensible.",
    pasos: "Abrir pago.php con un pedido pendiente; docker stop fk-orders; Confirmar pago.",
    esperado: "Mensaje comprensible sin servicios, hosts ni puertos internos; 503; sin fila en pagos.",
    causa: "Confirmada: shared/http.js construía el mensaje del error 503 con el host del destino y payments lo devolvía tal cual.",
    correccion: "shared/http.js responde 'No pudimos completar la operación en este momento…' y deja host y causa solo en el log.",
    version: "d7afd07", nueva: "RUN02 y RUN04 (PR07)", regresion: "Suite completa en RUN02 y RUN04", estado: "Cerrada" },
];

module.exports = { LINEA_BASE, INCREMENTOS, INCIDENCIAS };
