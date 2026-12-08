# Registro de ejecución RUN01

| Campo | Valor |
|---|---|
| Ejecución | RUN01 |
| Versión (commit) | 7d476c7 (rama final) |
| Protocolo | PROTO-1.0 |
| Inicio | 08-12-2026, 7:43:38 p. m. (America/Santiago) |
| Fin | 08-12-2026, 7:48:09 p. m. |
| Ejecutor | Osvaldo Caraccioli |
| Entorno | Windows_NT 10.0.26300 (OsvaldoOCC) · Docker 29.9.3 (linux/amd64) · docker-compose.e3.yml (proyecto fukusuke-e3) · secretos: vault · Node v24.21.0 |
| Navegador | Chromium 153.0.8010.12 (Playwright, headless) |
| Viewports | escritorio 1366×768; movil 390×844 (emulación móvil de Chromium, no dispositivo físico) |
| Datos | Estado inicial restaurado con e3-restaurar.bat: carta real del local (11 productos), cuentas del local y un cliente de prueba (seed); los clientes y pedidos que crea la ejecución son ficticios |
| Dependencias | Servicios propios reales en contenedores (gateway, auth, inventory, orders, clients, payments, analytics, audit, graphql, MySQL, MongoDB, Vault). Dobles de prueba declarados: simulador de Servipag y simulador de correo |

Resultado: **19 aprobadas, 2 fallidas, 1 bloqueadas, 0 no ejecutadas** de 22.

## PR01 — La carta de la interfaz coincide con la API y con la base

- Criterio CA01: La pantalla menu.php muestra exactamente los productos disponibles que entrega R01 (mismos nombres y precios) y que están con disponible=1 en fk_inventory.productos; en escritorio (1366×768) y móvil (390×844).
- Estado: **Aprobada**
- Esperado: La pantalla menu.php muestra exactamente los productos disponibles que entrega R01 (mismos nombres y precios) y que están con disponible=1 en fk_inventory.productos; en escritorio (1366×768) y móvil (390×844).
- Observado: UI 11; R01 11 (status 200, inventory); BD 11 | UI 11; R01 11 (status 200, inventory (caché)); BD 11
- Vinculación: cid=20ec5b8c-9ba0-4c8c-98a5-95087c1cb4ab, cid=0228c908-adf1-43ba-9171-91b06c49f7fe

| Paso | Resultado | Detalle |
|---|---|---|
| escritorio: tarjetas UI = productos R01 = filas BD | OK | UI 11; R01 11 (status 200, inventory); BD 11 |
| movil: tarjetas UI = productos R01 = filas BD | OK | UI 11; R01 11 (status 200, inventory (caché)); BD 11 |

Evidencias:
- RUN01-E001 (sql): `RUN01/PR01/RUN01-E001-bd-productos-disponibles.txt` — Persistencia: productos con disponible=1 en fk_inventory
- RUN01-E002 (captura): `RUN01/PR01/RUN01-E002-ui-carta-escritorio.png` — menu.php en escritorio (1366×768)
- RUN01-E003 (red): `RUN01/PR01/RUN01-E003-red-r01-escritorio.json` — Respuesta de R01 vista por el navegador (escritorio) [cid=20ec5b8c-9ba0-4c8c-98a5-95087c1cb4ab]
- RUN01-E004 (log): `RUN01/PR01/RUN01-E004-traza-r01-escritorio.txt` — Logs gateway → inventory del cid 20ec5b8c (puede venir de la caché del gateway) [cid=20ec5b8c-9ba0-4c8c-98a5-95087c1cb4ab]
- RUN01-E005 (captura): `RUN01/PR01/RUN01-E005-ui-carta-movil.png` — menu.php en movil (390×844)
- RUN01-E006 (red): `RUN01/PR01/RUN01-E006-red-r01-movil.json` — Respuesta de R01 vista por el navegador (movil) [cid=0228c908-adf1-43ba-9171-91b06c49f7fe]
- RUN01-E007 (log): `RUN01/PR01/RUN01-E007-traza-r01-movil.txt` — Logs gateway → inventory del cid 0228c908 (puede venir de la caché del gateway) [cid=0228c908-adf1-43ba-9171-91b06c49f7fe]

## PR02 — Carta con inventory detenido y recuperación

- Criterio CA02: Con inventory detenido, R01 responde 503 sin productos y la pantalla muestra 'No pudimos cargar la carta' (no una carta vacía ni datos locales); al reiniciar inventory la misma pantalla vuelve a mostrar la carta.
- Estado: **Fallida** — el resultado observado no cumple el criterio
- Esperado: Con inventory detenido, R01 responde 503 sin productos y la pantalla muestra 'No pudimos cargar la carta' (no una carta vacía ni datos locales); al reiniciar inventory la misma pantalla vuelve a mostrar la carta.
- Observado: docker stop fk-inventory: unhealthy | R01 con inventory detenido (caché del gateway vencida): 504 GATEWAY_TIMEOUT (esperas de caché: 12) | escritorio: la pantalla avisa el error y no muestra productos: No pudimos cargar la carta en este momento. Intenta nuevamente en unos segundos.
          | movil: la pantalla avisa el error y no muestra productos: No pudimos cargar la carta en este momento. Intenta nuevamente en unos segundos.
          | docker start fk-inventory y salud: healthy | escritorio: la carta vuelve a cargarse: R01 200 cid=2aba84b5 | movil: la carta vuelve a cargarse: R01 200 cid=861871df
- Vinculación: cid=55efec05-07be-41ff-bb2b-29f4630c20c2

| Paso | Resultado | Detalle |
|---|---|---|
| docker stop fk-inventory | OK | unhealthy |
| R01 con inventory detenido (caché del gateway vencida) | NO | 504 GATEWAY_TIMEOUT (esperas de caché: 12) |
| escritorio: la pantalla avisa el error y no muestra productos | OK | No pudimos cargar la carta en este momento. Intenta nuevamente en unos segundos.           |
| movil: la pantalla avisa el error y no muestra productos | OK | No pudimos cargar la carta en este momento. Intenta nuevamente en unos segundos.           |
| docker start fk-inventory y salud | OK | healthy |
| escritorio: la carta vuelve a cargarse | OK | R01 200 cid=2aba84b5 |
| movil: la carta vuelve a cargarse | OK | R01 200 cid=861871df |

Evidencias:
- RUN01-E008 (red): `RUN01/PR02/RUN01-E008-r01-inventory-detenido.json` — R01 durante la caída de inventory [cid=55efec05-07be-41ff-bb2b-29f4630c20c2]
- RUN01-E009 (captura): `RUN01/PR02/RUN01-E009-ui-carta-sin-inventory-escritorio.png` — menu.php con inventory detenido (escritorio)
- RUN01-E010 (captura): `RUN01/PR02/RUN01-E010-ui-carta-sin-inventory-movil.png` — menu.php con inventory detenido (movil)
- RUN01-E011 (log): `RUN01/PR02/RUN01-E011-traza-caida.txt` — Log del gateway: inventory no respondió [cid=55efec05-07be-41ff-bb2b-29f4630c20c2]
- RUN01-E012 (captura): `RUN01/PR02/RUN01-E012-ui-carta-recuperada-escritorio.png` — menu.php después de reiniciar inventory (escritorio)
- RUN01-E013 (captura): `RUN01/PR02/RUN01-E013-ui-carta-recuperada-movil.png` — menu.php después de reiniciar inventory (movil)

## PR03 — Producto deshabilitado por el ADMIN desaparece de la carta

- Criterio CA03: Tras PUT R16 con disponible=false (ADMIN, 200), el producto no aparece en R01 ni en la BD como disponible; un CLIENTE que intenta lo mismo recibe 403 y el precio no cambia.
- Estado: **Aprobada**
- Esperado: Tras PUT R16 con disponible=false (ADMIN, 200), el producto no aparece en R01 ni en la BD como disponible; un CLIENTE que intenta lo mismo recibe 403 y el precio no cambia.
- Observado: CLIENTE intenta cambiar el producto: 403 | ADMIN deshabilita (R16): 200 | No aparece en R01 (cliente con sesión y visitante sin caché): cliente: oculto; visitante: oculto (X-Cache MISS) | Pedido con el producto deshabilitado se rechaza: 409 PRODUCTO_NO_DISPONIBLE | Restauración: ADMIN lo vuelve a habilitar: 200 | Estado restaurado (disponible=1 y visible): disponible=1; visible true
- Vinculación: producto=43733b1a-3ec8-4684-bb53-13e34395eb8a, cid=aba55254-866a-467e-8781-0e675fbc5367, cid=1246c60c-001e-4273-b090-0b8b4865f7f1

| Paso | Resultado | Detalle |
|---|---|---|
| CLIENTE intenta cambiar el producto | OK | 403 |
| ADMIN deshabilita (R16) | OK | 200 |
| No aparece en R01 (cliente con sesión y visitante sin caché) | OK | cliente: oculto; visitante: oculto (X-Cache MISS) |
| Pedido con el producto deshabilitado se rechaza | OK | 409 PRODUCTO_NO_DISPONIBLE |
| Restauración: ADMIN lo vuelve a habilitar | OK | 200 |
| Estado restaurado (disponible=1 y visible) | OK | disponible=1; visible true |

Evidencias:
- RUN01-E014 (red): `RUN01/PR03/RUN01-E014-intercambios.json` — Solicitudes y respuestas de la prueba (ADMIN, CLIENTE, visitante) [producto=43733b1a-3ec8-4684-bb53-13e34395eb8a]
- RUN01-E015 (sql): `RUN01/PR03/RUN01-E015-bd-antes-durante-despues.txt` — fk_inventory.productos antes, durante y después [producto=43733b1a-3ec8-4684-bb53-13e34395eb8a]
- RUN01-E016 (log): `RUN01/PR03/RUN01-E016-traza-r16.txt` — Gateway → auth (permiso productos.administrar) → inventory UPDATE [cid=aba55254-866a-467e-8781-0e675fbc5367]
- RUN01-E017 (log): `RUN01/PR03/RUN01-E017-traza-rechazo-cliente.txt` — Rechazo 403 del CLIENTE (inventory no recibe la solicitud) [cid=1246c60c-001e-4273-b090-0b8b4865f7f1]

## PR13 — Registro con verificación de correo desde la interfaz

- Criterio CA13: El registro desde registro.php crea la cuenta sin verificar (login → 403), llega el correo con enlace a la bandeja, el enlace activa la cuenta (200, reutilizado → 410) y el login funciona; el RUN duplicado → 409; el RUN inválido muestra el mensaje de validación en escritorio y móvil.
- Estado: **Aprobada**
- Esperado: El registro desde registro.php crea la cuenta sin verificar (login → 403), llega el correo con enlace a la bandeja, el enlace activa la cuenta (200, reutilizado → 410) y el login funciona; el RUN duplicado → 409; el RUN inválido muestra el mensaje de validación en escritorio y móvil.
- Observado: escritorio: RUN inválido → mensaje en pantalla: Datos de registro inválidos (run) | escritorio: registro 201 → login sin verificar 403 → enlace OK → reutilizado 410 → login OK; RUN duplicado 409; BD verificada y RUN cifrado: 201; 403; 410; login true; dup 409; email_verificado=1; RUN en claro: 0 | movil: RUN inválido → mensaje en pantalla: Datos de registro inválidos (run) | movil: registro 201 → login sin verificar 403 → enlace OK → reutilizado 410 → login OK; RUN duplicado 409; BD verificada y RUN cifrado: 201; 403; 410; login true; dup 409; email_verificado=1; RUN en claro: 0
- Vinculación: cid=ce78e1ec-1c44-4046-bc7b-e58f5d9b449a, cid=2b8141c1-3084-4fa4-940f-341d2253e19e

| Paso | Resultado | Detalle |
|---|---|---|
| escritorio: RUN inválido → mensaje en pantalla | OK | Datos de registro inválidos (run) |
| escritorio: registro 201 → login sin verificar 403 → enlace OK → reutilizado 410 → login OK; RUN duplicado 409; BD verificada y RUN cifrado | OK | 201; 403; 410; login true; dup 409; email_verificado=1; RUN en claro: 0 |
| movil: RUN inválido → mensaje en pantalla | OK | Datos de registro inválidos (run) |
| movil: registro 201 → login sin verificar 403 → enlace OK → reutilizado 410 → login OK; RUN duplicado 409; BD verificada y RUN cifrado | OK | 201; 403; 410; login true; dup 409; email_verificado=1; RUN en claro: 0 |

Evidencias:
- RUN01-E018 (captura): `RUN01/PR13/RUN01-E018-escritorio-01-run-invalido.png` — RUN inválido: mensaje del servidor en registro.php (escritorio)
- RUN01-E019 (captura): `RUN01/PR13/RUN01-E019-escritorio-02-registro-enviado.png` — Registro aceptado: correo de verificación enviado (escritorio)
- RUN01-E020 (correo): `RUN01/PR13/RUN01-E020-escritorio-03-correo.json` — Correo de verificación en la bandeja (escritorio)
- RUN01-E021 (captura): `RUN01/PR13/RUN01-E021-escritorio-04-correo-confirmado.png` — Enlace abierto: cuenta activada (escritorio)
- RUN01-E022 (captura): `RUN01/PR13/RUN01-E022-escritorio-05-login.png` — Login con el nombre de usuario (escritorio)
- RUN01-E023 (sql): `RUN01/PR13/RUN01-E023-escritorio-bd-cliente.txt` — Persistencia del cliente (RUN cifrado) y de la cuenta verificada (escritorio) [email=e3.run01.escritorio.69904328@example.com]
- RUN01-E024 (red): `RUN01/PR13/RUN01-E024-escritorio-red.json` — Red del navegador y llamadas de verificación (escritorio)
- RUN01-E025 (log): `RUN01/PR13/RUN01-E025-escritorio-traza-registro.txt` — Registro: gateway → clients → auth (cuenta) → correo (escritorio) [cid=ce78e1ec-1c44-4046-bc7b-e58f5d9b449a]
- RUN01-E026 (captura): `RUN01/PR13/RUN01-E026-movil-01-run-invalido.png` — RUN inválido: mensaje del servidor en registro.php (movil)
- RUN01-E027 (captura): `RUN01/PR13/RUN01-E027-movil-02-registro-enviado.png` — Registro aceptado: correo de verificación enviado (movil)
- RUN01-E028 (correo): `RUN01/PR13/RUN01-E028-movil-03-correo.json` — Correo de verificación en la bandeja (movil)
- RUN01-E029 (captura): `RUN01/PR13/RUN01-E029-movil-04-correo-confirmado.png` — Enlace abierto: cuenta activada (movil)
- RUN01-E030 (captura): `RUN01/PR13/RUN01-E030-movil-05-login.png` — Login con el nombre de usuario (movil)
- RUN01-E031 (sql): `RUN01/PR13/RUN01-E031-movil-bd-cliente.txt` — Persistencia del cliente (RUN cifrado) y de la cuenta verificada (movil) [email=e3.run01.movil.69909473@example.com]
- RUN01-E032 (red): `RUN01/PR13/RUN01-E032-movil-red.json` — Red del navegador y llamadas de verificación (movil)
- RUN01-E033 (log): `RUN01/PR13/RUN01-E033-movil-traza-registro.txt` — Registro: gateway → clients → auth (cuenta) → correo (movil) [cid=2b8141c1-3084-4fa4-940f-341d2253e19e]

## PR04 — Compra completa desde el frontend: pedido, anulación con motivo, pago Servipag y boleta

- Criterio CA04: Desde la interfaz: el pedido se crea en el servidor con el total calculado por orders; la anulación guarda el motivo; el pago Servipag deja el pedido PAGADO, el pago APROBADO y una boleta con folio; la boleta (G01) muestra el mismo folio y total; tras recargar y en una sesión nueva se ve igual; PDF descargado. Escritorio y móvil.
- Estado: **Aprobada**
- Esperado: Desde la interfaz: el pedido se crea en el servidor con el total calculado por orders; la anulación guarda el motivo; el pago Servipag deja el pedido PAGADO, el pago APROBADO y una boleta con folio; la boleta (G01) muestra el mismo folio y total; tras recargar y en una sesión nueva se ve igual; PDF descargado. Escritorio y móvil.
- Observado: escritorio: PAGADO, folio B-000001, total $11.980 | movil: PAGADO, folio B-000002, total $11.980
- Vinculación: pedido=cd46ad58-367d-47f5-9eb4-1dfb4cc57aea, pago=7ebcf05e-5923-428b-896b-764352658523, folio=B-000001, cid=52f4d06a-7d96-4366-b475-c60c3b8daae3, cid=e2530a5e-2144-4500-aaa8-fb53007ea897, cid=05bc79fa-96f5-4469-9e2f-bea07fe65c80, pedido=f95c6b1f-27ca-4994-a046-ae58af164051, pago=51f74382-0002-4100-8ac5-03f5f74288e3, folio=B-000002, cid=dd8737cb-f62d-4280-94f7-fba29275c62b, cid=6d915034-1fd9-4322-b4a5-cc41310e1f1a, cid=e6d45649-8b94-40f6-ae33-b3c2df823e5d

| Paso | Resultado | Detalle |
|---|---|---|
| escritorio: login del cliente en registro.php | OK | /menu.php |
| escritorio: interfaz (folio igual tras recargar y en sesión nueva; PDF) | OK | folio B-000001 / recarga B-000001 / sesión nueva B-000001; PDF boleta-B-000001.pdf 2389 B |
| escritorio: API autorizada (R09, R13) | OK | pedido 200 PAGADO; boleta 200 B-000001 |
| escritorio: BD (pedidos, detalles, pagos, boletas) | OK | pedido PAGADO total 11980 (UI carrito $11.980, UI boleta $11.980); pago APROBADO; boleta B-000001; motivo "Me equivoqué de bebida" |
| escritorio: correo con la boleta (RF8) | OK | asunto "Boleta B-000001 — Fukusuke Sushi-Delivery" |
| escritorio: errores de consola del navegador | — | ninguno |
| movil: login del cliente en registro.php | OK | /menu.php |
| movil: interfaz (folio igual tras recargar y en sesión nueva; PDF) | OK | folio B-000002 / recarga B-000002 / sesión nueva B-000002; PDF boleta-B-000002.pdf 2386 B |
| movil: API autorizada (R09, R13) | OK | pedido 200 PAGADO; boleta 200 B-000002 |
| movil: BD (pedidos, detalles, pagos, boletas) | OK | pedido PAGADO total 11980 (UI carrito $11.980, UI boleta $11.980); pago APROBADO; boleta B-000002; motivo "Me equivoqué de bebida" |
| movil: correo con la boleta (RF8) | OK | asunto "Boleta B-000002 — Fukusuke Sushi-Delivery" |
| movil: errores de consola del navegador | — | ninguno |

Evidencias:
- RUN01-E034 (captura): `RUN01/PR04/RUN01-E034-escritorio-01-carrito-borrador.png` — Carrito (borrador local) antes de crear el pedido (escritorio)
- RUN01-E035 (captura): `RUN01/PR04/RUN01-E035-escritorio-02-pedido-servidor.png` — Pedido creado en el servidor (S06): total calculado por orders (escritorio)
- RUN01-E036 (captura): `RUN01/PR04/RUN01-E036-escritorio-03-anulacion-motivo.png` — Anulación de la bebida con motivo (S08, RF3) (escritorio)
- RUN01-E037 (captura): `RUN01/PR04/RUN01-E037-escritorio-04-pago.png` — pago.php: total entregado por el backend y método Servipag (escritorio)
- RUN01-E038 (captura): `RUN01/PR04/RUN01-E038-escritorio-05-servipag-sandbox.png` — Simulador de Servipag (doble de prueba del proveedor) (escritorio)
- RUN01-E039 (captura): `RUN01/PR04/RUN01-E039-escritorio-06-boleta.png` — boleta.php (G01 por GraphQL + S13): pago confirmado y folio (escritorio)
- RUN01-E040 (archivo): `RUN01/PR04/RUN01-E040-escritorio-boleta-B-000001.pdf` — Boleta descargada en PDF desde boleta.php (S32/R34) (escritorio) [folio=B-000001]
- RUN01-E041 (captura): `RUN01/PR04/RUN01-E041-escritorio-07-boleta-nueva-sesion.png` — La misma boleta en una sesión nueva (escritorio) [folio=B-000001]
- RUN01-E042 (red): `RUN01/PR04/RUN01-E042-escritorio-red-navegador.json` — Red del navegador hacia el API Gateway (método, ruta, estado, X-Correlation-Id) (escritorio)
- RUN01-E043 (red): `RUN01/PR04/RUN01-E043-escritorio-consulta-posterior.json` — Consulta posterior autorizada del pedido y la boleta (escritorio) [pedido=cd46ad58-367d-47f5-9eb4-1dfb4cc57aea]
- RUN01-E044 (sql): `RUN01/PR04/RUN01-E044-escritorio-bd-pedido-pago-boleta.txt` — Persistencia del pedido, detalle, pago y boleta (escritorio) [pedido=cd46ad58-367d-47f5-9eb4-1dfb4cc57aea]
- RUN01-E045 (log): `RUN01/PR04/RUN01-E045-escritorio-traza-crear-pedido.txt` — Crear pedido: gateway → auth → orders → clients/inventory → BD (escritorio) [cid=52f4d06a-7d96-4366-b475-c60c3b8daae3]
- RUN01-E046 (log): `RUN01/PR04/RUN01-E046-escritorio-traza-anulacion.txt` — Anulación con motivo (escritorio) [cid=f58653f9-d88f-4476-8f77-102f4c69d95f]
- RUN01-E047 (log): `RUN01/PR04/RUN01-E047-escritorio-traza-iniciar-pago.txt` — Iniciar pago: payments obtiene el monto desde orders (escritorio) [cid=e2530a5e-2144-4500-aaa8-fb53007ea897]
- RUN01-E048 (log): `RUN01/PR04/RUN01-E048-escritorio-traza-boleta-graphql.txt` — Boleta G01: agregación orders + inventory + payments (escritorio) [cid=05bc79fa-96f5-4469-9e2f-bea07fe65c80]
- RUN01-E049 (log): `RUN01/PR04/RUN01-E049-escritorio-aviso-servipag.txt` — Aviso firmado de Servipag → gateway → payments → orders (escritorio) [pago=7ebcf05e-5923-428b-896b-764352658523]
- RUN01-E050 (correo): `RUN01/PR04/RUN01-E050-escritorio-correo-boleta.json` — Boleta enviada por correo (bandeja del simulador) (escritorio) [folio=B-000001]
- RUN01-E051 (captura): `RUN01/PR04/RUN01-E051-movil-01-carrito-borrador.png` — Carrito (borrador local) antes de crear el pedido (movil)
- RUN01-E052 (captura): `RUN01/PR04/RUN01-E052-movil-02-pedido-servidor.png` — Pedido creado en el servidor (S06): total calculado por orders (movil)
- RUN01-E053 (captura): `RUN01/PR04/RUN01-E053-movil-03-anulacion-motivo.png` — Anulación de la bebida con motivo (S08, RF3) (movil)
- RUN01-E054 (captura): `RUN01/PR04/RUN01-E054-movil-04-pago.png` — pago.php: total entregado por el backend y método Servipag (movil)
- RUN01-E055 (captura): `RUN01/PR04/RUN01-E055-movil-05-servipag-sandbox.png` — Simulador de Servipag (doble de prueba del proveedor) (movil)
- RUN01-E056 (captura): `RUN01/PR04/RUN01-E056-movil-06-boleta.png` — boleta.php (G01 por GraphQL + S13): pago confirmado y folio (movil)
- RUN01-E057 (archivo): `RUN01/PR04/RUN01-E057-movil-boleta-B-000002.pdf` — Boleta descargada en PDF desde boleta.php (S32/R34) (movil) [folio=B-000002]
- RUN01-E058 (captura): `RUN01/PR04/RUN01-E058-movil-07-boleta-nueva-sesion.png` — La misma boleta en una sesión nueva (movil) [folio=B-000002]
- RUN01-E059 (red): `RUN01/PR04/RUN01-E059-movil-red-navegador.json` — Red del navegador hacia el API Gateway (método, ruta, estado, X-Correlation-Id) (movil)
- RUN01-E060 (red): `RUN01/PR04/RUN01-E060-movil-consulta-posterior.json` — Consulta posterior autorizada del pedido y la boleta (movil) [pedido=f95c6b1f-27ca-4994-a046-ae58af164051]
- RUN01-E061 (sql): `RUN01/PR04/RUN01-E061-movil-bd-pedido-pago-boleta.txt` — Persistencia del pedido, detalle, pago y boleta (movil) [pedido=f95c6b1f-27ca-4994-a046-ae58af164051]
- RUN01-E062 (log): `RUN01/PR04/RUN01-E062-movil-traza-crear-pedido.txt` — Crear pedido: gateway → auth → orders → clients/inventory → BD (movil) [cid=dd8737cb-f62d-4280-94f7-fba29275c62b]
- RUN01-E063 (log): `RUN01/PR04/RUN01-E063-movil-traza-anulacion.txt` — Anulación con motivo (movil) [cid=18e22829-07fb-471d-8373-5646dc8a67c0]
- RUN01-E064 (log): `RUN01/PR04/RUN01-E064-movil-traza-iniciar-pago.txt` — Iniciar pago: payments obtiene el monto desde orders (movil) [cid=6d915034-1fd9-4322-b4a5-cc41310e1f1a]
- RUN01-E065 (log): `RUN01/PR04/RUN01-E065-movil-traza-boleta-graphql.txt` — Boleta G01: agregación orders + inventory + payments (movil) [cid=e6d45649-8b94-40f6-ae33-b3c2df823e5d]
- RUN01-E066 (log): `RUN01/PR04/RUN01-E066-movil-aviso-servipag.txt` — Aviso firmado de Servipag → gateway → payments → orders (movil) [pago=51f74382-0002-4100-8ac5-03f5f74288e3]
- RUN01-E067 (correo): `RUN01/PR04/RUN01-E067-movil-correo-boleta.json` — Boleta enviada por correo (bandeja del simulador) (movil) [folio=B-000002]

## PR05 — Reintentos sin efectos duplicados (pedido, pago y aviso)

- Criterio CA05: El mismo POST R06 con la misma Idempotency-Key devuelve el mismo pedidoId (Idempotent-Replayed) y la BD tiene 1 pedido; la misma clave con otro contenido → 409; sin clave → 400; un segundo POST R10 devuelve el mismo pago; el aviso Servipag repetido no crea otra boleta.
- Estado: **Aprobada**
- Esperado: El mismo POST R06 con la misma Idempotency-Key devuelve el mismo pedidoId (Idempotent-Replayed) y la BD tiene 1 pedido; la misma clave con otro contenido → 409; sin clave → 400; un segundo POST R10 devuelve el mismo pago; el aviso Servipag repetido no crea otra boleta.
- Observado: Pedido: misma clave → mismo pedidoId (Idempotent-Replayed): 201 / 200 replayed | BD: un solo pedido nuevo: pedidos 2 → 3 | Misma clave con otro contenido → 409; sin clave → 400: 409 IDEMPOTENCY_CONFLICT / 400 | Pago: reintento con la misma clave → mismo pagoId; 1 fila: 201/201; pagos del pedido 1 | Aviso aprobado y reenviado → 200 sin segunda boleta: aviso 200; reenvío 200; boletas 1
- Vinculación: pedido=4b8667e2-a56c-415d-9b86-3b129ebc80de, pago=3f21e66e-199f-43e6-83ec-bc5294d5e65a, cid=32a8d867-84ed-4109-8985-67cc0dad0f90, cid=c67546c7-28df-4e3d-8f44-2f7f9bd9e9e4

| Paso | Resultado | Detalle |
|---|---|---|
| Pedido: misma clave → mismo pedidoId (Idempotent-Replayed) | OK | 201 / 200 replayed |
| BD: un solo pedido nuevo | OK | pedidos 2 → 3 |
| Misma clave con otro contenido → 409; sin clave → 400 | OK | 409 IDEMPOTENCY_CONFLICT / 400 |
| Pago: reintento con la misma clave → mismo pagoId; 1 fila | OK | 201/201; pagos del pedido 1 |
| Aviso aprobado y reenviado → 200 sin segunda boleta | OK | aviso 200; reenvío 200; boletas 1 |

Evidencias:
- RUN01-E068 (red): `RUN01/PR05/RUN01-E068-intercambios.json` — Solicitudes y respuestas (pedido, pago, aviso) [pedido=4b8667e2-a56c-415d-9b86-3b129ebc80de]
- RUN01-E069 (sql): `RUN01/PR05/RUN01-E069-bd-conteos.txt` — Persistencia: 1 pedido con la clave, 1 pago, 1 boleta [pedido=4b8667e2-a56c-415d-9b86-3b129ebc80de]
- RUN01-E070 (log): `RUN01/PR05/RUN01-E070-traza-reintento-pedido.txt` — Reintento: orders responde el pedido previo [cid=32a8d867-84ed-4109-8985-67cc0dad0f90]
- RUN01-E071 (log): `RUN01/PR05/RUN01-E071-traza-aviso-duplicado.txt` — Aviso repetido sin efectos [cid=c67546c7-28df-4e3d-8f44-2f7f9bd9e9e4]

## PR06 — Validaciones y datos alterados se rechazan sin efectos

- Criterio CA06: Cantidad 0 o 21 (máximo 20) → 400; producto inexistente → 409 PRODUCTO_NO_DISPONIBLE; el precio enviado por el navegador se ignora (total = precio oficial); aviso sin firma → 401; aviso firmado con monto distinto → 409; el pedido sigue PENDIENTE_PAGO y no hay boleta.
- Estado: **Aprobada**
- Esperado: Cantidad 0 o 21 (máximo 20) → 400; producto inexistente → 409 PRODUCTO_NO_DISPONIBLE; el precio enviado por el navegador se ignora (total = precio oficial); aviso sin firma → 401; aviso firmado con monto distinto → 409; el pedido sigue PENDIENTE_PAGO y no hay boleta.
- Observado: Cantidad 0 → 400; 21 → 400; producto inexistente → 409; sin filas nuevas: 400 / 400 / 409 PRODUCTO_NO_DISPONIBLE; pedidos 3 → 3 | Precio y total enviados por el navegador se ignoran: 201; total 13470 (esperado 13470; enviado 3) | El monto del pago lo obtiene payments desde orders (monto enviado = 1 se ignora): 201; monto en BD 13470 | Aviso sin firma → 401; aviso firmado con monto alterado → 409; pedido PENDIENTE_PAGO y sin boleta: 401 / 409 MONTO_DISTINTO; pedido PENDIENTE_PAGO; boletas 0
- Vinculación: pedido=083b8329-1d68-42eb-ad59-e6b0d79f49aa, cid=a5df0f01-1657-4a0d-a5d0-97e3c84ecb9d, cid=7fbb1ca3-ccf8-4249-b4e6-f396b83eb7a6

| Paso | Resultado | Detalle |
|---|---|---|
| Cantidad 0 → 400; 21 → 400; producto inexistente → 409; sin filas nuevas | OK | 400 / 400 / 409 PRODUCTO_NO_DISPONIBLE; pedidos 3 → 3 |
| Precio y total enviados por el navegador se ignoran | OK | 201; total 13470 (esperado 13470; enviado 3) |
| El monto del pago lo obtiene payments desde orders (monto enviado = 1 se ignora) | OK | 201; monto en BD 13470 |
| Aviso sin firma → 401; aviso firmado con monto alterado → 409; pedido PENDIENTE_PAGO y sin boleta | OK | 401 / 409 MONTO_DISTINTO; pedido PENDIENTE_PAGO; boletas 0 |

Evidencias:
- RUN01-E072 (red): `RUN01/PR06/RUN01-E072-intercambios.json` — Solicitudes inválidas y avisos alterados con sus respuestas [pedido=083b8329-1d68-42eb-ad59-e6b0d79f49aa]
- RUN01-E073 (sql): `RUN01/PR06/RUN01-E073-bd-pedido-alterado.txt` — El pedido sigue PENDIENTE_PAGO, pago PENDIENTE y sin boleta [pedido=083b8329-1d68-42eb-ad59-e6b0d79f49aa]
- RUN01-E074 (log): `RUN01/PR06/RUN01-E074-traza-monto-alterado.txt` — payments rechaza el aviso con monto distinto (MONTO_DISTINTO) [cid=a5df0f01-1657-4a0d-a5d0-97e3c84ecb9d]

## PR07 — Pago con orders detenido y recuperación

- Criterio CA07: Con orders detenido, iniciar el pago responde 503 y la pantalla de pago muestra un mensaje comprensible para el cliente, sin nombres de servicios, hosts ni puertos internos; no se crea fila en fk_payments.pagos; al reiniciar orders el mismo pedido se paga y queda PAGADO.
- Estado: **Fallida** — el resultado observado no cumple el criterio
- Esperado: Con orders detenido, iniciar el pago responde 503 y la pantalla de pago muestra un mensaje comprensible para el cliente, sin nombres de servicios, hosts ni puertos internos; no se crea fila en fk_payments.pagos; al reiniciar orders el mismo pedido se paga y queda PAGADO.
- Observado: docker stop fk-orders con pago.php abierto: unhealthy | POST R10 → 503; sin fila en fk_payments.pagos: 503; pagos 0 | Mensaje comprensible para el cliente y sin detalles internos: "Dependencia no disponible (orders:8082)" (expone detalles internos) | docker start fk-orders y salud: healthy | Reintento desde la misma pantalla → pago aprobado y pedido PAGADO: sello Pago confirmado; BD PAGADO
- Vinculación: pedido=752b1960-4622-4378-a979-273b7917ca75, cid=25a180c6-4167-40b9-93ed-1d690fa3dcdd

| Paso | Resultado | Detalle |
|---|---|---|
| docker stop fk-orders con pago.php abierto | OK | unhealthy |
| POST R10 → 503; sin fila en fk_payments.pagos | OK | 503; pagos 0 |
| Mensaje comprensible para el cliente y sin detalles internos | NO | "Dependencia no disponible (orders:8082)" (expone detalles internos) |
| docker start fk-orders y salud | OK | healthy |
| Reintento desde la misma pantalla → pago aprobado y pedido PAGADO | OK | sello Pago confirmado; BD PAGADO |

Evidencias:
- RUN01-E075 (captura): `RUN01/PR07/RUN01-E075-escritorio-mensaje-orders-detenido.png` — pago.php muestra el error con orders detenido
- RUN01-E076 (log): `RUN01/PR07/RUN01-E076-traza-pago-sin-orders.txt` — payments no puede obtener el monto desde orders → 503 [cid=25a180c6-4167-40b9-93ed-1d690fa3dcdd]
- RUN01-E077 (sql): `RUN01/PR07/RUN01-E077-bd-sin-pago.txt` — Sin efecto en pagos mientras orders no está [pedido=752b1960-4622-4378-a979-273b7917ca75]
- RUN01-E078 (captura): `RUN01/PR07/RUN01-E078-escritorio-boleta-tras-recuperar.png` — El mismo pedido se paga después de reiniciar orders
- RUN01-E079 (sql): `RUN01/PR07/RUN01-E079-bd-despues.txt` — Pedido y pago después de la recuperación [pedido=752b1960-4622-4378-a979-273b7917ca75]
- RUN01-E080 (red): `RUN01/PR07/RUN01-E080-escritorio-red-navegador.json` — Red del navegador durante la prueba

## PR08 — GraphQL: agregación real, permisos, fallo parcial y límite

- Criterio CA08: G01 devuelve pedido (orders) + productos (inventory) + pago/boleta (payments) coherentes con la BD; con inventory detenido responde con producto null y error INVENTORY_UNAVAILABLE (no como dato completo); una consulta libre o distinta de la registrada → 400 OPERATION_NOT_ALLOWED; G02 con first sobre el límite configurado (50) → error BAD_REQUEST sin datos; G02 con CLIENTE → 403; pedido ajeno → NOT_FOUND.
- Estado: **Bloqueada** — error del script: page.waitForSelector: Timeout 20000ms exceeded.
Call log:
[2m  - waiting for locator('#sello-boleta:has-text(\'Pago confirmado\')') to be visible[22m

- Esperado: G01 devuelve pedido (orders) + productos (inventory) + pago/boleta (payments) coherentes con la BD; con inventory detenido responde con producto null y error INVENTORY_UNAVAILABLE (no como dato completo); una consulta libre o distinta de la registrada → 400 OPERATION_NOT_ALLOWED; G02 con first sobre el límite configurado (50) → error BAD_REQUEST sin datos; G02 con CLIENTE → 403; pedido ajeno → NOT_FOUND.
- Observado: G01 agrega orders (estado/total) + inventory (productos) + payments (folio), igual a la BD: 200; total 11980 (BD 11980); folio B-000001 (BD B-000001); llamadas a inventory 1 | Con inventory detenido: respuesta parcial MARCADA (producto null + error INVENTORY_UNAVAILABLE): 200; errores INVENTORY_UNAVAILABLE,INVENTORY_UNAVAILABLE | Ejecución interrumpida: page.waitForSelector: Timeout 20000ms exceeded.
Call log:
[2m  - waiting for locator('#sello-boleta:has-text(\'Pago confirmado\')') to be visible[22m

- Vinculación: —

| Paso | Resultado | Detalle |
|---|---|---|
| G01 agrega orders (estado/total) + inventory (productos) + payments (folio), igual a la BD | OK | 200; total 11980 (BD 11980); folio B-000001 (BD B-000001); llamadas a inventory 1 |
| Con inventory detenido: respuesta parcial MARCADA (producto null + error INVENTORY_UNAVAILABLE) | OK | 200; errores INVENTORY_UNAVAILABLE,INVENTORY_UNAVAILABLE |
| Ejecución interrumpida | NO | page.waitForSelector: Timeout 20000ms exceeded. Call log: [2m  - waiting for locator('#sello-boleta:has-text(\'Pago confirmado\')') to be visible[22m  |

Evidencias:

## PR09 — Sin sesión y con sesión expirada

- Criterio CA09: Sin cookie de sesión R09/R06 → 401 y orders no recibe la solicitud; con un JWT vencido → 401 TOKEN_EXPIRED sin datos; la interfaz de pago sin sesión no muestra datos de pedidos.
- Estado: **Aprobada**
- Esperado: Sin cookie de sesión R09/R06 → 401 y orders no recibe la solicitud; con un JWT vencido → 401 TOKEN_EXPIRED sin datos; la interfaz de pago sin sesión no muestra datos de pedidos.
- Observado: GET R09 sin sesión → 401; orders no recibe la solicitud: 401; líneas en orders con su cid: 0 | POST R06 sin sesión → 401; orders no recibe la solicitud: 401; líneas en orders: 0 | JWT vencido → 401 TOKEN_EXPIRED sin datos del pedido; orders no la recibe: 401 TOKEN_EXPIRED; sin datos true; líneas en orders: 0 | escritorio: la interfaz sin sesión pide ingresar y no muestra datos: cuenta.php: aviso true; boleta.php: "Inicia sesión para ver tu boleta." | movil: la interfaz sin sesión pide ingresar y no muestra datos: cuenta.php: aviso true; boleta.php: "Inicia sesión para ver tu boleta."
- Vinculación: cid=4ae32977-be9e-40b4-a543-ca23511ab104, cid=8fbb950b-d61d-406d-af0b-c4b2a5c67811, cid=aff552e3-2b83-427d-840b-174b80a4d496

| Paso | Resultado | Detalle |
|---|---|---|
| GET R09 sin sesión → 401; orders no recibe la solicitud | OK | 401; líneas en orders con su cid: 0 |
| POST R06 sin sesión → 401; orders no recibe la solicitud | OK | 401; líneas en orders: 0 |
| JWT vencido → 401 TOKEN_EXPIRED sin datos del pedido; orders no la recibe | OK | 401 TOKEN_EXPIRED; sin datos true; líneas en orders: 0 |
| escritorio: la interfaz sin sesión pide ingresar y no muestra datos | OK | cuenta.php: aviso true; boleta.php: "Inicia sesión para ver tu boleta." |
| movil: la interfaz sin sesión pide ingresar y no muestra datos | OK | cuenta.php: aviso true; boleta.php: "Inicia sesión para ver tu boleta." |

Evidencias:
- RUN01-E081 (red): `RUN01/PR09/RUN01-E081-intercambios.json` — Solicitudes sin sesión y con sesión expirada (JWT enmascarado)
- RUN01-E082 (log): `RUN01/PR09/RUN01-E082-traza-sin-sesion.txt` — Gateway rechaza y no enruta; orders sin líneas para esos cid [cid=4ae32977-be9e-40b4-a543-ca23511ab104]
- RUN01-E083 (captura): `RUN01/PR09/RUN01-E083-ui-cuenta-sin-sesion-escritorio.png` — cuenta.php sin sesión (escritorio)
- RUN01-E084 (captura): `RUN01/PR09/RUN01-E084-ui-boleta-sin-sesion-escritorio.png` — boleta.php de un pedido real sin sesión (escritorio)
- RUN01-E085 (captura): `RUN01/PR09/RUN01-E085-ui-cuenta-sin-sesion-movil.png` — cuenta.php sin sesión (movil)
- RUN01-E086 (captura): `RUN01/PR09/RUN01-E086-ui-boleta-sin-sesion-movil.png` — boleta.php de un pedido real sin sesión (movil)

## PR10 — Rol sin permiso

- Criterio CA10: CLIENTE: R24, R29, R17, R42 y R19 → 403; DESPACHO: R30 crear usuario → 403; admin.php con CLIENTE muestra el aviso de acceso del personal y ninguna pestaña; nada cambia en la BD.
- Estado: **Aprobada**
- Esperado: CLIENTE: R24, R29, R17, R42 y R19 → 403; DESPACHO: R30 crear usuario → 403; admin.php con CLIENTE muestra el aviso de acceso del personal y ninguna pestaña; nada cambia en la BD.
- Observado: CLIENTE → R24 GET /clients: 403 FORBIDDEN cid=4681197a | CLIENTE → R29 GET /users: 403 FORBIDDEN cid=b3bf1976 | CLIENTE → R17 GET /orders/dispatch-queue: 403 FORBIDDEN cid=a1d19887 | CLIENTE → R42 GET /orders/kitchen-stream: 403 FORBIDDEN cid=37a5237a | CLIENTE → R19 GET /reports/sales: 403 FORBIDDEN cid=891f9f01 | DESPACHO → R30 POST /users: 403 FORBIDDEN cid=9488ede0 | Sin cambios en fk_auth.cuentas: 6 → 6 | escritorio: admin.php como CLIENTE sin pestañas y con aviso: pestañas 0; "Ingresa con una cuenta del personal que tenga permisos de administraci" | movil: admin.php como CLIENTE sin pestañas y con aviso: pestañas 0; "Ingresa con una cuenta del personal que tenga permisos de administraci"
- Vinculación: cid=4681197a-eb95-4f13-ae42-561c1a08001d, cid=b3bf1976-abcf-4031-9dc5-3474483ce86c, cid=a1d19887-ae12-4ec4-b9bb-00b06da4187a, cid=37a5237a-63c4-413f-93e2-202b87df0776, cid=891f9f01-5131-4662-ac1e-51065c7abe12, cid=9488ede0-b52c-492e-a69d-29fa1d9fa238

| Paso | Resultado | Detalle |
|---|---|---|
| CLIENTE → R24 GET /clients | OK | 403 FORBIDDEN cid=4681197a |
| CLIENTE → R29 GET /users | OK | 403 FORBIDDEN cid=b3bf1976 |
| CLIENTE → R17 GET /orders/dispatch-queue | OK | 403 FORBIDDEN cid=a1d19887 |
| CLIENTE → R42 GET /orders/kitchen-stream | OK | 403 FORBIDDEN cid=37a5237a |
| CLIENTE → R19 GET /reports/sales | OK | 403 FORBIDDEN cid=891f9f01 |
| DESPACHO → R30 POST /users | OK | 403 FORBIDDEN cid=9488ede0 |
| Sin cambios en fk_auth.cuentas | OK | 6 → 6 |
| escritorio: admin.php como CLIENTE sin pestañas y con aviso | OK | pestañas 0; "Ingresa con una cuenta del personal que tenga permisos de administraci" |
| movil: admin.php como CLIENTE sin pestañas y con aviso | OK | pestañas 0; "Ingresa con una cuenta del personal que tenga permisos de administraci" |

Evidencias:
- RUN01-E087 (red): `RUN01/PR10/RUN01-E087-intercambios.json` — Llamadas protegidas con roles sin el permiso
- RUN01-E088 (log): `RUN01/PR10/RUN01-E088-traza-denegado.txt` — Auth: permiso DENEGADO (fk_auth.rol_permisos); el gateway no enruta [cid=4681197a-eb95-4f13-ae42-561c1a08001d]
- RUN01-E089 (captura): `RUN01/PR10/RUN01-E089-ui-admin-como-cliente-escritorio.png` — admin.php abierto por un CLIENTE (escritorio)
- RUN01-E090 (captura): `RUN01/PR10/RUN01-E090-ui-admin-como-cliente-movil.png` — admin.php abierto por un CLIENTE (movil)

## PR11 — Recurso ajeno (pedido, boleta, PDF y GraphQL)

- Criterio CA11: Un segundo cliente que pide el pedido, la boleta, el PDF o G01 del primero recibe 404/NOT_FOUND sin datos del pedido; el dueño sí los ve; la BD no cambia.
- Estado: **Aprobada**
- Esperado: Un segundo cliente que pide el pedido, la boleta, el PDF o G01 del primero recibe 404/NOT_FOUND sin datos del pedido; el dueño sí los ve; la BD no cambia.
- Observado: Cliente A (dueño): pedido 200, boleta 200, G01 con datos: 200 / 200 / G01 con datos | Cliente B: pedido 404, boleta 404, PDF 404, G01 NOT_FOUND; sin datos del pedido: 404 / 404 / 404 / G01 NOT_FOUND | BD sin cambios: pedido idéntico antes y después
- Vinculación: pedido=cd46ad58-367d-47f5-9eb4-1dfb4cc57aea, cid=cb896f24-20ac-4662-85d2-bd5033442ed6, cid=7dd24e11-c904-4d1f-a708-b80b59b00ac0, cid=7871a4ff-0625-48b5-88eb-9fef662bad6d, cid=d87daee0-a165-4795-afbc-7993c57983e8

| Paso | Resultado | Detalle |
|---|---|---|
| Cliente A (dueño): pedido 200, boleta 200, G01 con datos | OK | 200 / 200 / G01 con datos |
| Cliente B: pedido 404, boleta 404, PDF 404, G01 NOT_FOUND; sin datos del pedido | OK | 404 / 404 / 404 / G01 NOT_FOUND |
| BD sin cambios | OK | pedido idéntico antes y después |

Evidencias:
- RUN01-E091 (red): `RUN01/PR11/RUN01-E091-intercambios.json` — Dueño vs. otro cliente (REST y GraphQL) [pedido=cd46ad58-367d-47f5-9eb4-1dfb4cc57aea]
- RUN01-E092 (sql): `RUN01/PR11/RUN01-E092-bd-antes-despues.txt` — El pedido no cambia [pedido=cd46ad58-367d-47f5-9eb4-1dfb4cc57aea]
- RUN01-E093 (log): `RUN01/PR11/RUN01-E093-traza-ajeno.txt` — orders/graphql responden NOT_FOUND al no ser el dueño [cid=cb896f24-20ac-4662-85d2-bd5033442ed6]

## PR12 — Acceso directo a los servicios privados

- Criterio CA12: Desde un contenedor dentro de la red interna: sin credencial de servicio → 401; con credencial inventada → 401; con JWT forjado (otra clave) → 401; gRPC a orders sin credencial → UNAUTHENTICATED. Los puertos internos no se publican al equipo.
- Estado: **Aprobada**
- Esperado: Desde un contenedor dentro de la red interna: sin credencial de servicio → 401; con credencial inventada → 401; con JWT forjado (otra clave) → 401; gRPC a orders sin credencial → UNAUTHENTICATED. Los puertos internos no se publican al equipo.
- Observado: Sin credencial de servicio → 401: {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Falta credencial de servicio","huella":null,"cid":"intruso-sin-credencial"} | Credencial inventada → 401: {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Credencial de servicio inválida","huella":"ddb2a862","cid":"intruso-credencial-falsa"} | Credencial válida + JWT forjado con otra clave → 401: {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Token con clave desconocida","huella":"(credencial real, se omite)","cid":"intruso-jwt-forjado"} | gRPC StreamKitchenOrders sin credencial y con una inventada → UNAUTHENTICATED: {"destino":"orders:50051","sinCredencial":"UNAUTHENTICATED","credencialFalsa":"UNAUTHENTICATED","cids":["grpc-sin-credencial-1796769999166","grpc-credencial-falsa-1796769999166"]} | Solo frontend, gateway y simuladores publican puertos (Vault solo en 127.0.0.1): publican: fk-frontend, fk-gateway, fk-servipag, fk-correo, fk-vault
- Vinculación: cid=intruso-sin-credencial, cid=intruso-credencial-falsa, cid=intruso-jwt-forjado

| Paso | Resultado | Detalle |
|---|---|---|
| Sin credencial de servicio → 401 | OK | {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Falta credencial de servicio","huella":null,"cid":"intruso-sin-credencial"} |
| Credencial inventada → 401 | OK | {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Credencial de servicio inválida","huella":"ddb2a862","cid":"intruso-credencial-falsa"} |
| Credencial válida + JWT forjado con otra clave → 401 | OK | {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Token con clave desconocida","huella":"(credencial real, se omite)","cid":"intruso-jwt-forjado"} |
| gRPC StreamKitchenOrders sin credencial y con una inventada → UNAUTHENTICATED | OK | {"destino":"orders:50051","sinCredencial":"UNAUTHENTICATED","credencialFalsa":"UNAUTHENTICATED","cids":["grpc-sin-credencial-1796769999166","grpc-credencial-falsa-1796769999166"]} |
| Solo frontend, gateway y simuladores publican puertos (Vault solo en 127.0.0.1) | OK | publican: fk-frontend, fk-gateway, fk-servipag, fk-correo, fk-vault |

Evidencias:
- RUN01-E094 (salida): `RUN01/PR12/RUN01-E094-sondas.json` — Resultado de las sondas desde dentro de la red interna
- RUN01-E095 (salida): `RUN01/PR12/RUN01-E095-puertos-publicados.txt` — docker ps: puertos publicados por cada contenedor
- RUN01-E096 (log): `RUN01/PR12/RUN01-E096-orders-rechazos.txt` — fk-orders: [RECHAZADO] para cada intento

## PR14 — Despacho en vivo por gRPC desde la interfaz

- Criterio CA14: Con despacho.php abierto (stream R42 → gRPC), un pedido pagado aparece sin recargar (NUEVO); los cambios EN_PREPARACION → EN_CAMINO → ENTREGADO se reflejan y quedan en la BD; PAGADO → ENTREGADO directo → 409.
- Estado: **Aprobada**
- Esperado: Con despacho.php abierto (stream R42 → gRPC), un pedido pagado aparece sin recargar (NUEVO); los cambios EN_PREPARACION → EN_CAMINO → ENTREGADO se reflejan y quedan en la BD; PAGADO → ENTREGADO directo → 409.
- Observado: despacho.php conectada en vivo (R42 → gRPC StreamKitchenOrders → SSE): ● En vivo por gRPC (StreamKitchenOrders) | El pedido pagado aparece sin recargar (evento NUEVO): 3 ms después del pago; pedido E3394987 | Transición inválida PAGADO → ENTREGADO → 409: 409 | Botón "Tomar e imprimir orden" → EN_PREPARACION en pantalla y en la BD: pantalla true; BD EN_PREPARACION | Botón "Entregar a chofer" → EN_CAMINO en pantalla y en la BD: pantalla true; BD EN_CAMINO | Marcar entregado → sale de la cola (SALE_DE_COLA) y queda ENTREGADO: sale true; BD ENTREGADO
- Vinculación: pedido=e3394987-e73d-4577-a7d3-782665674df1

| Paso | Resultado | Detalle |
|---|---|---|
| despacho.php conectada en vivo (R42 → gRPC StreamKitchenOrders → SSE) | OK | ● En vivo por gRPC (StreamKitchenOrders) |
| El pedido pagado aparece sin recargar (evento NUEVO) | OK | 3 ms después del pago; pedido E3394987 |
| Transición inválida PAGADO → ENTREGADO → 409 | OK | 409 |
| Botón "Tomar e imprimir orden" → EN_PREPARACION en pantalla y en la BD | OK | pantalla true; BD EN_PREPARACION |
| Botón "Entregar a chofer" → EN_CAMINO en pantalla y en la BD | OK | pantalla true; BD EN_CAMINO |
| Marcar entregado → sale de la cola (SALE_DE_COLA) y queda ENTREGADO | OK | sale true; BD ENTREGADO |

Evidencias:
- RUN01-E097 (captura): `RUN01/PR14/RUN01-E097-01-cola-en-vivo.png` — Cola de cocina conectada en vivo
- RUN01-E098 (captura): `RUN01/PR14/RUN01-E098-02-pedido-nuevo.png` — La tarjeta del pedido nuevo llega por gRPC/SSE (aviso arriba y tarjeta en la cola) [pedido=e3394987-e73d-4577-a7d3-782665674df1]
- RUN01-E099 (captura): `RUN01/PR14/RUN01-E099-03-en_preparacion.png` — Estado EN_PREPARACION reflejado en la cola
- RUN01-E100 (captura): `RUN01/PR14/RUN01-E100-03-en_camino.png` — Estado EN_CAMINO reflejado en la cola
- RUN01-E101 (captura): `RUN01/PR14/RUN01-E101-04-entregado.png` — El pedido entregado sale de la cola
- RUN01-E102 (sql): `RUN01/PR14/RUN01-E102-bd-pedido-y-ordenes.txt` — Persistencia de estados y orden de despacho [pedido=e3394987-e73d-4577-a7d3-782665674df1]
- RUN01-E103 (log): `RUN01/PR14/RUN01-E103-orders-grpc.txt` — fk-orders: servidor gRPC (snapshot, NUEVO, CAMBIO_ESTADO, SALE_DE_COLA)
- RUN01-E104 (log): `RUN01/PR14/RUN01-E104-gateway-grpc.txt` — fk-gateway: cliente gRPC y reenvío SSE al navegador
- RUN01-E105 (red): `RUN01/PR14/RUN01-E105-red-navegador.json` — Red del navegador (R42 y R18)

## PR15 — Reporte de ventas con la venta nueva y exportación

- Criterio CA15: El reporte (R19) del período incluye el pedido pagado en la ejecución (frescura ≤ 30 s, ingesta por outbox); la pestaña muestra el reporte; PDF y Excel se descargan (R33); DESPACHO → 403; rango > 366 días → 400.
- Estado: **Aprobada**
- Esperado: El reporte (R19) del período incluye el pedido pagado en la ejecución (frescura ≤ 30 s, ingesta por outbox); la pestaña muestra el reporte; PDF y Excel se descargan (R33); DESPACHO → 403; rango > 366 días → 400.
- Observado: R19 coincide con los pedidos pagados en fk_orders (frescura de la ingesta por outbox): 200: 5 pedidos / $55410; BD 5 / $55410; 0 s de espera | Reporte sin datos personales: sin correo, RUN ni dirección | DESPACHO → 403; rango > 366 días → 400: 403 / 400 | La pantalla muestra el total del reporte: incluye $55410 | Descarga PDF (R33): reporte-ventas_2026-12-07_2026-12-09.pdf 2502 B | Descarga XLSX (R33): reporte-ventas_2026-12-07_2026-12-09.xlsx 9367 B
- Vinculación: cid=bfb8e868-4a20-4f19-9fd6-136a9b40f121

| Paso | Resultado | Detalle |
|---|---|---|
| R19 coincide con los pedidos pagados en fk_orders (frescura de la ingesta por outbox) | OK | 200: 5 pedidos / $55410; BD 5 / $55410; 0 s de espera |
| Reporte sin datos personales | OK | sin correo, RUN ni dirección |
| DESPACHO → 403; rango > 366 días → 400 | OK | 403 / 400 |
| La pantalla muestra el total del reporte | OK | incluye $55410 |
| Descarga PDF (R33) | OK | reporte-ventas_2026-12-07_2026-12-09.pdf 2502 B |
| Descarga XLSX (R33) | OK | reporte-ventas_2026-12-07_2026-12-09.xlsx 9367 B |

Evidencias:
- RUN01-E106 (mongo): `RUN01/PR15/RUN01-E106-mongo-ventas.txt` — MongoDB fk_analytics: colecciones y documentos (ingesta desde orders)
- RUN01-E107 (sql): `RUN01/PR15/RUN01-E107-bd-pagados.txt` — Referencia en la base transaccional
- RUN01-E108 (captura): `RUN01/PR15/RUN01-E108-ui-reporte.png` — admin.php → Reporte de ventas (dueño)
- RUN01-E109 (archivo): `RUN01/PR15/RUN01-E109-reporte-ventas_2026-12-07_2026-12-09.pdf` — Reporte descargado desde la interfaz (PDF)
- RUN01-E110 (archivo): `RUN01/PR15/RUN01-E110-reporte-ventas_2026-12-07_2026-12-09.xlsx` — Reporte descargado desde la interfaz (XLSX)
- RUN01-E111 (red): `RUN01/PR15/RUN01-E111-intercambios.json` — Consultas al reporte (incluye esperas de consistencia)

## PR16 — Privilegios editables sin escalamiento

- Criterio CA16: ADMIN da y quita clientes.ver al rol DUEÑO (200, reflejado en fk_auth.rol_permisos); el DUEÑO no puede darse permisos que no tiene (403); ADMIN lista clientes con RUN enmascarado.
- Estado: **Aprobada**
- Esperado: ADMIN da y quita clientes.ver al rol DUEÑO (200, reflejado en fk_auth.rol_permisos); el DUEÑO no puede darse permisos que no tiene (403); ADMIN lista clientes con RUN enmascarado.
- Observado: Dueño sin clientes.ver → 403 y no puede dárselo (403): 403 / 403 | ADMIN se lo da → fila en fk_auth.rol_permisos; dueño ve clientes (RUN enmascarado): 200; BD 1; lista 200 (3 filas, RUN enmascarado true) | ADMIN lo quita → fila eliminada; dueño vuelve a 403: 200; BD 0; 403
- Vinculación: cid=c8388fc0-90aa-428f-8d23-0cfb959b2a94, cid=3862e1e2-63e6-46d7-a668-ead03f1bced9, cid=4ed92aad-3435-4ee3-bdfc-0f8e0f5982d8

| Paso | Resultado | Detalle |
|---|---|---|
| Dueño sin clientes.ver → 403 y no puede dárselo (403) | OK | 403 / 403 |
| ADMIN se lo da → fila en fk_auth.rol_permisos; dueño ve clientes (RUN enmascarado) | OK | 200; BD 1; lista 200 (3 filas, RUN enmascarado true) |
| ADMIN lo quita → fila eliminada; dueño vuelve a 403 | OK | 200; BD 0; 403 |

Evidencias:
- RUN01-E112 (red): `RUN01/PR16/RUN01-E112-intercambios.json` — Cambios de privilegios y su efecto
- RUN01-E113 (sql): `RUN01/PR16/RUN01-E113-bd-rol-permisos.txt` — Permisos del rol DUENO al terminar (restaurados)
- RUN01-E114 (log): `RUN01/PR16/RUN01-E114-traza-escalamiento.txt` — Auth rechaza el autoescalamiento del dueño [cid=c8388fc0-90aa-428f-8d23-0cfb959b2a94]

## PR17 — Pago por depósito confirmado por el personal

- Criterio CA17: El cliente inicia un pago DEPOSITO (pendiente); un CLIENTE no puede confirmarlo (403); el ADMIN lo confirma con N° de operación (200, folio) y el pedido queda PAGADO; el mismo N° de operación otra vez → 422.
- Estado: **Aprobada**
- Esperado: El cliente inicia un pago DEPOSITO (pendiente); un CLIENTE no puede confirmarlo (403); el ADMIN lo confirma con N° de operación (200, folio) y el pedido queda PAGADO; el mismo N° de operación otra vez → 422.
- Observado: Pago DEPOSITO pendiente con instrucciones y visible para el ADMIN: 201; pendientes 1 | CLIENTE no confirma (403); ADMIN confirma (200, folio): 403 / 200 B-000006 | Pedido PAGADO en la BD; N° de operación repetido → 422: BD PAGADO; repetido 422
- Vinculación: pedido=efdc85ae-568b-400f-9bbd-fbeead6cf0cf, cid=84ec133d-ce10-41bf-81d9-cffd25578061

| Paso | Resultado | Detalle |
|---|---|---|
| Pago DEPOSITO pendiente con instrucciones y visible para el ADMIN | OK | 201; pendientes 1 |
| CLIENTE no confirma (403); ADMIN confirma (200, folio) | OK | 403 / 200 B-000006 |
| Pedido PAGADO en la BD; N° de operación repetido → 422 | OK | BD PAGADO; repetido 422 |

Evidencias:
- RUN01-E115 (red): `RUN01/PR17/RUN01-E115-intercambios.json` — Pago por depósito y confirmación [pedido=efdc85ae-568b-400f-9bbd-fbeead6cf0cf]
- RUN01-E116 (sql): `RUN01/PR17/RUN01-E116-bd-deposito.txt` — Persistencia del depósito confirmado [pedido=efdc85ae-568b-400f-9bbd-fbeead6cf0cf]
- RUN01-E117 (log): `RUN01/PR17/RUN01-E117-traza-confirmacion.txt` — Confirmación: payments aprueba y orders marca PAGADO [cid=84ec133d-ce10-41bf-81d9-cffd25578061]

## PR18 — Bitácora con el mismo identificador de correlación

- Criterio CA18: Una acción que cambia datos y un rechazo 403 de la ejecución aparecen en R32 y en MongoDB fk_auditoria con el mismo correlationId, ruta, estado y rol, sin datos personales (IP en hash).
- Estado: **Aprobada**
- Esperado: Una acción que cambia datos y un rechazo 403 de la ejecución aparecen en R32 y en MongoDB fk_auditoria con el mismo correlationId, ruta, estado y rol, sin datos personales (IP en hash).
- Observado: La escritura (crear pedido) está en R32 con su cid, ruta, estado y rol: R06 201 OK rol CLIENTE | El rechazo 403 está en R32 como RECHAZADO: R24 403 RECHAZADO FORBIDDEN | En MongoDB fk_auditoria con los mismos cid y sin datos personales (IP en hash): sin correo, dirección, contraseña ni cookies
- Vinculación: cid=6f593db7-95e1-4875-9e92-1d8eb9a5d11c, cid=4681197a-eb95-4f13-ae42-561c1a08001d

| Paso | Resultado | Detalle |
|---|---|---|
| La escritura (crear pedido) está en R32 con su cid, ruta, estado y rol | OK | R06 201 OK rol CLIENTE |
| El rechazo 403 está en R32 como RECHAZADO | OK | R24 403 RECHAZADO FORBIDDEN |
| En MongoDB fk_auditoria con los mismos cid y sin datos personales (IP en hash) | OK | sin correo, dirección, contraseña ni cookies |

Evidencias:
- RUN01-E118 (mongo): `RUN01/PR18/RUN01-E118-mongo-auditoria.txt` — Documentos de fk_auditoria.eventos de esos cid [cid=6f593db7-95e1-4875-9e92-1d8eb9a5d11c]
- RUN01-E119 (red): `RUN01/PR18/RUN01-E119-intercambios.json` — Consulta de la bitácora por correlationId (R32)

## PR22 — Validaciones y mensajes en móvil y escritorio

- Criterio CA22: En 390×844 y 1366×768: login con clave errónea muestra el mensaje del servidor sin entrar; el menú colapsado se abre; el carrito vacío avisa; los formularios marcan campos obligatorios.
- Estado: **Aprobada**
- Esperado: En 390×844 y 1366×768: login con clave errónea muestra el mensaje del servidor sin entrar; el menú colapsado se abre; el carrito vacío avisa; los formularios marcan campos obligatorios.
- Observado: escritorio: clave errónea → mensaje y sin sesión: 401: "Credenciales inválidas" | escritorio: carrito vacío avisa: Tu carrito está vacío | escritorio: registro vacío no se envía y marca campos obligatorios: 9 campos inválidos; envío al servidor: false | movil: clave errónea → mensaje y sin sesión: 401: "Credenciales inválidas" | móvil: el menú colapsado se abre con el botón: antes false; después true | movil: carrito vacío avisa: Tu carrito está vacío | movil: registro vacío no se envía y marca campos obligatorios: 9 campos inválidos; envío al servidor: false
- Vinculación: —

| Paso | Resultado | Detalle |
|---|---|---|
| escritorio: clave errónea → mensaje y sin sesión | OK | 401: "Credenciales inválidas" |
| escritorio: carrito vacío avisa | OK | Tu carrito está vacío |
| escritorio: registro vacío no se envía y marca campos obligatorios | OK | 9 campos inválidos; envío al servidor: false |
| movil: clave errónea → mensaje y sin sesión | OK | 401: "Credenciales inválidas" |
| móvil: el menú colapsado se abre con el botón | OK | antes false; después true |
| movil: carrito vacío avisa | OK | Tu carrito está vacío |
| movil: registro vacío no se envía y marca campos obligatorios | OK | 9 campos inválidos; envío al servidor: false |

Evidencias:
- RUN01-E120 (captura): `RUN01/PR22/RUN01-E120-escritorio-login-erroneo.png` — Login con clave errónea (escritorio) [cid=2e326d29-e3bf-4f11-94dc-d3739b0734c5]
- RUN01-E121 (captura): `RUN01/PR22/RUN01-E121-escritorio-carrito-vacio.png` — Carrito vacío (escritorio)
- RUN01-E122 (captura): `RUN01/PR22/RUN01-E122-escritorio-registro-vacio.png` — Registro vacío: el navegador marca los obligatorios (escritorio)
- RUN01-E123 (captura): `RUN01/PR22/RUN01-E123-movil-login-erroneo.png` — Login con clave errónea (movil) [cid=fa166695-05d4-4e7a-8b5b-554cb9d6d3a2]
- RUN01-E124 (captura): `RUN01/PR22/RUN01-E124-movil-menu-abierto.png` — Menú colapsado abierto con el botón (móvil)
- RUN01-E125 (captura): `RUN01/PR22/RUN01-E125-movil-carrito-vacio.png` — Carrito vacío (movil)
- RUN01-E126 (captura): `RUN01/PR22/RUN01-E126-movil-registro-vacio.png` — Registro vacío: el navegador marca los obligatorios (movil)

## PR19 — Rotación de una credencial interna con continuidad del pago (C5)

- Criterio CA19: Rotar payments-orders-token en Vault crea una versión nueva (huella distinta); durante la gracia orders acepta la nueva y la anterior; vencida la gracia la anterior → 401 'revocada' y la nueva → 200; un ciclo continuo de compra+pago no registra fallas antes, durante ni después; ningún valor del secreto aparece en los logs recogidos.
- Estado: **Aprobada**
- Esperado: Rotar payments-orders-token en Vault crea una versión nueva (huella distinta); durante la gracia orders acepta la nueva y la anterior; vencida la gracia la anterior → 401 'revocada' y la nueva → 200; un ciclo continuo de compra+pago no registra fallas antes, durante ni después; ningún valor del secreto aparece en los logs recogidos.
- Observado: Versión nueva en el administrador de secretos (huella distinta): v1 ab002613 → v2 e858ed9f (vault) | Durante la gracia orders acepta la anterior y la nueva: anterior 200, nueva 200 | Vencida la gracia: anterior → 401 'revocada' (y queda en el log); nueva → 200: anterior 401 Credencial de servicio revocada; nueva 200; línea en log true | Ciclo continuo de compra + pago sin fallas antes, durante y después: antes: 2 OK / 0 fallas; rotacion: 0 OK / 0 fallas; gracia: 10 OK / 0 fallas; despues: 2 OK / 0 fallas | Ningún valor del secreto en logs ni en la auditoría de Vault: v1 0, v2 0 en 1507347 bytes | Auditoría de Vault: quién leyó el secreto: token-operador-fukusuke (read): 3; token-operador-fukusuke (update): 1; AppRole orders (read): 2; AppRole payments (read): 1
- Vinculación: secreto=payments-orders-token, cid=rotacion-gracia-v1, cid=rotacion-despues-v1, folio=B-000007, folio=B-000008, folio=B-000009

| Paso | Resultado | Detalle |
|---|---|---|
| Versión nueva en el administrador de secretos (huella distinta) | OK | v1 ab002613 → v2 e858ed9f (vault) |
| Durante la gracia orders acepta la anterior y la nueva | OK | anterior 200, nueva 200 |
| Vencida la gracia: anterior → 401 'revocada' (y queda en el log); nueva → 200 | OK | anterior 401 Credencial de servicio revocada; nueva 200; línea en log true |
| Ciclo continuo de compra + pago sin fallas antes, durante y después | OK | antes: 2 OK / 0 fallas; rotacion: 0 OK / 0 fallas; gracia: 10 OK / 0 fallas; despues: 2 OK / 0 fallas |
| Ningún valor del secreto en logs ni en la auditoría de Vault | OK | v1 0, v2 0 en 1507347 bytes |
| Auditoría de Vault: quién leyó el secreto | — | token-operador-fukusuke (read): 3; token-operador-fukusuke (update): 1; AppRole orders (read): 2; AppRole payments (read): 1 |

Evidencias:
- RUN01-E127 (salida): `RUN01/PR19/RUN01-E127-consola.txt` — Salida de la prueba de rotación (ciclos, rotación y sondas)
- RUN01-E128 (informe): `RUN01/PR19/RUN01-E128-rotacion.json` — Informe completo: versiones y huellas, sondas, ciclos, logs y auditoría de Vault
- RUN01-E129 (informe): `RUN01/PR19/RUN01-E129-rotacion.md` — Resumen legible de la rotación

## PR20 — Mínimo privilegio en secretos, base de datos y red

- Criterio CA20: Cada AppRole lee sus referencias (200) y no las de otro servicio (403); cada contenedor recibe en /run/secrets solo sus credenciales de Vault; cada usuario MySQL solo tiene permisos sobre su esquema y no lee otro; el usuario de analytics no lee la base de audit; solo frontend, gateway y simuladores publican puertos.
- Estado: **Aprobada**
- Esperado: Cada AppRole lee sus referencias (200) y no las de otro servicio (403); cada contenedor recibe en /run/secrets solo sus credenciales de Vault; cada usuario MySQL solo tiene permisos sobre su esquema y no lee otro; el usuario de analytics no lee la base de audit; solo frontend, gateway y simuladores publican puertos.
- Observado: vault: 9 comprobaciones: todas correctas | contenedores: 9 comprobaciones: todas correctas | mysql: 5 comprobaciones: todas correctas | mongo: 2 comprobaciones: todas correctas | red: 2 comprobaciones: todas correctas
- Vinculación: —

| Paso | Resultado | Detalle |
|---|---|---|
| vault: 9 comprobaciones | OK | todas correctas |
| contenedores: 9 comprobaciones | OK | todas correctas |
| mysql: 5 comprobaciones | OK | todas correctas |
| mongo: 2 comprobaciones | OK | todas correctas |
| red: 2 comprobaciones | OK | todas correctas |

Evidencias:
- RUN01-E130 (informe): `RUN01/PR20/RUN01-E130-minimo-privilegio.json` — Resultado por servicio: Vault, /run/secrets, MySQL, MongoDB y red
- RUN01-E131 (informe): `RUN01/PR20/RUN01-E131-minimo-privilegio.md` — Tablas de mínimo privilegio

## PR21 — Sin secretos en el repositorio, su historial ni los logs

- Criterio CA21: Ningún valor de secrets/ (ni versiones anteriores rotadas) ni patrones de claves privadas/API keys aparecen en los archivos versionados, en todo el historial git, en las imágenes construidas ni en los logs de los contenedores y de la ejecución.
- Estado: **Aprobada**
- Esperado: Ningún valor de secrets/ (ni versiones anteriores rotadas) ni patrones de claves privadas/API keys aparecen en los archivos versionados, en todo el historial git, en las imágenes construidas ni en los logs de los contenedores y de la ejecución.
- Observado: archivos versionados: 281; hallazgos 0 | historial git (git log -p --all): 125 commits, 76793994 bytes; hallazgos 0 | logs de 16 contenedores + auditoría de Vault: 3471243 bytes; hallazgos 0 | contenido de la imagen (dentro de fk-orders, sin node_modules): /app; hallazgos 0 | carpeta evidencias: 131 archivos; hallazgos 0 | carpeta tests\resultados: 41 archivos; hallazgos 0 | Valores buscados: 66 valores de 66 referencias + 5 patrones
- Vinculación: —

| Paso | Resultado | Detalle |
|---|---|---|
| archivos versionados | OK | 281; hallazgos 0 |
| historial git (git log -p --all) | OK | 125 commits, 76793994 bytes; hallazgos 0 |
| logs de 16 contenedores + auditoría de Vault | OK | 3471243 bytes; hallazgos 0 |
| contenido de la imagen (dentro de fk-orders, sin node_modules) | OK | /app; hallazgos 0 |
| carpeta evidencias | OK | 131 archivos; hallazgos 0 |
| carpeta tests\resultados | OK | 41 archivos; hallazgos 0 |
| Valores buscados | — | 66 valores de 66 referencias + 5 patrones |

Evidencias:
- RUN01-E132 (informe): `RUN01/PR21/RUN01-E132-escaneo-secretos.json` — Hallazgos por fuente (sin valores)
- RUN01-E133 (informe): `RUN01/PR21/RUN01-E133-escaneo-secretos.md` — Resumen del escaneo
