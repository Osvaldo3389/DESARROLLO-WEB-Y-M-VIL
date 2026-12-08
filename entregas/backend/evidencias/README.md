# Paquete de evidencias — Evaluación Unidad 3 (Fukusuke Sushi-Delivery)

Protocolo PROTO-1.1 (`tests/e3/protocolo.js`). Línea base: RUN01 · versión final: RUN02 y RUN04.
Cada ejecución tiene su carpeta con `registro.md` (ficha de la ejecución y de cada prueba: contexto, preparación, esperado,
observado, fuentes, vinculación y seguimiento), `resultados.json` e `indice.csv` (evidencias numeradas `RUNxx-E###` con prueba, tipo,
archivo y el identificador que las vincula: `cid=` X-Correlation-Id, pedido, pago o folio). Los resultados originales no se modifican
ni se mezclan entre versiones. Datos ficticios; cookies, tokens y contraseñas enmascarados.

| Ejecución | Rol | Versión | Inicio (America/Santiago) | Ejecutor | Resultado | Evidencias |
|---|---|---|---|---|---|---|
| [RUN01](RUN01/registro.md) | linea base | 7d476c7 (rama final) | 08-12-2026, 7:43:38 p. m. | Osvaldo Caraccioli | 19 aprob. · 2 fall. · 1 bloq. · 0 no ejec. | 133 |
| [RUN02](RUN02/registro.md) | final | 10c6689 (rama final) | 08-12-2026, 7:55:31 p. m. | Osvaldo Caraccioli | 22 aprob. · 0 fall. · 0 bloq. · 0 no ejec. | 137 |
| [RUN03](RUN03/registro.md) | excluida ([NOTA](RUN03/NOTA.md)) | 10c6689 (rama final) | 08-12-2026, 8:00:03 p. m. | Osvaldo Caraccioli | 22 aprob. · 0 fall. · 0 bloq. · 0 no ejec. | 137 |
| [RUN04](RUN04/registro.md) | final | 10c6689 (rama final) | 08-12-2026, 8:08:02 p. m. | Osvaldo Caraccioli | 22 aprob. · 0 fall. · 0 bloq. · 0 no ejec. | 137 |

RUN03 se lanzó sin restaurar el estado inicial (desviación de procedimiento): se conserva sin modificar, pero no entra en la consolidación ni en los indicadores.

Entorno de todas las ejecuciones: Windows_NT 10.0.26300 (OsvaldoOCC) · Docker 29.9.3 (linux/amd64) · docker-compose.e3.yml (proyecto fukusuke-e3) · secretos: vault · Node v24.21.0.
Navegador: Chromium 153.0.8010.12 (Playwright, headless). Viewports: escritorio 1366×768; movil 390×844 (emulación móvil de Chromium, no dispositivo físico).

## Resultado por prueba

| Prueba | Criterio | Título | RUN01 | RUN02 | RUN04 | Final consolidado |
|---|---|---|---|---|---|---|
| PR01 | CA01 | La carta de la interfaz coincide con la API y con la base | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR02 | CA02 | Carta con inventory detenido y recuperación | ✘ fallida | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR03 | CA03 | Producto deshabilitado por el ADMIN desaparece de la carta | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR04 | CA04 | Compra completa desde el frontend: pedido, anulación con motivo, pago Servipag y boleta | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR05 | CA05 | Reintentos sin efectos duplicados (pedido, pago y aviso) | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR06 | CA06 | Validaciones y datos alterados se rechazan sin efectos | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR07 | CA07 | Pago con orders detenido y recuperación | ✘ fallida | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR08 | CA08 | GraphQL: agregación real, permisos, fallo parcial y límite | ■ bloqueada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR09 | CA09 | Sin sesión y con sesión expirada | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR10 | CA10 | Rol sin permiso | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR11 | CA11 | Recurso ajeno (pedido, boleta, PDF y GraphQL) | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR12 | CA12 | Acceso directo a los servicios privados | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR13 | CA13 | Registro con verificación de correo desde la interfaz | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR14 | CA14 | Despacho en vivo por gRPC desde la interfaz | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR15 | CA15 | Reporte de ventas con la venta nueva y exportación | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR16 | CA16 | Privilegios editables sin escalamiento | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR17 | CA17 | Pago por depósito confirmado por el personal | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR18 | CA18 | Bitácora con el mismo identificador de correlación | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR19 | CA19 | Rotación de una credencial interna con continuidad del pago (C5) | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR20 | CA20 | Mínimo privilegio en secretos, base de datos y red | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR21 | CA21 | Sin secretos en el repositorio, su historial ni los logs | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |
| PR22 | CA22 | Validaciones y mensajes en móvil y escritorio | ✔ aprobada | ✔ aprobada | ✔ aprobada | ✔ aprobada |

## Indicadores (versión final)

- Cobertura del diseño: 16/16 requisitos con criterio y prueba = 100 % (mide planificación, no logro).
- Ejecución del plan: 22/22 pruebas distintas con resultado aprobado o fallido = 100 %; bloqueadas 0, no ejecutadas 0.
- Aprobación observada: 22/22 = 100 % (intermitentes 0, fallidas 0); regla: aprobada solo si aprobó en RUN02 y RUN04.
- Logro demostrado: 13/16 requisitos = 81.3 % (parciales 3, no demostrados 0).
Los porcentajes no equivalen a probabilidad de éxito en producción.

## Incidencias

| ID | Origen | Síntoma | Corrección | Nueva ejecución | Estado |
|---|---|---|---|---|---|
| INC01 | RUN01 · PR02 (RUN01-E008, RUN01-E011) y PR08 (bloqueada) | Con inventory detenido, R01 respondió 504 GATEWAY_TIMEOUT a los 2,5 s en vez de 503; en PR08 la boleta no cargó en 20 s con inventory detenido. | dns_opt timeout:1 attempts:1 en los servicios Node; circuito por destino en el gateway (503 inmediato mientras está caído, se cierra cuando responde su /health). (d7afd07) | RUN02 y RUN04 (PR02, PR08) | Cerrada |
| INC02 | RUN01 · PR07 (captura RUN01 PR07, traza del cid 25a180c6) | Con orders detenido, pago.php mostró 'Dependencia no disponible (orders:8082)'. | shared/http.js responde 'No pudimos completar la operación en este momento…' y deja host y causa solo en el log. (d7afd07) | RUN02 y RUN04 (PR07) | Cerrada |

## Recuperación C5 (secretos)

PR19 (rotación con continuidad del pago), PR20 (mínimo privilegio) y PR21 (escaneo de secretos) se ejecutan en cada RUN; sus informes legibles
están en `RUNxx/PR19/*rotacion.md`, `RUNxx/PR20/*minimo-privilegio.md` y `RUNxx/PR21/*escaneo-secretos.md`.
