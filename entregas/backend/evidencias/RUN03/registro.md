# Registro de ejecución RUN03

| Campo | Valor |
|---|---|
| Ejecución | RUN03 |
| Versión (commit) | 10c6689 (rama final) |
| Protocolo | PROTO-1.1 |
| Inicio | 08-12-2026, 8:00:03 p. m. (America/Santiago) |
| Fin | 08-12-2026, 8:04:07 p. m. |
| Ejecutor | Osvaldo Caraccioli |
| Entorno | Windows_NT 10.0.26300 (OsvaldoOCC) · Docker 29.9.3 (linux/amd64) · docker-compose.e3.yml (proyecto fukusuke-e3) · secretos: vault · Node v24.21.0 |
| Navegador | Chromium 153.0.8010.12 (Playwright, headless) |
| Viewports | escritorio 1366×768; movil 390×844 (emulación móvil de Chromium, no dispositivo físico) |
| Datos | Estado inicial restaurado con e3-restaurar.bat: carta real del local (11 productos), cuentas del local y un cliente de prueba (seed); los clientes y pedidos que crea la ejecución son ficticios |
| Dependencias | Servicios propios reales en contenedores (gateway, auth, inventory, orders, clients, payments, analytics, audit, graphql, MySQL, MongoDB, Vault). Dobles de prueba declarados: simulador de Servipag y simulador de correo |

Resultado: **22 aprobadas, 0 fallidas, 0 bloqueadas, 0 no ejecutadas** de 22.

## PR01 — La carta de la interfaz coincide con la API y con la base

- Criterio CA01: La pantalla menu.php muestra exactamente los productos disponibles que entrega R01 (mismos nombres y precios) y que están con disponible=1 en fk_inventory.productos; en escritorio (1366×768) y móvil (390×844).
- Estado: **Aprobada**
- Esperado: La pantalla menu.php muestra exactamente los productos disponibles que entrega R01 (mismos nombres y precios) y que están con disponible=1 en fk_inventory.productos; en escritorio (1366×768) y móvil (390×844).
- Observado: UI 11; R01 11 (status 200, inventory); BD 11 | UI 11; R01 11 (status 200, inventory (caché)); BD 11
- Vinculación: cid=fd40cd62-d5a8-434b-9bc0-0ad9a6c7199e, cid=d9247319-2514-4c67-bf57-55657c9e203b

| Paso | Resultado | Detalle |
|---|---|---|
| escritorio: tarjetas UI = productos R01 = filas BD | OK | UI 11; R01 11 (status 200, inventory); BD 11 |
| movil: tarjetas UI = productos R01 = filas BD | OK | UI 11; R01 11 (status 200, inventory (caché)); BD 11 |

Evidencias:
- RUN03-E001 (sql): `RUN03/PR01/RUN03-E001-bd-productos-disponibles.txt` — Persistencia: productos con disponible=1 en fk_inventory
- RUN03-E002 (captura): `RUN03/PR01/RUN03-E002-ui-carta-escritorio.png` — menu.php en escritorio (1366×768)
- RUN03-E003 (red): `RUN03/PR01/RUN03-E003-red-r01-escritorio.json` — Respuesta de R01 vista por el navegador (escritorio) [cid=fd40cd62-d5a8-434b-9bc0-0ad9a6c7199e]
- RUN03-E004 (log): `RUN03/PR01/RUN03-E004-traza-r01-escritorio.txt` — Logs gateway → inventory del cid fd40cd62 (puede venir de la caché del gateway) [cid=fd40cd62-d5a8-434b-9bc0-0ad9a6c7199e]
- RUN03-E005 (captura): `RUN03/PR01/RUN03-E005-ui-carta-movil.png` — menu.php en movil (390×844)
- RUN03-E006 (red): `RUN03/PR01/RUN03-E006-red-r01-movil.json` — Respuesta de R01 vista por el navegador (movil) [cid=d9247319-2514-4c67-bf57-55657c9e203b]
- RUN03-E007 (log): `RUN03/PR01/RUN03-E007-traza-r01-movil.txt` — Logs gateway → inventory del cid d9247319 (puede venir de la caché del gateway) [cid=d9247319-2514-4c67-bf57-55657c9e203b]

## PR02 — Carta con inventory detenido y recuperación

- Criterio CA02: Con inventory detenido, R01 responde 503 sin productos y la pantalla muestra 'No pudimos cargar la carta' (no una carta vacía ni datos locales); al reiniciar inventory la misma pantalla vuelve a mostrar la carta.
- Estado: **Aprobada**
- Esperado: Con inventory detenido, R01 responde 503 sin productos y la pantalla muestra 'No pudimos cargar la carta' (no una carta vacía ni datos locales); al reiniciar inventory la misma pantalla vuelve a mostrar la carta.
- Observado: docker stop fk-inventory: unhealthy | R01 con inventory detenido (caché del gateway vencida): 503 SERVICE_UNAVAILABLE (esperas de caché: 12) | escritorio: la pantalla avisa el error y no muestra productos: No pudimos cargar la carta en este momento. Intenta nuevamente en unos segundos. Reintenta | movil: la pantalla avisa el error y no muestra productos: No pudimos cargar la carta en este momento. Intenta nuevamente en unos segundos. Reintenta | docker start fk-inventory y salud: healthy | escritorio: la carta vuelve a cargarse: R01 200 cid=6e15cb06 | movil: la carta vuelve a cargarse: R01 200 cid=fe862e91
- Vinculación: cid=3ad50218-5fad-463e-8c5d-b8213cea93cd

| Paso | Resultado | Detalle |
|---|---|---|
| docker stop fk-inventory | OK | unhealthy |
| R01 con inventory detenido (caché del gateway vencida) | OK | 503 SERVICE_UNAVAILABLE (esperas de caché: 12) |
| escritorio: la pantalla avisa el error y no muestra productos | OK | No pudimos cargar la carta en este momento. Intenta nuevamente en unos segundos. Reintenta |
| movil: la pantalla avisa el error y no muestra productos | OK | No pudimos cargar la carta en este momento. Intenta nuevamente en unos segundos. Reintenta |
| docker start fk-inventory y salud | OK | healthy |
| escritorio: la carta vuelve a cargarse | OK | R01 200 cid=6e15cb06 |
| movil: la carta vuelve a cargarse | OK | R01 200 cid=fe862e91 |

Evidencias:
- RUN03-E008 (red): `RUN03/PR02/RUN03-E008-r01-inventory-detenido.json` — R01 durante la caída de inventory [cid=3ad50218-5fad-463e-8c5d-b8213cea93cd]
- RUN03-E009 (captura): `RUN03/PR02/RUN03-E009-ui-carta-sin-inventory-escritorio.png` — menu.php con inventory detenido (escritorio)
- RUN03-E010 (captura): `RUN03/PR02/RUN03-E010-ui-carta-sin-inventory-movil.png` — menu.php con inventory detenido (movil)
- RUN03-E011 (log): `RUN03/PR02/RUN03-E011-traza-caida.txt` — Log del gateway: inventory no respondió [cid=3ad50218-5fad-463e-8c5d-b8213cea93cd]
- RUN03-E012 (captura): `RUN03/PR02/RUN03-E012-ui-carta-recuperada-escritorio.png` — menu.php después de reiniciar inventory (escritorio)
- RUN03-E013 (captura): `RUN03/PR02/RUN03-E013-ui-carta-recuperada-movil.png` — menu.php después de reiniciar inventory (movil)

## PR03 — Producto deshabilitado por el ADMIN desaparece de la carta

- Criterio CA03: Tras PUT R16 con disponible=false (ADMIN, 200), el producto no aparece en R01 ni en la BD como disponible; un CLIENTE que intenta lo mismo recibe 403 y el precio no cambia.
- Estado: **Aprobada**
- Esperado: Tras PUT R16 con disponible=false (ADMIN, 200), el producto no aparece en R01 ni en la BD como disponible; un CLIENTE que intenta lo mismo recibe 403 y el precio no cambia.
- Observado: CLIENTE intenta cambiar el producto: 403 | ADMIN deshabilita (R16): 200 | No aparece en R01 (cliente con sesión y visitante sin caché): cliente: oculto; visitante: oculto (X-Cache MISS) | Pedido con el producto deshabilitado se rechaza: 409 PRODUCTO_NO_DISPONIBLE | Restauración: ADMIN lo vuelve a habilitar: 200 | Estado restaurado (disponible=1 y visible): disponible=1; visible true
- Vinculación: producto=26229394-7bb0-4376-8673-b22fcf153c95, cid=892daeb6-43f8-4a1a-a6cb-cb508722f218, cid=9cd940f0-b054-403d-acbd-85339c66ae2a

| Paso | Resultado | Detalle |
|---|---|---|
| CLIENTE intenta cambiar el producto | OK | 403 |
| ADMIN deshabilita (R16) | OK | 200 |
| No aparece en R01 (cliente con sesión y visitante sin caché) | OK | cliente: oculto; visitante: oculto (X-Cache MISS) |
| Pedido con el producto deshabilitado se rechaza | OK | 409 PRODUCTO_NO_DISPONIBLE |
| Restauración: ADMIN lo vuelve a habilitar | OK | 200 |
| Estado restaurado (disponible=1 y visible) | OK | disponible=1; visible true |

Evidencias:
- RUN03-E014 (red): `RUN03/PR03/RUN03-E014-intercambios.json` — Solicitudes y respuestas de la prueba (ADMIN, CLIENTE, visitante) [producto=26229394-7bb0-4376-8673-b22fcf153c95]
- RUN03-E015 (sql): `RUN03/PR03/RUN03-E015-bd-antes-durante-despues.txt` — fk_inventory.productos antes, durante y después [producto=26229394-7bb0-4376-8673-b22fcf153c95]
- RUN03-E016 (log): `RUN03/PR03/RUN03-E016-traza-r16.txt` — Gateway → auth (permiso productos.administrar) → inventory UPDATE [cid=892daeb6-43f8-4a1a-a6cb-cb508722f218]
- RUN03-E017 (log): `RUN03/PR03/RUN03-E017-traza-rechazo-cliente.txt` — Rechazo 403 del CLIENTE (inventory no recibe la solicitud) [cid=9cd940f0-b054-403d-acbd-85339c66ae2a]

## PR13 — Registro con verificación de correo desde la interfaz

- Criterio CA13: El registro desde registro.php crea la cuenta sin verificar (login → 403), llega el correo con enlace a la bandeja, el enlace activa la cuenta (200, reutilizado → 410) y el login funciona; el RUN duplicado → 409; el RUN inválido muestra el mensaje de validación en escritorio y móvil.
- Estado: **Aprobada**
- Esperado: El registro desde registro.php crea la cuenta sin verificar (login → 403), llega el correo con enlace a la bandeja, el enlace activa la cuenta (200, reutilizado → 410) y el login funciona; el RUN duplicado → 409; el RUN inválido muestra el mensaje de validación en escritorio y móvil.
- Observado: escritorio: RUN inválido → mensaje en pantalla: Datos de registro inválidos (run) | escritorio: registro 201 → login sin verificar 403 → enlace OK → reutilizado 410 → login OK; RUN duplicado 409; BD verificada y RUN cifrado: 201; 403; 410; login true; dup 409; email_verificado=1; RUN en claro: 0 | movil: RUN inválido → mensaje en pantalla: Datos de registro inválidos (run) | movil: registro 201 → login sin verificar 403 → enlace OK → reutilizado 410 → login OK; RUN duplicado 409; BD verificada y RUN cifrado: 201; 403; 410; login true; dup 409; email_verificado=1; RUN en claro: 0
- Vinculación: cid=d38f9803-816c-4c4a-9bf4-495f9c67ffd2, cid=4ffd5993-1c89-48e8-9747-6e0c7bda2fec

| Paso | Resultado | Detalle |
|---|---|---|
| escritorio: RUN inválido → mensaje en pantalla | OK | Datos de registro inválidos (run) |
| escritorio: registro 201 → login sin verificar 403 → enlace OK → reutilizado 410 → login OK; RUN duplicado 409; BD verificada y RUN cifrado | OK | 201; 403; 410; login true; dup 409; email_verificado=1; RUN en claro: 0 |
| movil: RUN inválido → mensaje en pantalla | OK | Datos de registro inválidos (run) |
| movil: registro 201 → login sin verificar 403 → enlace OK → reutilizado 410 → login OK; RUN duplicado 409; BD verificada y RUN cifrado | OK | 201; 403; 410; login true; dup 409; email_verificado=1; RUN en claro: 0 |

Evidencias:
- RUN03-E018 (captura): `RUN03/PR13/RUN03-E018-escritorio-01-run-invalido.png` — RUN inválido: mensaje del servidor en registro.php (escritorio)
- RUN03-E019 (captura): `RUN03/PR13/RUN03-E019-escritorio-02-registro-enviado.png` — Registro aceptado: correo de verificación enviado (escritorio)
- RUN03-E020 (correo): `RUN03/PR13/RUN03-E020-escritorio-03-correo.json` — Correo de verificación en la bandeja (escritorio)
- RUN03-E021 (captura): `RUN03/PR13/RUN03-E021-escritorio-04-correo-confirmado.png` — Enlace abierto: cuenta activada (escritorio)
- RUN03-E022 (captura): `RUN03/PR13/RUN03-E022-escritorio-05-login.png` — Login con el nombre de usuario (escritorio)
- RUN03-E023 (sql): `RUN03/PR13/RUN03-E023-escritorio-bd-cliente.txt` — Persistencia del cliente (RUN cifrado) y de la cuenta verificada (escritorio) [email=e3.run03.escritorio.70880001@example.com]
- RUN03-E024 (red): `RUN03/PR13/RUN03-E024-escritorio-red.json` — Red del navegador y llamadas de verificación (escritorio)
- RUN03-E025 (log): `RUN03/PR13/RUN03-E025-escritorio-traza-registro.txt` — Registro: gateway → clients → auth (cuenta) → correo (escritorio) [cid=d38f9803-816c-4c4a-9bf4-495f9c67ffd2]
- RUN03-E026 (captura): `RUN03/PR13/RUN03-E026-movil-01-run-invalido.png` — RUN inválido: mensaje del servidor en registro.php (movil)
- RUN03-E027 (captura): `RUN03/PR13/RUN03-E027-movil-02-registro-enviado.png` — Registro aceptado: correo de verificación enviado (movil)
- RUN03-E028 (correo): `RUN03/PR13/RUN03-E028-movil-03-correo.json` — Correo de verificación en la bandeja (movil)
- RUN03-E029 (captura): `RUN03/PR13/RUN03-E029-movil-04-correo-confirmado.png` — Enlace abierto: cuenta activada (movil)
- RUN03-E030 (captura): `RUN03/PR13/RUN03-E030-movil-05-login.png` — Login con el nombre de usuario (movil)
- RUN03-E031 (sql): `RUN03/PR13/RUN03-E031-movil-bd-cliente.txt` — Persistencia del cliente (RUN cifrado) y de la cuenta verificada (movil) [email=e3.run03.movil.70884454@example.com]
- RUN03-E032 (red): `RUN03/PR13/RUN03-E032-movil-red.json` — Red del navegador y llamadas de verificación (movil)
- RUN03-E033 (log): `RUN03/PR13/RUN03-E033-movil-traza-registro.txt` — Registro: gateway → clients → auth (cuenta) → correo (movil) [cid=4ffd5993-1c89-48e8-9747-6e0c7bda2fec]

## PR04 — Compra completa desde el frontend: pedido, anulación con motivo, pago Servipag y boleta

- Criterio CA04: Desde la interfaz: el pedido se crea en el servidor con el total calculado por orders; la anulación guarda el motivo; el pago Servipag deja el pedido PAGADO, el pago APROBADO y una boleta con folio; la boleta (G01) muestra el mismo folio y total; tras recargar y en una sesión nueva se ve igual; PDF descargado. Escritorio y móvil.
- Estado: **Aprobada**
- Esperado: Desde la interfaz: el pedido se crea en el servidor con el total calculado por orders; la anulación guarda el motivo; el pago Servipag deja el pedido PAGADO, el pago APROBADO y una boleta con folio; la boleta (G01) muestra el mismo folio y total; tras recargar y en una sesión nueva se ve igual; PDF descargado. Escritorio y móvil.
- Observado: escritorio: PAGADO, folio B-000021, total $11.980 | movil: PAGADO, folio B-000022, total $11.980
- Vinculación: pedido=88287a06-ff16-4782-a346-e959397dc3c5, pago=7ec36304-5ff3-4188-b6ef-8ded041ae564, folio=B-000021, cid=873af4d3-2399-4f4d-bc14-f1f3c0813fc0, cid=80be0ee0-7437-4b76-a9db-f6d7e31a9c4c, cid=9b82e1b9-d11a-4918-a7d7-039921ea8429, pedido=596a7229-2457-483e-bf19-2d2252860aa5, pago=6ed86a90-f1ea-46af-9fc0-77af55dadbc3, folio=B-000022, cid=81888b8d-409a-4a24-9059-ff8edb6383c6, cid=128fc820-010e-496b-aada-035609ef0a94, cid=fe105a25-7cb6-4258-a670-5d8a72b7bd82

| Paso | Resultado | Detalle |
|---|---|---|
| escritorio: login del cliente en registro.php | OK | /menu.php |
| escritorio: interfaz (folio igual tras recargar y en sesión nueva; PDF) | OK | folio B-000021 / recarga B-000021 / sesión nueva B-000021; PDF boleta-B-000021.pdf 2392 B |
| escritorio: API autorizada (R09, R13) | OK | pedido 200 PAGADO; boleta 200 B-000021 |
| escritorio: BD (pedidos, detalles, pagos, boletas) | OK | pedido PAGADO total 11980 (UI carrito $11.980, UI boleta $11.980); pago APROBADO; boleta B-000021; motivo "Me equivoqué de bebida" |
| escritorio: correo con la boleta (RF8) | OK | asunto "Boleta B-000021 — Fukusuke Sushi-Delivery" |
| escritorio: errores de consola del navegador | — | ninguno |
| movil: login del cliente en registro.php | OK | /menu.php |
| movil: interfaz (folio igual tras recargar y en sesión nueva; PDF) | OK | folio B-000022 / recarga B-000022 / sesión nueva B-000022; PDF boleta-B-000022.pdf 2387 B |
| movil: API autorizada (R09, R13) | OK | pedido 200 PAGADO; boleta 200 B-000022 |
| movil: BD (pedidos, detalles, pagos, boletas) | OK | pedido PAGADO total 11980 (UI carrito $11.980, UI boleta $11.980); pago APROBADO; boleta B-000022; motivo "Me equivoqué de bebida" |
| movil: correo con la boleta (RF8) | OK | asunto "Boleta B-000022 — Fukusuke Sushi-Delivery" |
| movil: errores de consola del navegador | — | ninguno |

Evidencias:
- RUN03-E034 (captura): `RUN03/PR04/RUN03-E034-escritorio-01-carrito-borrador.png` — Carrito (borrador local) antes de crear el pedido (escritorio)
- RUN03-E035 (captura): `RUN03/PR04/RUN03-E035-escritorio-02-pedido-servidor.png` — Pedido creado en el servidor (S06): total calculado por orders (escritorio)
- RUN03-E036 (captura): `RUN03/PR04/RUN03-E036-escritorio-03-anulacion-motivo.png` — Anulación de la bebida con motivo (S08, RF3) (escritorio)
- RUN03-E037 (captura): `RUN03/PR04/RUN03-E037-escritorio-04-pago.png` — pago.php: total entregado por el backend y método Servipag (escritorio)
- RUN03-E038 (captura): `RUN03/PR04/RUN03-E038-escritorio-05-servipag-sandbox.png` — Simulador de Servipag (doble de prueba del proveedor) (escritorio)
- RUN03-E039 (captura): `RUN03/PR04/RUN03-E039-escritorio-06-boleta.png` — boleta.php (G01 por GraphQL + S13): pago confirmado y folio (escritorio)
- RUN03-E040 (archivo): `RUN03/PR04/RUN03-E040-escritorio-boleta-B-000021.pdf` — Boleta descargada en PDF desde boleta.php (S32/R34) (escritorio) [folio=B-000021]
- RUN03-E041 (captura): `RUN03/PR04/RUN03-E041-escritorio-07-boleta-nueva-sesion.png` — La misma boleta en una sesión nueva (escritorio) [folio=B-000021]
- RUN03-E042 (red): `RUN03/PR04/RUN03-E042-escritorio-red-navegador.json` — Red del navegador hacia el API Gateway (método, ruta, estado, X-Correlation-Id) (escritorio)
- RUN03-E043 (red): `RUN03/PR04/RUN03-E043-escritorio-consulta-posterior.json` — Consulta posterior autorizada del pedido y la boleta (escritorio) [pedido=88287a06-ff16-4782-a346-e959397dc3c5]
- RUN03-E044 (sql): `RUN03/PR04/RUN03-E044-escritorio-bd-pedido-pago-boleta.txt` — Persistencia del pedido, detalle, pago y boleta (escritorio) [pedido=88287a06-ff16-4782-a346-e959397dc3c5]
- RUN03-E045 (log): `RUN03/PR04/RUN03-E045-escritorio-traza-crear-pedido.txt` — Crear pedido: gateway → auth → orders → clients/inventory → BD (escritorio) [cid=873af4d3-2399-4f4d-bc14-f1f3c0813fc0]
- RUN03-E046 (log): `RUN03/PR04/RUN03-E046-escritorio-traza-anulacion.txt` — Anulación con motivo (escritorio) [cid=b20c608a-0630-4cc9-945f-fd91221c401f]
- RUN03-E047 (log): `RUN03/PR04/RUN03-E047-escritorio-traza-iniciar-pago.txt` — Iniciar pago: payments obtiene el monto desde orders (escritorio) [cid=80be0ee0-7437-4b76-a9db-f6d7e31a9c4c]
- RUN03-E048 (log): `RUN03/PR04/RUN03-E048-escritorio-traza-boleta-graphql.txt` — Boleta G01: agregación orders + inventory + payments (escritorio) [cid=9b82e1b9-d11a-4918-a7d7-039921ea8429]
- RUN03-E049 (log): `RUN03/PR04/RUN03-E049-escritorio-aviso-servipag.txt` — Aviso firmado de Servipag → gateway → payments → orders (escritorio) [pago=7ec36304-5ff3-4188-b6ef-8ded041ae564]
- RUN03-E050 (correo): `RUN03/PR04/RUN03-E050-escritorio-correo-boleta.json` — Boleta enviada por correo (bandeja del simulador) (escritorio) [folio=B-000021]
- RUN03-E051 (captura): `RUN03/PR04/RUN03-E051-movil-01-carrito-borrador.png` — Carrito (borrador local) antes de crear el pedido (movil)
- RUN03-E052 (captura): `RUN03/PR04/RUN03-E052-movil-02-pedido-servidor.png` — Pedido creado en el servidor (S06): total calculado por orders (movil)
- RUN03-E053 (captura): `RUN03/PR04/RUN03-E053-movil-03-anulacion-motivo.png` — Anulación de la bebida con motivo (S08, RF3) (movil)
- RUN03-E054 (captura): `RUN03/PR04/RUN03-E054-movil-04-pago.png` — pago.php: total entregado por el backend y método Servipag (movil)
- RUN03-E055 (captura): `RUN03/PR04/RUN03-E055-movil-05-servipag-sandbox.png` — Simulador de Servipag (doble de prueba del proveedor) (movil)
- RUN03-E056 (captura): `RUN03/PR04/RUN03-E056-movil-06-boleta.png` — boleta.php (G01 por GraphQL + S13): pago confirmado y folio (movil)
- RUN03-E057 (archivo): `RUN03/PR04/RUN03-E057-movil-boleta-B-000022.pdf` — Boleta descargada en PDF desde boleta.php (S32/R34) (movil) [folio=B-000022]
- RUN03-E058 (captura): `RUN03/PR04/RUN03-E058-movil-07-boleta-nueva-sesion.png` — La misma boleta en una sesión nueva (movil) [folio=B-000022]
- RUN03-E059 (red): `RUN03/PR04/RUN03-E059-movil-red-navegador.json` — Red del navegador hacia el API Gateway (método, ruta, estado, X-Correlation-Id) (movil)
- RUN03-E060 (red): `RUN03/PR04/RUN03-E060-movil-consulta-posterior.json` — Consulta posterior autorizada del pedido y la boleta (movil) [pedido=596a7229-2457-483e-bf19-2d2252860aa5]
- RUN03-E061 (sql): `RUN03/PR04/RUN03-E061-movil-bd-pedido-pago-boleta.txt` — Persistencia del pedido, detalle, pago y boleta (movil) [pedido=596a7229-2457-483e-bf19-2d2252860aa5]
- RUN03-E062 (log): `RUN03/PR04/RUN03-E062-movil-traza-crear-pedido.txt` — Crear pedido: gateway → auth → orders → clients/inventory → BD (movil) [cid=81888b8d-409a-4a24-9059-ff8edb6383c6]
- RUN03-E063 (log): `RUN03/PR04/RUN03-E063-movil-traza-anulacion.txt` — Anulación con motivo (movil) [cid=a3fbdf0c-49c1-4d0e-ba1d-7cf49317bc30]
- RUN03-E064 (log): `RUN03/PR04/RUN03-E064-movil-traza-iniciar-pago.txt` — Iniciar pago: payments obtiene el monto desde orders (movil) [cid=128fc820-010e-496b-aada-035609ef0a94]
- RUN03-E065 (log): `RUN03/PR04/RUN03-E065-movil-traza-boleta-graphql.txt` — Boleta G01: agregación orders + inventory + payments (movil) [cid=fe105a25-7cb6-4258-a670-5d8a72b7bd82]
- RUN03-E066 (log): `RUN03/PR04/RUN03-E066-movil-aviso-servipag.txt` — Aviso firmado de Servipag → gateway → payments → orders (movil) [pago=6ed86a90-f1ea-46af-9fc0-77af55dadbc3]
- RUN03-E067 (correo): `RUN03/PR04/RUN03-E067-movil-correo-boleta.json` — Boleta enviada por correo (bandeja del simulador) (movil) [folio=B-000022]

## PR05 — Reintentos sin efectos duplicados (pedido, pago y aviso)

- Criterio CA05: El mismo POST R06 con la misma Idempotency-Key devuelve el mismo pedidoId (Idempotent-Replayed) y la BD tiene 1 pedido; la misma clave con otro contenido → 409; sin clave → 400; un segundo POST R10 devuelve el mismo pago; el aviso Servipag repetido no crea otra boleta.
- Estado: **Aprobada**
- Esperado: El mismo POST R06 con la misma Idempotency-Key devuelve el mismo pedidoId (Idempotent-Replayed) y la BD tiene 1 pedido; la misma clave con otro contenido → 409; sin clave → 400; un segundo POST R10 devuelve el mismo pago; el aviso Servipag repetido no crea otra boleta.
- Observado: Pedido: misma clave → mismo pedidoId (Idempotent-Replayed): 201 / 200 replayed | BD: un solo pedido nuevo: pedidos 24 → 25 | Misma clave con otro contenido → 409; sin clave → 400: 409 IDEMPOTENCY_CONFLICT / 400 | Pago: reintento con la misma clave → mismo pagoId; 1 fila: 201/201; pagos del pedido 1 | Aviso aprobado y reenviado → 200 sin segunda boleta: aviso 200; reenvío 200; boletas 1
- Vinculación: pedido=2060dba5-bd92-42f8-aac1-f39b7b4b2882, pago=338e1109-0a09-472e-933d-177025cf84e2, cid=e255bec4-1177-468a-92db-27472e7e42f1, cid=8151d23a-5356-4704-b296-5f1c93ce657a

| Paso | Resultado | Detalle |
|---|---|---|
| Pedido: misma clave → mismo pedidoId (Idempotent-Replayed) | OK | 201 / 200 replayed |
| BD: un solo pedido nuevo | OK | pedidos 24 → 25 |
| Misma clave con otro contenido → 409; sin clave → 400 | OK | 409 IDEMPOTENCY_CONFLICT / 400 |
| Pago: reintento con la misma clave → mismo pagoId; 1 fila | OK | 201/201; pagos del pedido 1 |
| Aviso aprobado y reenviado → 200 sin segunda boleta | OK | aviso 200; reenvío 200; boletas 1 |

Evidencias:
- RUN03-E068 (red): `RUN03/PR05/RUN03-E068-intercambios.json` — Solicitudes y respuestas (pedido, pago, aviso) [pedido=2060dba5-bd92-42f8-aac1-f39b7b4b2882]
- RUN03-E069 (sql): `RUN03/PR05/RUN03-E069-bd-conteos.txt` — Persistencia: 1 pedido con la clave, 1 pago, 1 boleta [pedido=2060dba5-bd92-42f8-aac1-f39b7b4b2882]
- RUN03-E070 (log): `RUN03/PR05/RUN03-E070-traza-reintento-pedido.txt` — Reintento: orders responde el pedido previo [cid=e255bec4-1177-468a-92db-27472e7e42f1]
- RUN03-E071 (log): `RUN03/PR05/RUN03-E071-traza-aviso-duplicado.txt` — Aviso repetido sin efectos [cid=8151d23a-5356-4704-b296-5f1c93ce657a]

## PR06 — Validaciones y datos alterados se rechazan sin efectos

- Criterio CA06: Cantidad 0 o 21 (máximo 20) → 400; producto inexistente → 409 PRODUCTO_NO_DISPONIBLE; el precio enviado por el navegador se ignora (total = precio oficial); aviso sin firma → 401; aviso firmado con monto distinto → 409; el pedido sigue PENDIENTE_PAGO y no hay boleta.
- Estado: **Aprobada**
- Esperado: Cantidad 0 o 21 (máximo 20) → 400; producto inexistente → 409 PRODUCTO_NO_DISPONIBLE; el precio enviado por el navegador se ignora (total = precio oficial); aviso sin firma → 401; aviso firmado con monto distinto → 409; el pedido sigue PENDIENTE_PAGO y no hay boleta.
- Observado: Cantidad 0 → 400; 21 → 400; producto inexistente → 409; sin filas nuevas: 400 / 400 / 409 PRODUCTO_NO_DISPONIBLE; pedidos 25 → 25 | Precio y total enviados por el navegador se ignoran: 201; total 13470 (esperado 13470; enviado 3) | El monto del pago lo obtiene payments desde orders (monto enviado = 1 se ignora): 201; monto en BD 13470 | Aviso sin firma → 401; aviso firmado con monto alterado → 409; pedido PENDIENTE_PAGO y sin boleta: 401 / 409 MONTO_DISTINTO; pedido PENDIENTE_PAGO; boletas 0
- Vinculación: pedido=609973c5-3e1d-4167-9dba-89bad7e3a80a, cid=2c452959-3025-4770-b695-00f02ef8e17a, cid=e2d73dde-4b8a-4d4a-bcee-5a12e8884754

| Paso | Resultado | Detalle |
|---|---|---|
| Cantidad 0 → 400; 21 → 400; producto inexistente → 409; sin filas nuevas | OK | 400 / 400 / 409 PRODUCTO_NO_DISPONIBLE; pedidos 25 → 25 |
| Precio y total enviados por el navegador se ignoran | OK | 201; total 13470 (esperado 13470; enviado 3) |
| El monto del pago lo obtiene payments desde orders (monto enviado = 1 se ignora) | OK | 201; monto en BD 13470 |
| Aviso sin firma → 401; aviso firmado con monto alterado → 409; pedido PENDIENTE_PAGO y sin boleta | OK | 401 / 409 MONTO_DISTINTO; pedido PENDIENTE_PAGO; boletas 0 |

Evidencias:
- RUN03-E072 (red): `RUN03/PR06/RUN03-E072-intercambios.json` — Solicitudes inválidas y avisos alterados con sus respuestas [pedido=609973c5-3e1d-4167-9dba-89bad7e3a80a]
- RUN03-E073 (sql): `RUN03/PR06/RUN03-E073-bd-pedido-alterado.txt` — El pedido sigue PENDIENTE_PAGO, pago PENDIENTE y sin boleta [pedido=609973c5-3e1d-4167-9dba-89bad7e3a80a]
- RUN03-E074 (log): `RUN03/PR06/RUN03-E074-traza-monto-alterado.txt` — payments rechaza el aviso con monto distinto (MONTO_DISTINTO) [cid=2c452959-3025-4770-b695-00f02ef8e17a]

## PR07 — Pago con orders detenido y recuperación

- Criterio CA07: Con orders detenido, iniciar el pago responde 503 y la pantalla de pago muestra un mensaje comprensible para el cliente, sin nombres de servicios, hosts ni puertos internos; no se crea fila en fk_payments.pagos; al reiniciar orders el mismo pedido se paga y queda PAGADO.
- Estado: **Aprobada**
- Esperado: Con orders detenido, iniciar el pago responde 503 y la pantalla de pago muestra un mensaje comprensible para el cliente, sin nombres de servicios, hosts ni puertos internos; no se crea fila en fk_payments.pagos; al reiniciar orders el mismo pedido se paga y queda PAGADO.
- Observado: docker stop fk-orders con pago.php abierto: unhealthy | POST R10 → 503; sin fila en fk_payments.pagos: 503; pagos 0 | Mensaje comprensible para el cliente y sin detalles internos: "No pudimos completar la operación en este momento. Intenta nuevamente en unos segundos." | docker start fk-orders y salud: healthy | Reintento desde la misma pantalla → pago aprobado y pedido PAGADO: sello Pago confirmado; BD PAGADO
- Vinculación: pedido=f7ca5509-2a64-452e-8915-b8faadaa23cb, cid=ce97b25d-5f37-4207-b85b-d99b2d5d70f0

| Paso | Resultado | Detalle |
|---|---|---|
| docker stop fk-orders con pago.php abierto | OK | unhealthy |
| POST R10 → 503; sin fila en fk_payments.pagos | OK | 503; pagos 0 |
| Mensaje comprensible para el cliente y sin detalles internos | OK | "No pudimos completar la operación en este momento. Intenta nuevamente en unos segundos." |
| docker start fk-orders y salud | OK | healthy |
| Reintento desde la misma pantalla → pago aprobado y pedido PAGADO | OK | sello Pago confirmado; BD PAGADO |

Evidencias:
- RUN03-E075 (captura): `RUN03/PR07/RUN03-E075-escritorio-mensaje-orders-detenido.png` — pago.php muestra el error con orders detenido
- RUN03-E076 (log): `RUN03/PR07/RUN03-E076-traza-pago-sin-orders.txt` — payments no puede obtener el monto desde orders → 503 [cid=ce97b25d-5f37-4207-b85b-d99b2d5d70f0]
- RUN03-E077 (sql): `RUN03/PR07/RUN03-E077-bd-sin-pago.txt` — Sin efecto en pagos mientras orders no está [pedido=f7ca5509-2a64-452e-8915-b8faadaa23cb]
- RUN03-E078 (captura): `RUN03/PR07/RUN03-E078-escritorio-boleta-tras-recuperar.png` — El mismo pedido se paga después de reiniciar orders
- RUN03-E079 (sql): `RUN03/PR07/RUN03-E079-bd-despues.txt` — Pedido y pago después de la recuperación [pedido=f7ca5509-2a64-452e-8915-b8faadaa23cb]
- RUN03-E080 (red): `RUN03/PR07/RUN03-E080-escritorio-red-navegador.json` — Red del navegador durante la prueba

## PR08 — GraphQL: agregación real, permisos, fallo parcial y límite

- Criterio CA08: G01 devuelve pedido (orders) + productos (inventory) + pago/boleta (payments) coherentes con la BD; con inventory detenido responde con producto null y error INVENTORY_UNAVAILABLE (no como dato completo); una consulta libre o distinta de la registrada → 400 OPERATION_NOT_ALLOWED; G02 con first sobre el límite configurado (50) → error BAD_REQUEST sin datos; G02 con CLIENTE → 403; pedido ajeno → NOT_FOUND.
- Estado: **Aprobada**
- Esperado: G01 devuelve pedido (orders) + productos (inventory) + pago/boleta (payments) coherentes con la BD; con inventory detenido responde con producto null y error INVENTORY_UNAVAILABLE (no como dato completo); una consulta libre o distinta de la registrada → 400 OPERATION_NOT_ALLOWED; G02 con first sobre el límite configurado (50) → error BAD_REQUEST sin datos; G02 con CLIENTE → 403; pedido ajeno → NOT_FOUND.
- Observado: G01 agrega orders (estado/total) + inventory (productos) + payments (folio), igual a la BD: 200; total 11980 (BD 11980); folio B-000021 (BD B-000021); llamadas a inventory 1 | Con inventory detenido: respuesta parcial MARCADA (producto null + error INVENTORY_UNAVAILABLE): 200; errores INVENTORY_UNAVAILABLE,INVENTORY_UNAVAILABLE | La boleta carga en la interfaz con inventory detenido: sello 'Pago confirmado' visible | La interfaz no presenta la boleta parcial como completa (aviso visible): Boleta incompleta: en este momento no pudimos obtener los nombres de los productos. Los montos son los registrados; vuelve a cargar en unos segundos. | Consulta libre/introspección y consulta distinta a la registrada → 400 OPERATION_NOT_ALLOWED: 400 OPERATION_NOT_ALLOWED / 400 | G02 (cola de despacho) como CLIENTE → 403: 403 | G02 con first=1000 (límite configurado 50) → error BAD_REQUEST sin datos: 200 BAD_REQUEST · first debe estar entre 1 y 50; data null | G01 de un pedido ajeno → NOT_FOUND sin datos: 200 NOT_FOUND
- Vinculación: pedido=88287a06-ff16-4782-a346-e959397dc3c5, cid=6fe3d971-5647-456e-b135-6798997d46d0, cid=959b3ed8-cd76-40c4-be6a-c1ef1cf9566b

| Paso | Resultado | Detalle |
|---|---|---|
| G01 agrega orders (estado/total) + inventory (productos) + payments (folio), igual a la BD | OK | 200; total 11980 (BD 11980); folio B-000021 (BD B-000021); llamadas a inventory 1 |
| Con inventory detenido: respuesta parcial MARCADA (producto null + error INVENTORY_UNAVAILABLE) | OK | 200; errores INVENTORY_UNAVAILABLE,INVENTORY_UNAVAILABLE |
| La boleta carga en la interfaz con inventory detenido | OK | sello 'Pago confirmado' visible |
| La interfaz no presenta la boleta parcial como completa (aviso visible) | OK | Boleta incompleta: en este momento no pudimos obtener los nombres de los productos. Los montos son los registrados; vuelve a cargar en unos segundos. |
| Consulta libre/introspección y consulta distinta a la registrada → 400 OPERATION_NOT_ALLOWED | OK | 400 OPERATION_NOT_ALLOWED / 400 |
| G02 (cola de despacho) como CLIENTE → 403 | OK | 403 |
| G02 con first=1000 (límite configurado 50) → error BAD_REQUEST sin datos | OK | 200 BAD_REQUEST · first debe estar entre 1 y 50; data null |
| G01 de un pedido ajeno → NOT_FOUND sin datos | OK | 200 NOT_FOUND |

Evidencias:
- RUN03-E081 (captura): `RUN03/PR08/RUN03-E081-ui-boleta-inventory-detenido.png` — boleta.php con inventory detenido: debe avisar que faltan datos
- RUN03-E082 (red): `RUN03/PR08/RUN03-E082-graphql.json` — Consultas GraphQL y respuestas (completa, parcial, rechazadas) [pedido=88287a06-ff16-4782-a346-e959397dc3c5]
- RUN03-E083 (log): `RUN03/PR08/RUN03-E083-traza-g01.txt` — G01 completa [cid=6fe3d971-5647-456e-b135-6798997d46d0]
- RUN03-E084 (log): `RUN03/PR08/RUN03-E084-traza-g01-parcial.txt` — G01 con inventory detenido [cid=959b3ed8-cd76-40c4-be6a-c1ef1cf9566b]

## PR09 — Sin sesión y con sesión expirada

- Criterio CA09: Sin cookie de sesión R09/R06 → 401 y orders no recibe la solicitud; con un JWT vencido → 401 TOKEN_EXPIRED sin datos; la interfaz de pago sin sesión no muestra datos de pedidos.
- Estado: **Aprobada**
- Esperado: Sin cookie de sesión R09/R06 → 401 y orders no recibe la solicitud; con un JWT vencido → 401 TOKEN_EXPIRED sin datos; la interfaz de pago sin sesión no muestra datos de pedidos.
- Observado: GET R09 sin sesión → 401; orders no recibe la solicitud: 401; líneas en orders con su cid: 0 | POST R06 sin sesión → 401; orders no recibe la solicitud: 401; líneas en orders: 0 | JWT vencido → 401 TOKEN_EXPIRED sin datos del pedido; orders no la recibe: 401 TOKEN_EXPIRED; sin datos true; líneas en orders: 0 | escritorio: la interfaz sin sesión pide ingresar y no muestra datos: cuenta.php: aviso true; boleta.php: "Inicia sesión para ver tu boleta." | movil: la interfaz sin sesión pide ingresar y no muestra datos: cuenta.php: aviso true; boleta.php: "Inicia sesión para ver tu boleta."
- Vinculación: cid=40385c08-d6e8-4dfe-80eb-2f1118853cad, cid=30ecc29f-d7e5-4c46-a5af-a329293f65b6, cid=a1c1f0f4-7e2f-43a8-b4a3-42678b07789a

| Paso | Resultado | Detalle |
|---|---|---|
| GET R09 sin sesión → 401; orders no recibe la solicitud | OK | 401; líneas en orders con su cid: 0 |
| POST R06 sin sesión → 401; orders no recibe la solicitud | OK | 401; líneas en orders: 0 |
| JWT vencido → 401 TOKEN_EXPIRED sin datos del pedido; orders no la recibe | OK | 401 TOKEN_EXPIRED; sin datos true; líneas en orders: 0 |
| escritorio: la interfaz sin sesión pide ingresar y no muestra datos | OK | cuenta.php: aviso true; boleta.php: "Inicia sesión para ver tu boleta." |
| movil: la interfaz sin sesión pide ingresar y no muestra datos | OK | cuenta.php: aviso true; boleta.php: "Inicia sesión para ver tu boleta." |

Evidencias:
- RUN03-E085 (red): `RUN03/PR09/RUN03-E085-intercambios.json` — Solicitudes sin sesión y con sesión expirada (JWT enmascarado)
- RUN03-E086 (log): `RUN03/PR09/RUN03-E086-traza-sin-sesion.txt` — Gateway rechaza y no enruta; orders sin líneas para esos cid [cid=40385c08-d6e8-4dfe-80eb-2f1118853cad]
- RUN03-E087 (captura): `RUN03/PR09/RUN03-E087-ui-cuenta-sin-sesion-escritorio.png` — cuenta.php sin sesión (escritorio)
- RUN03-E088 (captura): `RUN03/PR09/RUN03-E088-ui-boleta-sin-sesion-escritorio.png` — boleta.php de un pedido real sin sesión (escritorio)
- RUN03-E089 (captura): `RUN03/PR09/RUN03-E089-ui-cuenta-sin-sesion-movil.png` — cuenta.php sin sesión (movil)
- RUN03-E090 (captura): `RUN03/PR09/RUN03-E090-ui-boleta-sin-sesion-movil.png` — boleta.php de un pedido real sin sesión (movil)

## PR10 — Rol sin permiso

- Criterio CA10: CLIENTE: R24, R29, R17, R42 y R19 → 403; DESPACHO: R30 crear usuario → 403; admin.php con CLIENTE muestra el aviso de acceso del personal y ninguna pestaña; nada cambia en la BD.
- Estado: **Aprobada**
- Esperado: CLIENTE: R24, R29, R17, R42 y R19 → 403; DESPACHO: R30 crear usuario → 403; admin.php con CLIENTE muestra el aviso de acceso del personal y ninguna pestaña; nada cambia en la BD.
- Observado: CLIENTE → R24 GET /clients: 403 FORBIDDEN cid=2181fda8 | CLIENTE → R29 GET /users: 403 FORBIDDEN cid=341b9b13 | CLIENTE → R17 GET /orders/dispatch-queue: 403 FORBIDDEN cid=5bc7f9c1 | CLIENTE → R42 GET /orders/kitchen-stream: 403 FORBIDDEN cid=8cf70749 | CLIENTE → R19 GET /reports/sales: 403 FORBIDDEN cid=9b91245d | DESPACHO → R30 POST /users: 403 FORBIDDEN cid=0cd16469 | Sin cambios en fk_auth.cuentas: 8 → 8 | escritorio: admin.php como CLIENTE sin pestañas y con aviso: pestañas 0; "Ingresa con una cuenta del personal que tenga permisos de administraci" | movil: admin.php como CLIENTE sin pestañas y con aviso: pestañas 0; "Ingresa con una cuenta del personal que tenga permisos de administraci"
- Vinculación: cid=2181fda8-fa6d-48ff-882d-721988c0ce85, cid=341b9b13-27c1-4b89-a0cb-f7b889244f21, cid=5bc7f9c1-c76a-46eb-b4b3-201950672d97, cid=8cf70749-3137-4f50-897d-ce1dc90e534a, cid=9b91245d-1447-45d2-a902-0b5750b5d69a, cid=0cd16469-9f1f-49f0-8ee1-d1271b4a9c12

| Paso | Resultado | Detalle |
|---|---|---|
| CLIENTE → R24 GET /clients | OK | 403 FORBIDDEN cid=2181fda8 |
| CLIENTE → R29 GET /users | OK | 403 FORBIDDEN cid=341b9b13 |
| CLIENTE → R17 GET /orders/dispatch-queue | OK | 403 FORBIDDEN cid=5bc7f9c1 |
| CLIENTE → R42 GET /orders/kitchen-stream | OK | 403 FORBIDDEN cid=8cf70749 |
| CLIENTE → R19 GET /reports/sales | OK | 403 FORBIDDEN cid=9b91245d |
| DESPACHO → R30 POST /users | OK | 403 FORBIDDEN cid=0cd16469 |
| Sin cambios en fk_auth.cuentas | OK | 8 → 8 |
| escritorio: admin.php como CLIENTE sin pestañas y con aviso | OK | pestañas 0; "Ingresa con una cuenta del personal que tenga permisos de administraci" |
| movil: admin.php como CLIENTE sin pestañas y con aviso | OK | pestañas 0; "Ingresa con una cuenta del personal que tenga permisos de administraci" |

Evidencias:
- RUN03-E091 (red): `RUN03/PR10/RUN03-E091-intercambios.json` — Llamadas protegidas con roles sin el permiso
- RUN03-E092 (log): `RUN03/PR10/RUN03-E092-traza-denegado.txt` — Auth: permiso DENEGADO (fk_auth.rol_permisos); el gateway no enruta [cid=2181fda8-fa6d-48ff-882d-721988c0ce85]
- RUN03-E093 (captura): `RUN03/PR10/RUN03-E093-ui-admin-como-cliente-escritorio.png` — admin.php abierto por un CLIENTE (escritorio)
- RUN03-E094 (captura): `RUN03/PR10/RUN03-E094-ui-admin-como-cliente-movil.png` — admin.php abierto por un CLIENTE (movil)

## PR11 — Recurso ajeno (pedido, boleta, PDF y GraphQL)

- Criterio CA11: Un segundo cliente que pide el pedido, la boleta, el PDF o G01 del primero recibe 404/NOT_FOUND sin datos del pedido; el dueño sí los ve; la BD no cambia.
- Estado: **Aprobada**
- Esperado: Un segundo cliente que pide el pedido, la boleta, el PDF o G01 del primero recibe 404/NOT_FOUND sin datos del pedido; el dueño sí los ve; la BD no cambia.
- Observado: Cliente A (dueño): pedido 200, boleta 200, G01 con datos: 200 / 200 / G01 con datos | Cliente B: pedido 404, boleta 404, PDF 404, G01 NOT_FOUND; sin datos del pedido: 404 / 404 / 404 / G01 NOT_FOUND | BD sin cambios: pedido idéntico antes y después
- Vinculación: pedido=88287a06-ff16-4782-a346-e959397dc3c5, cid=1b2aa469-29f6-48c5-89b5-082fe8afde12, cid=d64e5bb9-a206-4370-85c5-8e5f82ad7f19, cid=9be20cec-1091-44dd-899a-9da8315f6aa7, cid=0b439b5a-35f1-4708-b25b-e2b1f44be230

| Paso | Resultado | Detalle |
|---|---|---|
| Cliente A (dueño): pedido 200, boleta 200, G01 con datos | OK | 200 / 200 / G01 con datos |
| Cliente B: pedido 404, boleta 404, PDF 404, G01 NOT_FOUND; sin datos del pedido | OK | 404 / 404 / 404 / G01 NOT_FOUND |
| BD sin cambios | OK | pedido idéntico antes y después |

Evidencias:
- RUN03-E095 (red): `RUN03/PR11/RUN03-E095-intercambios.json` — Dueño vs. otro cliente (REST y GraphQL) [pedido=88287a06-ff16-4782-a346-e959397dc3c5]
- RUN03-E096 (sql): `RUN03/PR11/RUN03-E096-bd-antes-despues.txt` — El pedido no cambia [pedido=88287a06-ff16-4782-a346-e959397dc3c5]
- RUN03-E097 (log): `RUN03/PR11/RUN03-E097-traza-ajeno.txt` — orders/graphql responden NOT_FOUND al no ser el dueño [cid=1b2aa469-29f6-48c5-89b5-082fe8afde12]

## PR12 — Acceso directo a los servicios privados

- Criterio CA12: Desde un contenedor dentro de la red interna: sin credencial de servicio → 401; con credencial inventada → 401; con JWT forjado (otra clave) → 401; gRPC a orders sin credencial → UNAUTHENTICATED. Los puertos internos no se publican al equipo.
- Estado: **Aprobada**
- Esperado: Desde un contenedor dentro de la red interna: sin credencial de servicio → 401; con credencial inventada → 401; con JWT forjado (otra clave) → 401; gRPC a orders sin credencial → UNAUTHENTICATED. Los puertos internos no se publican al equipo.
- Observado: Sin credencial de servicio → 401: {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Falta credencial de servicio","huella":null,"cid":"intruso-sin-credencial"} | Credencial inventada → 401: {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Credencial de servicio inválida","huella":"ddb2a862","cid":"intruso-credencial-falsa"} | Credencial válida + JWT forjado con otra clave → 401: {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Token con clave desconocida","huella":"(credencial real, se omite)","cid":"intruso-jwt-forjado"} | gRPC StreamKitchenOrders sin credencial y con una inventada → UNAUTHENTICATED: {"destino":"orders:50051","sinCredencial":"UNAUTHENTICATED","credencialFalsa":"UNAUTHENTICATED","cids":["grpc-sin-credencial-1796770957690","grpc-credencial-falsa-1796770957690"]} | Solo frontend, gateway y simuladores publican puertos (Vault solo en 127.0.0.1): publican: fk-frontend, fk-gateway, fk-correo, fk-servipag, fk-vault
- Vinculación: cid=intruso-sin-credencial, cid=intruso-credencial-falsa, cid=intruso-jwt-forjado

| Paso | Resultado | Detalle |
|---|---|---|
| Sin credencial de servicio → 401 | OK | {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Falta credencial de servicio","huella":null,"cid":"intruso-sin-credencial"} |
| Credencial inventada → 401 | OK | {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Credencial de servicio inválida","huella":"ddb2a862","cid":"intruso-credencial-falsa"} |
| Credencial válida + JWT forjado con otra clave → 401 | OK | {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Token con clave desconocida","huella":"(credencial real, se omite)","cid":"intruso-jwt-forjado"} |
| gRPC StreamKitchenOrders sin credencial y con una inventada → UNAUTHENTICATED | OK | {"destino":"orders:50051","sinCredencial":"UNAUTHENTICATED","credencialFalsa":"UNAUTHENTICATED","cids":["grpc-sin-credencial-1796770957690","grpc-credencial-falsa-1796770957690"]} |
| Solo frontend, gateway y simuladores publican puertos (Vault solo en 127.0.0.1) | OK | publican: fk-frontend, fk-gateway, fk-correo, fk-servipag, fk-vault |

Evidencias:
- RUN03-E098 (salida): `RUN03/PR12/RUN03-E098-sondas.json` — Resultado de las sondas desde dentro de la red interna
- RUN03-E099 (salida): `RUN03/PR12/RUN03-E099-puertos-publicados.txt` — docker ps: puertos publicados por cada contenedor
- RUN03-E100 (log): `RUN03/PR12/RUN03-E100-orders-rechazos.txt` — fk-orders: [RECHAZADO] para cada intento

## PR14 — Despacho en vivo por gRPC desde la interfaz

- Criterio CA14: Con despacho.php abierto (stream R42 → gRPC), un pedido pagado aparece sin recargar (NUEVO); los cambios EN_PREPARACION → EN_CAMINO → ENTREGADO se reflejan y quedan en la BD; PAGADO → ENTREGADO directo → 409.
- Estado: **Aprobada**
- Esperado: Con despacho.php abierto (stream R42 → gRPC), un pedido pagado aparece sin recargar (NUEVO); los cambios EN_PREPARACION → EN_CAMINO → ENTREGADO se reflejan y quedan en la BD; PAGADO → ENTREGADO directo → 409.
- Observado: despacho.php conectada en vivo (R42 → gRPC StreamKitchenOrders → SSE): ● En vivo por gRPC (StreamKitchenOrders) | El pedido pagado aparece sin recargar (evento NUEVO): 3 ms después del pago; pedido 01AFD4D3 | Transición inválida PAGADO → ENTREGADO → 409: 409 | Botón "Tomar e imprimir orden" → EN_PREPARACION en pantalla y en la BD: pantalla true; BD EN_PREPARACION | Botón "Entregar a chofer" → EN_CAMINO en pantalla y en la BD: pantalla true; BD EN_CAMINO | Marcar entregado → sale de la cola (SALE_DE_COLA) y queda ENTREGADO: sale true; BD ENTREGADO
- Vinculación: pedido=01afd4d3-57c7-4b2d-b473-0eabf1b09fee

| Paso | Resultado | Detalle |
|---|---|---|
| despacho.php conectada en vivo (R42 → gRPC StreamKitchenOrders → SSE) | OK | ● En vivo por gRPC (StreamKitchenOrders) |
| El pedido pagado aparece sin recargar (evento NUEVO) | OK | 3 ms después del pago; pedido 01AFD4D3 |
| Transición inválida PAGADO → ENTREGADO → 409 | OK | 409 |
| Botón "Tomar e imprimir orden" → EN_PREPARACION en pantalla y en la BD | OK | pantalla true; BD EN_PREPARACION |
| Botón "Entregar a chofer" → EN_CAMINO en pantalla y en la BD | OK | pantalla true; BD EN_CAMINO |
| Marcar entregado → sale de la cola (SALE_DE_COLA) y queda ENTREGADO | OK | sale true; BD ENTREGADO |

Evidencias:
- RUN03-E101 (captura): `RUN03/PR14/RUN03-E101-01-cola-en-vivo.png` — Cola de cocina conectada en vivo
- RUN03-E102 (captura): `RUN03/PR14/RUN03-E102-02-pedido-nuevo.png` — La tarjeta del pedido nuevo llega por gRPC/SSE (aviso arriba y tarjeta en la cola) [pedido=01afd4d3-57c7-4b2d-b473-0eabf1b09fee]
- RUN03-E103 (captura): `RUN03/PR14/RUN03-E103-03-en_preparacion.png` — Estado EN_PREPARACION reflejado en la cola
- RUN03-E104 (captura): `RUN03/PR14/RUN03-E104-03-en_camino.png` — Estado EN_CAMINO reflejado en la cola
- RUN03-E105 (captura): `RUN03/PR14/RUN03-E105-04-entregado.png` — El pedido entregado sale de la cola
- RUN03-E106 (sql): `RUN03/PR14/RUN03-E106-bd-pedido-y-ordenes.txt` — Persistencia de estados y orden de despacho [pedido=01afd4d3-57c7-4b2d-b473-0eabf1b09fee]
- RUN03-E107 (log): `RUN03/PR14/RUN03-E107-orders-grpc.txt` — fk-orders: servidor gRPC (snapshot, NUEVO, CAMBIO_ESTADO, SALE_DE_COLA)
- RUN03-E108 (log): `RUN03/PR14/RUN03-E108-gateway-grpc.txt` — fk-gateway: cliente gRPC y reenvío SSE al navegador
- RUN03-E109 (red): `RUN03/PR14/RUN03-E109-red-navegador.json` — Red del navegador (R42 y R18)

## PR15 — Reporte de ventas con la venta nueva y exportación

- Criterio CA15: El reporte (R19) del período incluye el pedido pagado en la ejecución (frescura ≤ 30 s, ingesta por outbox); la pestaña muestra el reporte; PDF y Excel se descargan (R33); DESPACHO → 403; rango > 366 días → 400.
- Estado: **Aprobada**
- Esperado: El reporte (R19) del período incluye el pedido pagado en la ejecución (frescura ≤ 30 s, ingesta por outbox); la pestaña muestra el reporte; PDF y Excel se descargan (R33); DESPACHO → 403; rango > 366 días → 400.
- Observado: R19 coincide con los pedidos pagados en fk_orders (frescura de la ingesta por outbox): 200: 25 pedidos / $409390; BD 25 / $409390; 0 s de espera | Reporte sin datos personales: sin correo, RUN ni dirección | DESPACHO → 403; rango > 366 días → 400: 403 / 400 | La pantalla muestra el total del reporte: incluye $409390 | Descarga PDF (R33): reporte-ventas_2026-12-07_2026-12-09.pdf 2548 B | Descarga XLSX (R33): reporte-ventas_2026-12-07_2026-12-09.xlsx 9413 B
- Vinculación: cid=b46b393c-8be6-4ac2-8983-6122aef45e12

| Paso | Resultado | Detalle |
|---|---|---|
| R19 coincide con los pedidos pagados en fk_orders (frescura de la ingesta por outbox) | OK | 200: 25 pedidos / $409390; BD 25 / $409390; 0 s de espera |
| Reporte sin datos personales | OK | sin correo, RUN ni dirección |
| DESPACHO → 403; rango > 366 días → 400 | OK | 403 / 400 |
| La pantalla muestra el total del reporte | OK | incluye $409390 |
| Descarga PDF (R33) | OK | reporte-ventas_2026-12-07_2026-12-09.pdf 2548 B |
| Descarga XLSX (R33) | OK | reporte-ventas_2026-12-07_2026-12-09.xlsx 9413 B |

Evidencias:
- RUN03-E110 (mongo): `RUN03/PR15/RUN03-E110-mongo-ventas.txt` — MongoDB fk_analytics: colecciones y documentos (ingesta desde orders)
- RUN03-E111 (sql): `RUN03/PR15/RUN03-E111-bd-pagados.txt` — Referencia en la base transaccional
- RUN03-E112 (captura): `RUN03/PR15/RUN03-E112-ui-reporte.png` — admin.php → Reporte de ventas (dueño)
- RUN03-E113 (archivo): `RUN03/PR15/RUN03-E113-reporte-ventas_2026-12-07_2026-12-09.pdf` — Reporte descargado desde la interfaz (PDF)
- RUN03-E114 (archivo): `RUN03/PR15/RUN03-E114-reporte-ventas_2026-12-07_2026-12-09.xlsx` — Reporte descargado desde la interfaz (XLSX)
- RUN03-E115 (red): `RUN03/PR15/RUN03-E115-intercambios.json` — Consultas al reporte (incluye esperas de consistencia)

## PR16 — Privilegios editables sin escalamiento

- Criterio CA16: ADMIN da y quita clientes.ver al rol DUEÑO (200, reflejado en fk_auth.rol_permisos); el DUEÑO no puede darse permisos que no tiene (403); ADMIN lista clientes con RUN enmascarado.
- Estado: **Aprobada**
- Esperado: ADMIN da y quita clientes.ver al rol DUEÑO (200, reflejado en fk_auth.rol_permisos); el DUEÑO no puede darse permisos que no tiene (403); ADMIN lista clientes con RUN enmascarado.
- Observado: Dueño sin clientes.ver → 403 y no puede dárselo (403): 403 / 403 | ADMIN se lo da → fila en fk_auth.rol_permisos; dueño ve clientes (RUN enmascarado): 200; BD 1; lista 200 (5 filas, RUN enmascarado true) | ADMIN lo quita → fila eliminada; dueño vuelve a 403: 200; BD 0; 403
- Vinculación: cid=6e99f22d-7b21-4207-b6cd-d2b7f5c7e0ad, cid=f0c20cce-df35-4f67-8c40-6528d8cc01de, cid=f00245d1-d615-440f-9dd6-39ee132ed3aa

| Paso | Resultado | Detalle |
|---|---|---|
| Dueño sin clientes.ver → 403 y no puede dárselo (403) | OK | 403 / 403 |
| ADMIN se lo da → fila en fk_auth.rol_permisos; dueño ve clientes (RUN enmascarado) | OK | 200; BD 1; lista 200 (5 filas, RUN enmascarado true) |
| ADMIN lo quita → fila eliminada; dueño vuelve a 403 | OK | 200; BD 0; 403 |

Evidencias:
- RUN03-E116 (red): `RUN03/PR16/RUN03-E116-intercambios.json` — Cambios de privilegios y su efecto
- RUN03-E117 (sql): `RUN03/PR16/RUN03-E117-bd-rol-permisos.txt` — Permisos del rol DUENO al terminar (restaurados)
- RUN03-E118 (log): `RUN03/PR16/RUN03-E118-traza-escalamiento.txt` — Auth rechaza el autoescalamiento del dueño [cid=6e99f22d-7b21-4207-b6cd-d2b7f5c7e0ad]

## PR17 — Pago por depósito confirmado por el personal

- Criterio CA17: El cliente inicia un pago DEPOSITO (pendiente); un CLIENTE no puede confirmarlo (403); el ADMIN lo confirma con N° de operación (200, folio) y el pedido queda PAGADO; el mismo N° de operación otra vez → 422.
- Estado: **Aprobada**
- Esperado: El cliente inicia un pago DEPOSITO (pendiente); un CLIENTE no puede confirmarlo (403); el ADMIN lo confirma con N° de operación (200, folio) y el pedido queda PAGADO; el mismo N° de operación otra vez → 422.
- Observado: Pago DEPOSITO pendiente con instrucciones y visible para el ADMIN: 201; pendientes 2 | CLIENTE no confirma (403); ADMIN confirma (200, folio): 403 / 200 B-000026 | Pedido PAGADO en la BD; N° de operación repetido → 422: BD PAGADO; repetido 422
- Vinculación: pedido=6e9be006-87d3-4357-8b7f-253e2753e7fc, cid=f566123a-753e-4364-b56b-cff9a9107a3b

| Paso | Resultado | Detalle |
|---|---|---|
| Pago DEPOSITO pendiente con instrucciones y visible para el ADMIN | OK | 201; pendientes 2 |
| CLIENTE no confirma (403); ADMIN confirma (200, folio) | OK | 403 / 200 B-000026 |
| Pedido PAGADO en la BD; N° de operación repetido → 422 | OK | BD PAGADO; repetido 422 |

Evidencias:
- RUN03-E119 (red): `RUN03/PR17/RUN03-E119-intercambios.json` — Pago por depósito y confirmación [pedido=6e9be006-87d3-4357-8b7f-253e2753e7fc]
- RUN03-E120 (sql): `RUN03/PR17/RUN03-E120-bd-deposito.txt` — Persistencia del depósito confirmado [pedido=6e9be006-87d3-4357-8b7f-253e2753e7fc]
- RUN03-E121 (log): `RUN03/PR17/RUN03-E121-traza-confirmacion.txt` — Confirmación: payments aprueba y orders marca PAGADO [cid=f566123a-753e-4364-b56b-cff9a9107a3b]

## PR18 — Bitácora con el mismo identificador de correlación

- Criterio CA18: Una acción que cambia datos y un rechazo 403 de la ejecución aparecen en R32 y en MongoDB fk_auditoria con el mismo correlationId, ruta, estado y rol, sin datos personales (IP en hash).
- Estado: **Aprobada**
- Esperado: Una acción que cambia datos y un rechazo 403 de la ejecución aparecen en R32 y en MongoDB fk_auditoria con el mismo correlationId, ruta, estado y rol, sin datos personales (IP en hash).
- Observado: La escritura (crear pedido) está en R32 con su cid, ruta, estado y rol: R06 201 OK rol CLIENTE | El rechazo 403 está en R32 como RECHAZADO: R24 403 RECHAZADO FORBIDDEN | En MongoDB fk_auditoria con los mismos cid y sin datos personales (IP en hash): sin correo, dirección, contraseña ni cookies
- Vinculación: cid=e953b3fc-0338-4386-b748-c8a9279c04f5, cid=2181fda8-fa6d-48ff-882d-721988c0ce85

| Paso | Resultado | Detalle |
|---|---|---|
| La escritura (crear pedido) está en R32 con su cid, ruta, estado y rol | OK | R06 201 OK rol CLIENTE |
| El rechazo 403 está en R32 como RECHAZADO | OK | R24 403 RECHAZADO FORBIDDEN |
| En MongoDB fk_auditoria con los mismos cid y sin datos personales (IP en hash) | OK | sin correo, dirección, contraseña ni cookies |

Evidencias:
- RUN03-E122 (mongo): `RUN03/PR18/RUN03-E122-mongo-auditoria.txt` — Documentos de fk_auditoria.eventos de esos cid [cid=e953b3fc-0338-4386-b748-c8a9279c04f5]
- RUN03-E123 (red): `RUN03/PR18/RUN03-E123-intercambios.json` — Consulta de la bitácora por correlationId (R32)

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
- RUN03-E124 (captura): `RUN03/PR22/RUN03-E124-escritorio-login-erroneo.png` — Login con clave errónea (escritorio) [cid=92d83be2-ca20-4a97-b101-495ebc0e9767]
- RUN03-E125 (captura): `RUN03/PR22/RUN03-E125-escritorio-carrito-vacio.png` — Carrito vacío (escritorio)
- RUN03-E126 (captura): `RUN03/PR22/RUN03-E126-escritorio-registro-vacio.png` — Registro vacío: el navegador marca los obligatorios (escritorio)
- RUN03-E127 (captura): `RUN03/PR22/RUN03-E127-movil-login-erroneo.png` — Login con clave errónea (movil) [cid=ed8cca0c-e2c0-42d2-ba90-2816873b535c]
- RUN03-E128 (captura): `RUN03/PR22/RUN03-E128-movil-menu-abierto.png` — Menú colapsado abierto con el botón (móvil)
- RUN03-E129 (captura): `RUN03/PR22/RUN03-E129-movil-carrito-vacio.png` — Carrito vacío (movil)
- RUN03-E130 (captura): `RUN03/PR22/RUN03-E130-movil-registro-vacio.png` — Registro vacío: el navegador marca los obligatorios (movil)

## PR19 — Rotación de una credencial interna con continuidad del pago (C5)

- Criterio CA19: Rotar payments-orders-token en Vault crea una versión nueva (huella distinta); durante la gracia orders acepta la nueva y la anterior; vencida la gracia la anterior → 401 'revocada' y la nueva → 200; un ciclo continuo de compra+pago no registra fallas antes, durante ni después; ningún valor del secreto aparece en los logs recogidos.
- Estado: **Aprobada**
- Esperado: Rotar payments-orders-token en Vault crea una versión nueva (huella distinta); durante la gracia orders acepta la nueva y la anterior; vencida la gracia la anterior → 401 'revocada' y la nueva → 200; un ciclo continuo de compra+pago no registra fallas antes, durante ni después; ningún valor del secreto aparece en los logs recogidos.
- Observado: Versión nueva en el administrador de secretos (huella distinta): v3 66090d82 → v4 890ba92a (vault) | Durante la gracia orders acepta la anterior y la nueva: anterior 200, nueva 200 | Vencida la gracia: anterior → 401 'revocada' (y queda en el log); nueva → 200: anterior 401 Credencial de servicio revocada; nueva 200; línea en log true | Ciclo continuo de compra + pago sin fallas antes, durante y después: antes: 2 OK / 0 fallas; rotacion: 0 OK / 0 fallas; gracia: 10 OK / 0 fallas; despues: 2 OK / 0 fallas | Ningún valor del secreto en logs ni en la auditoría de Vault: v1 0, v2 0 en 3636387 bytes | Auditoría de Vault: quién leyó el secreto: token-operador-fukusuke (read): 3; token-operador-fukusuke (update): 1; AppRole orders (read): 2; AppRole payments (read): 1
- Vinculación: secreto=payments-orders-token, cid=rotacion-gracia-v1, cid=rotacion-despues-v1, folio=B-000027, folio=B-000028, folio=B-000029

| Paso | Resultado | Detalle |
|---|---|---|
| Versión nueva en el administrador de secretos (huella distinta) | OK | v3 66090d82 → v4 890ba92a (vault) |
| Durante la gracia orders acepta la anterior y la nueva | OK | anterior 200, nueva 200 |
| Vencida la gracia: anterior → 401 'revocada' (y queda en el log); nueva → 200 | OK | anterior 401 Credencial de servicio revocada; nueva 200; línea en log true |
| Ciclo continuo de compra + pago sin fallas antes, durante y después | OK | antes: 2 OK / 0 fallas; rotacion: 0 OK / 0 fallas; gracia: 10 OK / 0 fallas; despues: 2 OK / 0 fallas |
| Ningún valor del secreto en logs ni en la auditoría de Vault | OK | v1 0, v2 0 en 3636387 bytes |
| Auditoría de Vault: quién leyó el secreto | — | token-operador-fukusuke (read): 3; token-operador-fukusuke (update): 1; AppRole orders (read): 2; AppRole payments (read): 1 |

Evidencias:
- RUN03-E131 (salida): `RUN03/PR19/RUN03-E131-consola.txt` — Salida de la prueba de rotación (ciclos, rotación y sondas)
- RUN03-E132 (informe): `RUN03/PR19/RUN03-E132-rotacion.json` — Informe completo: versiones y huellas, sondas, ciclos, logs y auditoría de Vault
- RUN03-E133 (informe): `RUN03/PR19/RUN03-E133-rotacion.md` — Resumen legible de la rotación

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
- RUN03-E134 (informe): `RUN03/PR20/RUN03-E134-minimo-privilegio.json` — Resultado por servicio: Vault, /run/secrets, MySQL, MongoDB y red
- RUN03-E135 (informe): `RUN03/PR20/RUN03-E135-minimo-privilegio.md` — Tablas de mínimo privilegio

## PR21 — Sin secretos en el repositorio, su historial ni los logs

- Criterio CA21: Ningún valor de secrets/ (ni versiones anteriores rotadas) ni patrones de claves privadas/API keys aparecen en los archivos versionados, en todo el historial git, en las imágenes construidas ni en los logs de los contenedores y de la ejecución.
- Estado: **Aprobada**
- Esperado: Ningún valor de secrets/ (ni versiones anteriores rotadas) ni patrones de claves privadas/API keys aparecen en los archivos versionados, en todo el historial git, en las imágenes construidas ni en los logs de los contenedores y de la ejecución.
- Observado: archivos versionados: 281; hallazgos 0 | historial git (git log -p --all): 127 commits, 76805102 bytes; hallazgos 0 | logs de 16 contenedores + auditoría de Vault: 6809968 bytes; hallazgos 0 | contenido de la imagen (dentro de fk-orders, sin node_modules): /app; hallazgos 0 | carpeta evidencias: 411 archivos; hallazgos 0 | carpeta tests\resultados: 41 archivos; hallazgos 0 | Valores buscados: 66 valores de 66 referencias + 5 patrones
- Vinculación: —

| Paso | Resultado | Detalle |
|---|---|---|
| archivos versionados | OK | 281; hallazgos 0 |
| historial git (git log -p --all) | OK | 127 commits, 76805102 bytes; hallazgos 0 |
| logs de 16 contenedores + auditoría de Vault | OK | 6809968 bytes; hallazgos 0 |
| contenido de la imagen (dentro de fk-orders, sin node_modules) | OK | /app; hallazgos 0 |
| carpeta evidencias | OK | 411 archivos; hallazgos 0 |
| carpeta tests\resultados | OK | 41 archivos; hallazgos 0 |
| Valores buscados | — | 66 valores de 66 referencias + 5 patrones |

Evidencias:
- RUN03-E136 (informe): `RUN03/PR21/RUN03-E136-escaneo-secretos.json` — Hallazgos por fuente (sin valores)
- RUN03-E137 (informe): `RUN03/PR21/RUN03-E137-escaneo-secretos.md` — Resumen del escaneo
