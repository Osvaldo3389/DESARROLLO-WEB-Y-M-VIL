# Registro de ejecución RUN02

| Campo | Valor |
|---|---|
| Ejecución | RUN02 |
| Versión (commit) | 10c6689 (rama final) |
| Protocolo | PROTO-1.1 |
| Inicio | 08-12-2026, 7:55:31 p. m. (America/Santiago) |
| Fin | 08-12-2026, 7:59:34 p. m. |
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
- Vinculación: cid=881d37ac-915b-43f5-81c3-16acb23710dc, cid=72cbed6e-8219-425e-b699-5b97a60be26a

| Paso | Resultado | Detalle |
|---|---|---|
| escritorio: tarjetas UI = productos R01 = filas BD | OK | UI 11; R01 11 (status 200, inventory); BD 11 |
| movil: tarjetas UI = productos R01 = filas BD | OK | UI 11; R01 11 (status 200, inventory (caché)); BD 11 |

Evidencias:
- RUN02-E001 (sql): `RUN02/PR01/RUN02-E001-bd-productos-disponibles.txt` — Persistencia: productos con disponible=1 en fk_inventory
- RUN02-E002 (captura): `RUN02/PR01/RUN02-E002-ui-carta-escritorio.png` — menu.php en escritorio (1366×768)
- RUN02-E003 (red): `RUN02/PR01/RUN02-E003-red-r01-escritorio.json` — Respuesta de R01 vista por el navegador (escritorio) [cid=881d37ac-915b-43f5-81c3-16acb23710dc]
- RUN02-E004 (log): `RUN02/PR01/RUN02-E004-traza-r01-escritorio.txt` — Logs gateway → inventory del cid 881d37ac (puede venir de la caché del gateway) [cid=881d37ac-915b-43f5-81c3-16acb23710dc]
- RUN02-E005 (captura): `RUN02/PR01/RUN02-E005-ui-carta-movil.png` — menu.php en movil (390×844)
- RUN02-E006 (red): `RUN02/PR01/RUN02-E006-red-r01-movil.json` — Respuesta de R01 vista por el navegador (movil) [cid=72cbed6e-8219-425e-b699-5b97a60be26a]
- RUN02-E007 (log): `RUN02/PR01/RUN02-E007-traza-r01-movil.txt` — Logs gateway → inventory del cid 72cbed6e (puede venir de la caché del gateway) [cid=72cbed6e-8219-425e-b699-5b97a60be26a]

## PR02 — Carta con inventory detenido y recuperación

- Criterio CA02: Con inventory detenido, R01 responde 503 sin productos y la pantalla muestra 'No pudimos cargar la carta' (no una carta vacía ni datos locales); al reiniciar inventory la misma pantalla vuelve a mostrar la carta.
- Estado: **Aprobada**
- Esperado: Con inventory detenido, R01 responde 503 sin productos y la pantalla muestra 'No pudimos cargar la carta' (no una carta vacía ni datos locales); al reiniciar inventory la misma pantalla vuelve a mostrar la carta.
- Observado: docker stop fk-inventory: unhealthy | R01 con inventory detenido (caché del gateway vencida): 503 SERVICE_UNAVAILABLE (esperas de caché: 12) | escritorio: la pantalla avisa el error y no muestra productos: No pudimos cargar la carta en este momento. Intenta nuevamente en unos segundos. Reintenta | movil: la pantalla avisa el error y no muestra productos: No pudimos cargar la carta en este momento. Intenta nuevamente en unos segundos. Reintenta | docker start fk-inventory y salud: healthy | escritorio: la carta vuelve a cargarse: R01 200 cid=8e3c5ac0 | movil: la carta vuelve a cargarse: R01 200 cid=71991c80
- Vinculación: cid=5f0e758d-6d36-48ed-9d29-b707cc224f61

| Paso | Resultado | Detalle |
|---|---|---|
| docker stop fk-inventory | OK | unhealthy |
| R01 con inventory detenido (caché del gateway vencida) | OK | 503 SERVICE_UNAVAILABLE (esperas de caché: 12) |
| escritorio: la pantalla avisa el error y no muestra productos | OK | No pudimos cargar la carta en este momento. Intenta nuevamente en unos segundos. Reintenta |
| movil: la pantalla avisa el error y no muestra productos | OK | No pudimos cargar la carta en este momento. Intenta nuevamente en unos segundos. Reintenta |
| docker start fk-inventory y salud | OK | healthy |
| escritorio: la carta vuelve a cargarse | OK | R01 200 cid=8e3c5ac0 |
| movil: la carta vuelve a cargarse | OK | R01 200 cid=71991c80 |

Evidencias:
- RUN02-E008 (red): `RUN02/PR02/RUN02-E008-r01-inventory-detenido.json` — R01 durante la caída de inventory [cid=5f0e758d-6d36-48ed-9d29-b707cc224f61]
- RUN02-E009 (captura): `RUN02/PR02/RUN02-E009-ui-carta-sin-inventory-escritorio.png` — menu.php con inventory detenido (escritorio)
- RUN02-E010 (captura): `RUN02/PR02/RUN02-E010-ui-carta-sin-inventory-movil.png` — menu.php con inventory detenido (movil)
- RUN02-E011 (log): `RUN02/PR02/RUN02-E011-traza-caida.txt` — Log del gateway: inventory no respondió [cid=5f0e758d-6d36-48ed-9d29-b707cc224f61]
- RUN02-E012 (captura): `RUN02/PR02/RUN02-E012-ui-carta-recuperada-escritorio.png` — menu.php después de reiniciar inventory (escritorio)
- RUN02-E013 (captura): `RUN02/PR02/RUN02-E013-ui-carta-recuperada-movil.png` — menu.php después de reiniciar inventory (movil)

## PR03 — Producto deshabilitado por el ADMIN desaparece de la carta

- Criterio CA03: Tras PUT R16 con disponible=false (ADMIN, 200), el producto no aparece en R01 ni en la BD como disponible; un CLIENTE que intenta lo mismo recibe 403 y el precio no cambia.
- Estado: **Aprobada**
- Esperado: Tras PUT R16 con disponible=false (ADMIN, 200), el producto no aparece en R01 ni en la BD como disponible; un CLIENTE que intenta lo mismo recibe 403 y el precio no cambia.
- Observado: CLIENTE intenta cambiar el producto: 403 | ADMIN deshabilita (R16): 200 | No aparece en R01 (cliente con sesión y visitante sin caché): cliente: oculto; visitante: oculto (X-Cache MISS) | Pedido con el producto deshabilitado se rechaza: 409 PRODUCTO_NO_DISPONIBLE | Restauración: ADMIN lo vuelve a habilitar: 200 | Estado restaurado (disponible=1 y visible): disponible=1; visible true
- Vinculación: producto=26229394-7bb0-4376-8673-b22fcf153c95, cid=9f680872-419e-4408-9eb1-ccc03f79ded7, cid=f09f6869-eaaf-4c31-beae-e5e76ba6e6a9

| Paso | Resultado | Detalle |
|---|---|---|
| CLIENTE intenta cambiar el producto | OK | 403 |
| ADMIN deshabilita (R16) | OK | 200 |
| No aparece en R01 (cliente con sesión y visitante sin caché) | OK | cliente: oculto; visitante: oculto (X-Cache MISS) |
| Pedido con el producto deshabilitado se rechaza | OK | 409 PRODUCTO_NO_DISPONIBLE |
| Restauración: ADMIN lo vuelve a habilitar | OK | 200 |
| Estado restaurado (disponible=1 y visible) | OK | disponible=1; visible true |

Evidencias:
- RUN02-E014 (red): `RUN02/PR03/RUN02-E014-intercambios.json` — Solicitudes y respuestas de la prueba (ADMIN, CLIENTE, visitante) [producto=26229394-7bb0-4376-8673-b22fcf153c95]
- RUN02-E015 (sql): `RUN02/PR03/RUN02-E015-bd-antes-durante-despues.txt` — fk_inventory.productos antes, durante y después [producto=26229394-7bb0-4376-8673-b22fcf153c95]
- RUN02-E016 (log): `RUN02/PR03/RUN02-E016-traza-r16.txt` — Gateway → auth (permiso productos.administrar) → inventory UPDATE [cid=9f680872-419e-4408-9eb1-ccc03f79ded7]
- RUN02-E017 (log): `RUN02/PR03/RUN02-E017-traza-rechazo-cliente.txt` — Rechazo 403 del CLIENTE (inventory no recibe la solicitud) [cid=f09f6869-eaaf-4c31-beae-e5e76ba6e6a9]

## PR13 — Registro con verificación de correo desde la interfaz

- Criterio CA13: El registro desde registro.php crea la cuenta sin verificar (login → 403), llega el correo con enlace a la bandeja, el enlace activa la cuenta (200, reutilizado → 410) y el login funciona; el RUN duplicado → 409; el RUN inválido muestra el mensaje de validación en escritorio y móvil.
- Estado: **Aprobada**
- Esperado: El registro desde registro.php crea la cuenta sin verificar (login → 403), llega el correo con enlace a la bandeja, el enlace activa la cuenta (200, reutilizado → 410) y el login funciona; el RUN duplicado → 409; el RUN inválido muestra el mensaje de validación en escritorio y móvil.
- Observado: escritorio: RUN inválido → mensaje en pantalla: Datos de registro inválidos (run) | escritorio: registro 201 → login sin verificar 403 → enlace OK → reutilizado 410 → login OK; RUN duplicado 409; BD verificada y RUN cifrado: 201; 403; 410; login true; dup 409; email_verificado=1; RUN en claro: 0 | movil: RUN inválido → mensaje en pantalla: Datos de registro inválidos (run) | movil: registro 201 → login sin verificar 403 → enlace OK → reutilizado 410 → login OK; RUN duplicado 409; BD verificada y RUN cifrado: 201; 403; 410; login true; dup 409; email_verificado=1; RUN en claro: 0
- Vinculación: cid=bb6a8dc1-d74e-4534-a6ec-1a8d0b1b56ca, cid=72f501b9-8dd2-4add-a6ce-27f54278d196

| Paso | Resultado | Detalle |
|---|---|---|
| escritorio: RUN inválido → mensaje en pantalla | OK | Datos de registro inválidos (run) |
| escritorio: registro 201 → login sin verificar 403 → enlace OK → reutilizado 410 → login OK; RUN duplicado 409; BD verificada y RUN cifrado | OK | 201; 403; 410; login true; dup 409; email_verificado=1; RUN en claro: 0 |
| movil: RUN inválido → mensaje en pantalla | OK | Datos de registro inválidos (run) |
| movil: registro 201 → login sin verificar 403 → enlace OK → reutilizado 410 → login OK; RUN duplicado 409; BD verificada y RUN cifrado | OK | 201; 403; 410; login true; dup 409; email_verificado=1; RUN en claro: 0 |

Evidencias:
- RUN02-E018 (captura): `RUN02/PR13/RUN02-E018-escritorio-01-run-invalido.png` — RUN inválido: mensaje del servidor en registro.php (escritorio)
- RUN02-E019 (captura): `RUN02/PR13/RUN02-E019-escritorio-02-registro-enviado.png` — Registro aceptado: correo de verificación enviado (escritorio)
- RUN02-E020 (correo): `RUN02/PR13/RUN02-E020-escritorio-03-correo.json` — Correo de verificación en la bandeja (escritorio)
- RUN02-E021 (captura): `RUN02/PR13/RUN02-E021-escritorio-04-correo-confirmado.png` — Enlace abierto: cuenta activada (escritorio)
- RUN02-E022 (captura): `RUN02/PR13/RUN02-E022-escritorio-05-login.png` — Login con el nombre de usuario (escritorio)
- RUN02-E023 (sql): `RUN02/PR13/RUN02-E023-escritorio-bd-cliente.txt` — Persistencia del cliente (RUN cifrado) y de la cuenta verificada (escritorio) [email=e3.run02.escritorio.70609589@example.com]
- RUN02-E024 (red): `RUN02/PR13/RUN02-E024-escritorio-red.json` — Red del navegador y llamadas de verificación (escritorio)
- RUN02-E025 (log): `RUN02/PR13/RUN02-E025-escritorio-traza-registro.txt` — Registro: gateway → clients → auth (cuenta) → correo (escritorio) [cid=bb6a8dc1-d74e-4534-a6ec-1a8d0b1b56ca]
- RUN02-E026 (captura): `RUN02/PR13/RUN02-E026-movil-01-run-invalido.png` — RUN inválido: mensaje del servidor en registro.php (movil)
- RUN02-E027 (captura): `RUN02/PR13/RUN02-E027-movil-02-registro-enviado.png` — Registro aceptado: correo de verificación enviado (movil)
- RUN02-E028 (correo): `RUN02/PR13/RUN02-E028-movil-03-correo.json` — Correo de verificación en la bandeja (movil)
- RUN02-E029 (captura): `RUN02/PR13/RUN02-E029-movil-04-correo-confirmado.png` — Enlace abierto: cuenta activada (movil)
- RUN02-E030 (captura): `RUN02/PR13/RUN02-E030-movil-05-login.png` — Login con el nombre de usuario (movil)
- RUN02-E031 (sql): `RUN02/PR13/RUN02-E031-movil-bd-cliente.txt` — Persistencia del cliente (RUN cifrado) y de la cuenta verificada (movil) [email=e3.run02.movil.70614400@example.com]
- RUN02-E032 (red): `RUN02/PR13/RUN02-E032-movil-red.json` — Red del navegador y llamadas de verificación (movil)
- RUN02-E033 (log): `RUN02/PR13/RUN02-E033-movil-traza-registro.txt` — Registro: gateway → clients → auth (cuenta) → correo (movil) [cid=72f501b9-8dd2-4add-a6ce-27f54278d196]

## PR04 — Compra completa desde el frontend: pedido, anulación con motivo, pago Servipag y boleta

- Criterio CA04: Desde la interfaz: el pedido se crea en el servidor con el total calculado por orders; la anulación guarda el motivo; el pago Servipag deja el pedido PAGADO, el pago APROBADO y una boleta con folio; la boleta (G01) muestra el mismo folio y total; tras recargar y en una sesión nueva se ve igual; PDF descargado. Escritorio y móvil.
- Estado: **Aprobada**
- Esperado: Desde la interfaz: el pedido se crea en el servidor con el total calculado por orders; la anulación guarda el motivo; el pago Servipag deja el pedido PAGADO, el pago APROBADO y una boleta con folio; la boleta (G01) muestra el mismo folio y total; tras recargar y en una sesión nueva se ve igual; PDF descargado. Escritorio y móvil.
- Observado: escritorio: PAGADO, folio B-000001, total $11.980 | movil: PAGADO, folio B-000002, total $11.980
- Vinculación: pedido=0a0f1b20-8027-4f65-af41-5e1ec35f403a, pago=4d0576f5-400a-4560-8788-a02fe117f0be, folio=B-000001, cid=8ed38cf0-506f-4e43-a499-83e51595b1bc, cid=3cd3ffa1-4494-4f27-a1fd-a3ebd7b0f7b0, cid=e6722eb4-73ae-4598-84ef-07b3deed1806, pedido=0c7ee15a-9456-406f-bfc2-880f19da2872, pago=63d85d94-bc43-48ca-83e9-f282ebcd5f8f, folio=B-000002, cid=5cb6be10-8d57-4960-968e-2c42645d0846, cid=9f1e70a3-1785-4c92-83f1-0f35ad2f0dfc, cid=7a3d3ee9-77da-4cf3-8b55-51b348854796

| Paso | Resultado | Detalle |
|---|---|---|
| escritorio: login del cliente en registro.php | OK | /menu.php |
| escritorio: interfaz (folio igual tras recargar y en sesión nueva; PDF) | OK | folio B-000001 / recarga B-000001 / sesión nueva B-000001; PDF boleta-B-000001.pdf 2386 B |
| escritorio: API autorizada (R09, R13) | OK | pedido 200 PAGADO; boleta 200 B-000001 |
| escritorio: BD (pedidos, detalles, pagos, boletas) | OK | pedido PAGADO total 11980 (UI carrito $11.980, UI boleta $11.980); pago APROBADO; boleta B-000001; motivo "Me equivoqué de bebida" |
| escritorio: correo con la boleta (RF8) | OK | asunto "Boleta B-000001 — Fukusuke Sushi-Delivery" |
| escritorio: errores de consola del navegador | — | ninguno |
| movil: login del cliente en registro.php | OK | /menu.php |
| movil: interfaz (folio igual tras recargar y en sesión nueva; PDF) | OK | folio B-000002 / recarga B-000002 / sesión nueva B-000002; PDF boleta-B-000002.pdf 2389 B |
| movil: API autorizada (R09, R13) | OK | pedido 200 PAGADO; boleta 200 B-000002 |
| movil: BD (pedidos, detalles, pagos, boletas) | OK | pedido PAGADO total 11980 (UI carrito $11.980, UI boleta $11.980); pago APROBADO; boleta B-000002; motivo "Me equivoqué de bebida" |
| movil: correo con la boleta (RF8) | OK | asunto "Boleta B-000002 — Fukusuke Sushi-Delivery" |
| movil: errores de consola del navegador | — | ninguno |

Evidencias:
- RUN02-E034 (captura): `RUN02/PR04/RUN02-E034-escritorio-01-carrito-borrador.png` — Carrito (borrador local) antes de crear el pedido (escritorio)
- RUN02-E035 (captura): `RUN02/PR04/RUN02-E035-escritorio-02-pedido-servidor.png` — Pedido creado en el servidor (S06): total calculado por orders (escritorio)
- RUN02-E036 (captura): `RUN02/PR04/RUN02-E036-escritorio-03-anulacion-motivo.png` — Anulación de la bebida con motivo (S08, RF3) (escritorio)
- RUN02-E037 (captura): `RUN02/PR04/RUN02-E037-escritorio-04-pago.png` — pago.php: total entregado por el backend y método Servipag (escritorio)
- RUN02-E038 (captura): `RUN02/PR04/RUN02-E038-escritorio-05-servipag-sandbox.png` — Simulador de Servipag (doble de prueba del proveedor) (escritorio)
- RUN02-E039 (captura): `RUN02/PR04/RUN02-E039-escritorio-06-boleta.png` — boleta.php (G01 por GraphQL + S13): pago confirmado y folio (escritorio)
- RUN02-E040 (archivo): `RUN02/PR04/RUN02-E040-escritorio-boleta-B-000001.pdf` — Boleta descargada en PDF desde boleta.php (S32/R34) (escritorio) [folio=B-000001]
- RUN02-E041 (captura): `RUN02/PR04/RUN02-E041-escritorio-07-boleta-nueva-sesion.png` — La misma boleta en una sesión nueva (escritorio) [folio=B-000001]
- RUN02-E042 (red): `RUN02/PR04/RUN02-E042-escritorio-red-navegador.json` — Red del navegador hacia el API Gateway (método, ruta, estado, X-Correlation-Id) (escritorio)
- RUN02-E043 (red): `RUN02/PR04/RUN02-E043-escritorio-consulta-posterior.json` — Consulta posterior autorizada del pedido y la boleta (escritorio) [pedido=0a0f1b20-8027-4f65-af41-5e1ec35f403a]
- RUN02-E044 (sql): `RUN02/PR04/RUN02-E044-escritorio-bd-pedido-pago-boleta.txt` — Persistencia del pedido, detalle, pago y boleta (escritorio) [pedido=0a0f1b20-8027-4f65-af41-5e1ec35f403a]
- RUN02-E045 (log): `RUN02/PR04/RUN02-E045-escritorio-traza-crear-pedido.txt` — Crear pedido: gateway → auth → orders → clients/inventory → BD (escritorio) [cid=8ed38cf0-506f-4e43-a499-83e51595b1bc]
- RUN02-E046 (log): `RUN02/PR04/RUN02-E046-escritorio-traza-anulacion.txt` — Anulación con motivo (escritorio) [cid=b626ed83-36c7-4c45-a6e9-9deb3b7c8834]
- RUN02-E047 (log): `RUN02/PR04/RUN02-E047-escritorio-traza-iniciar-pago.txt` — Iniciar pago: payments obtiene el monto desde orders (escritorio) [cid=3cd3ffa1-4494-4f27-a1fd-a3ebd7b0f7b0]
- RUN02-E048 (log): `RUN02/PR04/RUN02-E048-escritorio-traza-boleta-graphql.txt` — Boleta G01: agregación orders + inventory + payments (escritorio) [cid=e6722eb4-73ae-4598-84ef-07b3deed1806]
- RUN02-E049 (log): `RUN02/PR04/RUN02-E049-escritorio-aviso-servipag.txt` — Aviso firmado de Servipag → gateway → payments → orders (escritorio) [pago=4d0576f5-400a-4560-8788-a02fe117f0be]
- RUN02-E050 (correo): `RUN02/PR04/RUN02-E050-escritorio-correo-boleta.json` — Boleta enviada por correo (bandeja del simulador) (escritorio) [folio=B-000001]
- RUN02-E051 (captura): `RUN02/PR04/RUN02-E051-movil-01-carrito-borrador.png` — Carrito (borrador local) antes de crear el pedido (movil)
- RUN02-E052 (captura): `RUN02/PR04/RUN02-E052-movil-02-pedido-servidor.png` — Pedido creado en el servidor (S06): total calculado por orders (movil)
- RUN02-E053 (captura): `RUN02/PR04/RUN02-E053-movil-03-anulacion-motivo.png` — Anulación de la bebida con motivo (S08, RF3) (movil)
- RUN02-E054 (captura): `RUN02/PR04/RUN02-E054-movil-04-pago.png` — pago.php: total entregado por el backend y método Servipag (movil)
- RUN02-E055 (captura): `RUN02/PR04/RUN02-E055-movil-05-servipag-sandbox.png` — Simulador de Servipag (doble de prueba del proveedor) (movil)
- RUN02-E056 (captura): `RUN02/PR04/RUN02-E056-movil-06-boleta.png` — boleta.php (G01 por GraphQL + S13): pago confirmado y folio (movil)
- RUN02-E057 (archivo): `RUN02/PR04/RUN02-E057-movil-boleta-B-000002.pdf` — Boleta descargada en PDF desde boleta.php (S32/R34) (movil) [folio=B-000002]
- RUN02-E058 (captura): `RUN02/PR04/RUN02-E058-movil-07-boleta-nueva-sesion.png` — La misma boleta en una sesión nueva (movil) [folio=B-000002]
- RUN02-E059 (red): `RUN02/PR04/RUN02-E059-movil-red-navegador.json` — Red del navegador hacia el API Gateway (método, ruta, estado, X-Correlation-Id) (movil)
- RUN02-E060 (red): `RUN02/PR04/RUN02-E060-movil-consulta-posterior.json` — Consulta posterior autorizada del pedido y la boleta (movil) [pedido=0c7ee15a-9456-406f-bfc2-880f19da2872]
- RUN02-E061 (sql): `RUN02/PR04/RUN02-E061-movil-bd-pedido-pago-boleta.txt` — Persistencia del pedido, detalle, pago y boleta (movil) [pedido=0c7ee15a-9456-406f-bfc2-880f19da2872]
- RUN02-E062 (log): `RUN02/PR04/RUN02-E062-movil-traza-crear-pedido.txt` — Crear pedido: gateway → auth → orders → clients/inventory → BD (movil) [cid=5cb6be10-8d57-4960-968e-2c42645d0846]
- RUN02-E063 (log): `RUN02/PR04/RUN02-E063-movil-traza-anulacion.txt` — Anulación con motivo (movil) [cid=409c7b61-a851-4d22-842e-8ff5cb725a5a]
- RUN02-E064 (log): `RUN02/PR04/RUN02-E064-movil-traza-iniciar-pago.txt` — Iniciar pago: payments obtiene el monto desde orders (movil) [cid=9f1e70a3-1785-4c92-83f1-0f35ad2f0dfc]
- RUN02-E065 (log): `RUN02/PR04/RUN02-E065-movil-traza-boleta-graphql.txt` — Boleta G01: agregación orders + inventory + payments (movil) [cid=7a3d3ee9-77da-4cf3-8b55-51b348854796]
- RUN02-E066 (log): `RUN02/PR04/RUN02-E066-movil-aviso-servipag.txt` — Aviso firmado de Servipag → gateway → payments → orders (movil) [pago=63d85d94-bc43-48ca-83e9-f282ebcd5f8f]
- RUN02-E067 (correo): `RUN02/PR04/RUN02-E067-movil-correo-boleta.json` — Boleta enviada por correo (bandeja del simulador) (movil) [folio=B-000002]

## PR05 — Reintentos sin efectos duplicados (pedido, pago y aviso)

- Criterio CA05: El mismo POST R06 con la misma Idempotency-Key devuelve el mismo pedidoId (Idempotent-Replayed) y la BD tiene 1 pedido; la misma clave con otro contenido → 409; sin clave → 400; un segundo POST R10 devuelve el mismo pago; el aviso Servipag repetido no crea otra boleta.
- Estado: **Aprobada**
- Esperado: El mismo POST R06 con la misma Idempotency-Key devuelve el mismo pedidoId (Idempotent-Replayed) y la BD tiene 1 pedido; la misma clave con otro contenido → 409; sin clave → 400; un segundo POST R10 devuelve el mismo pago; el aviso Servipag repetido no crea otra boleta.
- Observado: Pedido: misma clave → mismo pedidoId (Idempotent-Replayed): 201 / 200 replayed | BD: un solo pedido nuevo: pedidos 2 → 3 | Misma clave con otro contenido → 409; sin clave → 400: 409 IDEMPOTENCY_CONFLICT / 400 | Pago: reintento con la misma clave → mismo pagoId; 1 fila: 201/201; pagos del pedido 1 | Aviso aprobado y reenviado → 200 sin segunda boleta: aviso 200; reenvío 200; boletas 1
- Vinculación: pedido=cc3d42a0-f9f9-401e-a2d2-6a798e3746fb, pago=f6b539a1-cf68-4737-8713-ea3f00155182, cid=be888d1d-7a1b-4d82-af80-b017f135d5d4, cid=937706c7-70b3-4e20-86e1-bf405f3bf3b0

| Paso | Resultado | Detalle |
|---|---|---|
| Pedido: misma clave → mismo pedidoId (Idempotent-Replayed) | OK | 201 / 200 replayed |
| BD: un solo pedido nuevo | OK | pedidos 2 → 3 |
| Misma clave con otro contenido → 409; sin clave → 400 | OK | 409 IDEMPOTENCY_CONFLICT / 400 |
| Pago: reintento con la misma clave → mismo pagoId; 1 fila | OK | 201/201; pagos del pedido 1 |
| Aviso aprobado y reenviado → 200 sin segunda boleta | OK | aviso 200; reenvío 200; boletas 1 |

Evidencias:
- RUN02-E068 (red): `RUN02/PR05/RUN02-E068-intercambios.json` — Solicitudes y respuestas (pedido, pago, aviso) [pedido=cc3d42a0-f9f9-401e-a2d2-6a798e3746fb]
- RUN02-E069 (sql): `RUN02/PR05/RUN02-E069-bd-conteos.txt` — Persistencia: 1 pedido con la clave, 1 pago, 1 boleta [pedido=cc3d42a0-f9f9-401e-a2d2-6a798e3746fb]
- RUN02-E070 (log): `RUN02/PR05/RUN02-E070-traza-reintento-pedido.txt` — Reintento: orders responde el pedido previo [cid=be888d1d-7a1b-4d82-af80-b017f135d5d4]
- RUN02-E071 (log): `RUN02/PR05/RUN02-E071-traza-aviso-duplicado.txt` — Aviso repetido sin efectos [cid=937706c7-70b3-4e20-86e1-bf405f3bf3b0]

## PR06 — Validaciones y datos alterados se rechazan sin efectos

- Criterio CA06: Cantidad 0 o 21 (máximo 20) → 400; producto inexistente → 409 PRODUCTO_NO_DISPONIBLE; el precio enviado por el navegador se ignora (total = precio oficial); aviso sin firma → 401; aviso firmado con monto distinto → 409; el pedido sigue PENDIENTE_PAGO y no hay boleta.
- Estado: **Aprobada**
- Esperado: Cantidad 0 o 21 (máximo 20) → 400; producto inexistente → 409 PRODUCTO_NO_DISPONIBLE; el precio enviado por el navegador se ignora (total = precio oficial); aviso sin firma → 401; aviso firmado con monto distinto → 409; el pedido sigue PENDIENTE_PAGO y no hay boleta.
- Observado: Cantidad 0 → 400; 21 → 400; producto inexistente → 409; sin filas nuevas: 400 / 400 / 409 PRODUCTO_NO_DISPONIBLE; pedidos 3 → 3 | Precio y total enviados por el navegador se ignoran: 201; total 13470 (esperado 13470; enviado 3) | El monto del pago lo obtiene payments desde orders (monto enviado = 1 se ignora): 201; monto en BD 13470 | Aviso sin firma → 401; aviso firmado con monto alterado → 409; pedido PENDIENTE_PAGO y sin boleta: 401 / 409 MONTO_DISTINTO; pedido PENDIENTE_PAGO; boletas 0
- Vinculación: pedido=c3052e26-bae1-4350-9003-16c4b0713cae, cid=1f80d8b7-a03f-4c06-a41e-5029771e5271, cid=a996f19a-f31b-4983-8ee0-6717b61810b7

| Paso | Resultado | Detalle |
|---|---|---|
| Cantidad 0 → 400; 21 → 400; producto inexistente → 409; sin filas nuevas | OK | 400 / 400 / 409 PRODUCTO_NO_DISPONIBLE; pedidos 3 → 3 |
| Precio y total enviados por el navegador se ignoran | OK | 201; total 13470 (esperado 13470; enviado 3) |
| El monto del pago lo obtiene payments desde orders (monto enviado = 1 se ignora) | OK | 201; monto en BD 13470 |
| Aviso sin firma → 401; aviso firmado con monto alterado → 409; pedido PENDIENTE_PAGO y sin boleta | OK | 401 / 409 MONTO_DISTINTO; pedido PENDIENTE_PAGO; boletas 0 |

Evidencias:
- RUN02-E072 (red): `RUN02/PR06/RUN02-E072-intercambios.json` — Solicitudes inválidas y avisos alterados con sus respuestas [pedido=c3052e26-bae1-4350-9003-16c4b0713cae]
- RUN02-E073 (sql): `RUN02/PR06/RUN02-E073-bd-pedido-alterado.txt` — El pedido sigue PENDIENTE_PAGO, pago PENDIENTE y sin boleta [pedido=c3052e26-bae1-4350-9003-16c4b0713cae]
- RUN02-E074 (log): `RUN02/PR06/RUN02-E074-traza-monto-alterado.txt` — payments rechaza el aviso con monto distinto (MONTO_DISTINTO) [cid=1f80d8b7-a03f-4c06-a41e-5029771e5271]

## PR07 — Pago con orders detenido y recuperación

- Criterio CA07: Con orders detenido, iniciar el pago responde 503 y la pantalla de pago muestra un mensaje comprensible para el cliente, sin nombres de servicios, hosts ni puertos internos; no se crea fila en fk_payments.pagos; al reiniciar orders el mismo pedido se paga y queda PAGADO.
- Estado: **Aprobada**
- Esperado: Con orders detenido, iniciar el pago responde 503 y la pantalla de pago muestra un mensaje comprensible para el cliente, sin nombres de servicios, hosts ni puertos internos; no se crea fila en fk_payments.pagos; al reiniciar orders el mismo pedido se paga y queda PAGADO.
- Observado: docker stop fk-orders con pago.php abierto: unhealthy | POST R10 → 503; sin fila en fk_payments.pagos: 503; pagos 0 | Mensaje comprensible para el cliente y sin detalles internos: "No pudimos completar la operación en este momento. Intenta nuevamente en unos segundos." | docker start fk-orders y salud: healthy | Reintento desde la misma pantalla → pago aprobado y pedido PAGADO: sello Pago confirmado; BD PAGADO
- Vinculación: pedido=5cccb6ba-f922-412d-b06a-64fcb278637e, cid=25387fb4-9b26-4f24-9fe4-70ea1558b1a0

| Paso | Resultado | Detalle |
|---|---|---|
| docker stop fk-orders con pago.php abierto | OK | unhealthy |
| POST R10 → 503; sin fila en fk_payments.pagos | OK | 503; pagos 0 |
| Mensaje comprensible para el cliente y sin detalles internos | OK | "No pudimos completar la operación en este momento. Intenta nuevamente en unos segundos." |
| docker start fk-orders y salud | OK | healthy |
| Reintento desde la misma pantalla → pago aprobado y pedido PAGADO | OK | sello Pago confirmado; BD PAGADO |

Evidencias:
- RUN02-E075 (captura): `RUN02/PR07/RUN02-E075-escritorio-mensaje-orders-detenido.png` — pago.php muestra el error con orders detenido
- RUN02-E076 (log): `RUN02/PR07/RUN02-E076-traza-pago-sin-orders.txt` — payments no puede obtener el monto desde orders → 503 [cid=25387fb4-9b26-4f24-9fe4-70ea1558b1a0]
- RUN02-E077 (sql): `RUN02/PR07/RUN02-E077-bd-sin-pago.txt` — Sin efecto en pagos mientras orders no está [pedido=5cccb6ba-f922-412d-b06a-64fcb278637e]
- RUN02-E078 (captura): `RUN02/PR07/RUN02-E078-escritorio-boleta-tras-recuperar.png` — El mismo pedido se paga después de reiniciar orders
- RUN02-E079 (sql): `RUN02/PR07/RUN02-E079-bd-despues.txt` — Pedido y pago después de la recuperación [pedido=5cccb6ba-f922-412d-b06a-64fcb278637e]
- RUN02-E080 (red): `RUN02/PR07/RUN02-E080-escritorio-red-navegador.json` — Red del navegador durante la prueba

## PR08 — GraphQL: agregación real, permisos, fallo parcial y límite

- Criterio CA08: G01 devuelve pedido (orders) + productos (inventory) + pago/boleta (payments) coherentes con la BD; con inventory detenido responde con producto null y error INVENTORY_UNAVAILABLE (no como dato completo); una consulta libre o distinta de la registrada → 400 OPERATION_NOT_ALLOWED; G02 con first sobre el límite configurado (50) → error BAD_REQUEST sin datos; G02 con CLIENTE → 403; pedido ajeno → NOT_FOUND.
- Estado: **Aprobada**
- Esperado: G01 devuelve pedido (orders) + productos (inventory) + pago/boleta (payments) coherentes con la BD; con inventory detenido responde con producto null y error INVENTORY_UNAVAILABLE (no como dato completo); una consulta libre o distinta de la registrada → 400 OPERATION_NOT_ALLOWED; G02 con first sobre el límite configurado (50) → error BAD_REQUEST sin datos; G02 con CLIENTE → 403; pedido ajeno → NOT_FOUND.
- Observado: G01 agrega orders (estado/total) + inventory (productos) + payments (folio), igual a la BD: 200; total 11980 (BD 11980); folio B-000001 (BD B-000001); llamadas a inventory 1 | Con inventory detenido: respuesta parcial MARCADA (producto null + error INVENTORY_UNAVAILABLE): 200; errores INVENTORY_UNAVAILABLE,INVENTORY_UNAVAILABLE | La boleta carga en la interfaz con inventory detenido: sello 'Pago confirmado' visible | La interfaz no presenta la boleta parcial como completa (aviso visible): Boleta incompleta: en este momento no pudimos obtener los nombres de los productos. Los montos son los registrados; vuelve a cargar en unos segundos. | Consulta libre/introspección y consulta distinta a la registrada → 400 OPERATION_NOT_ALLOWED: 400 OPERATION_NOT_ALLOWED / 400 | G02 (cola de despacho) como CLIENTE → 403: 403 | G02 con first=1000 (límite configurado 50) → error BAD_REQUEST sin datos: 200 BAD_REQUEST · first debe estar entre 1 y 50; data null | G01 de un pedido ajeno → NOT_FOUND sin datos: 200 NOT_FOUND
- Vinculación: pedido=0a0f1b20-8027-4f65-af41-5e1ec35f403a, cid=d6705f88-e3af-47f2-a508-51e59b3a0139, cid=64eaaded-94a8-43a7-90ad-726da1c9fdde

| Paso | Resultado | Detalle |
|---|---|---|
| G01 agrega orders (estado/total) + inventory (productos) + payments (folio), igual a la BD | OK | 200; total 11980 (BD 11980); folio B-000001 (BD B-000001); llamadas a inventory 1 |
| Con inventory detenido: respuesta parcial MARCADA (producto null + error INVENTORY_UNAVAILABLE) | OK | 200; errores INVENTORY_UNAVAILABLE,INVENTORY_UNAVAILABLE |
| La boleta carga en la interfaz con inventory detenido | OK | sello 'Pago confirmado' visible |
| La interfaz no presenta la boleta parcial como completa (aviso visible) | OK | Boleta incompleta: en este momento no pudimos obtener los nombres de los productos. Los montos son los registrados; vuelve a cargar en unos segundos. |
| Consulta libre/introspección y consulta distinta a la registrada → 400 OPERATION_NOT_ALLOWED | OK | 400 OPERATION_NOT_ALLOWED / 400 |
| G02 (cola de despacho) como CLIENTE → 403 | OK | 403 |
| G02 con first=1000 (límite configurado 50) → error BAD_REQUEST sin datos | OK | 200 BAD_REQUEST · first debe estar entre 1 y 50; data null |
| G01 de un pedido ajeno → NOT_FOUND sin datos | OK | 200 NOT_FOUND |

Evidencias:
- RUN02-E081 (captura): `RUN02/PR08/RUN02-E081-ui-boleta-inventory-detenido.png` — boleta.php con inventory detenido: debe avisar que faltan datos
- RUN02-E082 (red): `RUN02/PR08/RUN02-E082-graphql.json` — Consultas GraphQL y respuestas (completa, parcial, rechazadas) [pedido=0a0f1b20-8027-4f65-af41-5e1ec35f403a]
- RUN02-E083 (log): `RUN02/PR08/RUN02-E083-traza-g01.txt` — G01 completa [cid=d6705f88-e3af-47f2-a508-51e59b3a0139]
- RUN02-E084 (log): `RUN02/PR08/RUN02-E084-traza-g01-parcial.txt` — G01 con inventory detenido [cid=64eaaded-94a8-43a7-90ad-726da1c9fdde]

## PR09 — Sin sesión y con sesión expirada

- Criterio CA09: Sin cookie de sesión R09/R06 → 401 y orders no recibe la solicitud; con un JWT vencido → 401 TOKEN_EXPIRED sin datos; la interfaz de pago sin sesión no muestra datos de pedidos.
- Estado: **Aprobada**
- Esperado: Sin cookie de sesión R09/R06 → 401 y orders no recibe la solicitud; con un JWT vencido → 401 TOKEN_EXPIRED sin datos; la interfaz de pago sin sesión no muestra datos de pedidos.
- Observado: GET R09 sin sesión → 401; orders no recibe la solicitud: 401; líneas en orders con su cid: 0 | POST R06 sin sesión → 401; orders no recibe la solicitud: 401; líneas en orders: 0 | JWT vencido → 401 TOKEN_EXPIRED sin datos del pedido; orders no la recibe: 401 TOKEN_EXPIRED; sin datos true; líneas en orders: 0 | escritorio: la interfaz sin sesión pide ingresar y no muestra datos: cuenta.php: aviso true; boleta.php: "Inicia sesión para ver tu boleta." | movil: la interfaz sin sesión pide ingresar y no muestra datos: cuenta.php: aviso true; boleta.php: "Inicia sesión para ver tu boleta."
- Vinculación: cid=89151671-5ab3-4b2f-9ed2-9c46508a9299, cid=c9e96368-dc88-4052-b620-30e62cca6bee, cid=6d4ee0cb-c207-4289-9de2-32610e551f1f

| Paso | Resultado | Detalle |
|---|---|---|
| GET R09 sin sesión → 401; orders no recibe la solicitud | OK | 401; líneas en orders con su cid: 0 |
| POST R06 sin sesión → 401; orders no recibe la solicitud | OK | 401; líneas en orders: 0 |
| JWT vencido → 401 TOKEN_EXPIRED sin datos del pedido; orders no la recibe | OK | 401 TOKEN_EXPIRED; sin datos true; líneas en orders: 0 |
| escritorio: la interfaz sin sesión pide ingresar y no muestra datos | OK | cuenta.php: aviso true; boleta.php: "Inicia sesión para ver tu boleta." |
| movil: la interfaz sin sesión pide ingresar y no muestra datos | OK | cuenta.php: aviso true; boleta.php: "Inicia sesión para ver tu boleta." |

Evidencias:
- RUN02-E085 (red): `RUN02/PR09/RUN02-E085-intercambios.json` — Solicitudes sin sesión y con sesión expirada (JWT enmascarado)
- RUN02-E086 (log): `RUN02/PR09/RUN02-E086-traza-sin-sesion.txt` — Gateway rechaza y no enruta; orders sin líneas para esos cid [cid=89151671-5ab3-4b2f-9ed2-9c46508a9299]
- RUN02-E087 (captura): `RUN02/PR09/RUN02-E087-ui-cuenta-sin-sesion-escritorio.png` — cuenta.php sin sesión (escritorio)
- RUN02-E088 (captura): `RUN02/PR09/RUN02-E088-ui-boleta-sin-sesion-escritorio.png` — boleta.php de un pedido real sin sesión (escritorio)
- RUN02-E089 (captura): `RUN02/PR09/RUN02-E089-ui-cuenta-sin-sesion-movil.png` — cuenta.php sin sesión (movil)
- RUN02-E090 (captura): `RUN02/PR09/RUN02-E090-ui-boleta-sin-sesion-movil.png` — boleta.php de un pedido real sin sesión (movil)

## PR10 — Rol sin permiso

- Criterio CA10: CLIENTE: R24, R29, R17, R42 y R19 → 403; DESPACHO: R30 crear usuario → 403; admin.php con CLIENTE muestra el aviso de acceso del personal y ninguna pestaña; nada cambia en la BD.
- Estado: **Aprobada**
- Esperado: CLIENTE: R24, R29, R17, R42 y R19 → 403; DESPACHO: R30 crear usuario → 403; admin.php con CLIENTE muestra el aviso de acceso del personal y ninguna pestaña; nada cambia en la BD.
- Observado: CLIENTE → R24 GET /clients: 403 FORBIDDEN cid=3d1d8529 | CLIENTE → R29 GET /users: 403 FORBIDDEN cid=cd8d8233 | CLIENTE → R17 GET /orders/dispatch-queue: 403 FORBIDDEN cid=398e0278 | CLIENTE → R42 GET /orders/kitchen-stream: 403 FORBIDDEN cid=8220217a | CLIENTE → R19 GET /reports/sales: 403 FORBIDDEN cid=e199b0e4 | DESPACHO → R30 POST /users: 403 FORBIDDEN cid=c1d707df | Sin cambios en fk_auth.cuentas: 6 → 6 | escritorio: admin.php como CLIENTE sin pestañas y con aviso: pestañas 0; "Ingresa con una cuenta del personal que tenga permisos de administraci" | movil: admin.php como CLIENTE sin pestañas y con aviso: pestañas 0; "Ingresa con una cuenta del personal que tenga permisos de administraci"
- Vinculación: cid=3d1d8529-7aa2-4f36-9f9a-a5df6ea798a0, cid=cd8d8233-e49d-4f1f-a989-1e9f60894ef3, cid=398e0278-6398-48ea-89ab-a169e92fa435, cid=8220217a-6583-4af5-acde-0e261bdf0c59, cid=e199b0e4-e480-4b78-9c37-c7f04b80004d, cid=c1d707df-e3b1-4021-a3c6-b6920091e965

| Paso | Resultado | Detalle |
|---|---|---|
| CLIENTE → R24 GET /clients | OK | 403 FORBIDDEN cid=3d1d8529 |
| CLIENTE → R29 GET /users | OK | 403 FORBIDDEN cid=cd8d8233 |
| CLIENTE → R17 GET /orders/dispatch-queue | OK | 403 FORBIDDEN cid=398e0278 |
| CLIENTE → R42 GET /orders/kitchen-stream | OK | 403 FORBIDDEN cid=8220217a |
| CLIENTE → R19 GET /reports/sales | OK | 403 FORBIDDEN cid=e199b0e4 |
| DESPACHO → R30 POST /users | OK | 403 FORBIDDEN cid=c1d707df |
| Sin cambios en fk_auth.cuentas | OK | 6 → 6 |
| escritorio: admin.php como CLIENTE sin pestañas y con aviso | OK | pestañas 0; "Ingresa con una cuenta del personal que tenga permisos de administraci" |
| movil: admin.php como CLIENTE sin pestañas y con aviso | OK | pestañas 0; "Ingresa con una cuenta del personal que tenga permisos de administraci" |

Evidencias:
- RUN02-E091 (red): `RUN02/PR10/RUN02-E091-intercambios.json` — Llamadas protegidas con roles sin el permiso
- RUN02-E092 (log): `RUN02/PR10/RUN02-E092-traza-denegado.txt` — Auth: permiso DENEGADO (fk_auth.rol_permisos); el gateway no enruta [cid=3d1d8529-7aa2-4f36-9f9a-a5df6ea798a0]
- RUN02-E093 (captura): `RUN02/PR10/RUN02-E093-ui-admin-como-cliente-escritorio.png` — admin.php abierto por un CLIENTE (escritorio)
- RUN02-E094 (captura): `RUN02/PR10/RUN02-E094-ui-admin-como-cliente-movil.png` — admin.php abierto por un CLIENTE (movil)

## PR11 — Recurso ajeno (pedido, boleta, PDF y GraphQL)

- Criterio CA11: Un segundo cliente que pide el pedido, la boleta, el PDF o G01 del primero recibe 404/NOT_FOUND sin datos del pedido; el dueño sí los ve; la BD no cambia.
- Estado: **Aprobada**
- Esperado: Un segundo cliente que pide el pedido, la boleta, el PDF o G01 del primero recibe 404/NOT_FOUND sin datos del pedido; el dueño sí los ve; la BD no cambia.
- Observado: Cliente A (dueño): pedido 200, boleta 200, G01 con datos: 200 / 200 / G01 con datos | Cliente B: pedido 404, boleta 404, PDF 404, G01 NOT_FOUND; sin datos del pedido: 404 / 404 / 404 / G01 NOT_FOUND | BD sin cambios: pedido idéntico antes y después
- Vinculación: pedido=0a0f1b20-8027-4f65-af41-5e1ec35f403a, cid=c3b628b4-bc93-4f37-baa1-9cfe7761df5f, cid=1183e8c0-3320-425a-8ac1-d52082939c3e, cid=a03c25a9-5ea1-42bd-bfda-1ec851886b75, cid=15c51792-2186-4ee4-8645-88d957c6684d

| Paso | Resultado | Detalle |
|---|---|---|
| Cliente A (dueño): pedido 200, boleta 200, G01 con datos | OK | 200 / 200 / G01 con datos |
| Cliente B: pedido 404, boleta 404, PDF 404, G01 NOT_FOUND; sin datos del pedido | OK | 404 / 404 / 404 / G01 NOT_FOUND |
| BD sin cambios | OK | pedido idéntico antes y después |

Evidencias:
- RUN02-E095 (red): `RUN02/PR11/RUN02-E095-intercambios.json` — Dueño vs. otro cliente (REST y GraphQL) [pedido=0a0f1b20-8027-4f65-af41-5e1ec35f403a]
- RUN02-E096 (sql): `RUN02/PR11/RUN02-E096-bd-antes-despues.txt` — El pedido no cambia [pedido=0a0f1b20-8027-4f65-af41-5e1ec35f403a]
- RUN02-E097 (log): `RUN02/PR11/RUN02-E097-traza-ajeno.txt` — orders/graphql responden NOT_FOUND al no ser el dueño [cid=c3b628b4-bc93-4f37-baa1-9cfe7761df5f]

## PR12 — Acceso directo a los servicios privados

- Criterio CA12: Desde un contenedor dentro de la red interna: sin credencial de servicio → 401; con credencial inventada → 401; con JWT forjado (otra clave) → 401; gRPC a orders sin credencial → UNAUTHENTICATED. Los puertos internos no se publican al equipo.
- Estado: **Aprobada**
- Esperado: Desde un contenedor dentro de la red interna: sin credencial de servicio → 401; con credencial inventada → 401; con JWT forjado (otra clave) → 401; gRPC a orders sin credencial → UNAUTHENTICATED. Los puertos internos no se publican al equipo.
- Observado: Sin credencial de servicio → 401: {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Falta credencial de servicio","huella":null,"cid":"intruso-sin-credencial"} | Credencial inventada → 401: {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Credencial de servicio inválida","huella":"ddb2a862","cid":"intruso-credencial-falsa"} | Credencial válida + JWT forjado con otra clave → 401: {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Token con clave desconocida","huella":"(credencial real, se omite)","cid":"intruso-jwt-forjado"} | gRPC StreamKitchenOrders sin credencial y con una inventada → UNAUTHENTICATED: {"destino":"orders:50051","sinCredencial":"UNAUTHENTICATED","credencialFalsa":"UNAUTHENTICATED","cids":["grpc-sin-credencial-1796770686066","grpc-credencial-falsa-1796770686066"]} | Solo frontend, gateway y simuladores publican puertos (Vault solo en 127.0.0.1): publican: fk-frontend, fk-gateway, fk-correo, fk-servipag, fk-vault
- Vinculación: cid=intruso-sin-credencial, cid=intruso-credencial-falsa, cid=intruso-jwt-forjado

| Paso | Resultado | Detalle |
|---|---|---|
| Sin credencial de servicio → 401 | OK | {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Falta credencial de servicio","huella":null,"cid":"intruso-sin-credencial"} |
| Credencial inventada → 401 | OK | {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Credencial de servicio inválida","huella":"ddb2a862","cid":"intruso-credencial-falsa"} |
| Credencial válida + JWT forjado con otra clave → 401 | OK | {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Token con clave desconocida","huella":"(credencial real, se omite)","cid":"intruso-jwt-forjado"} |
| gRPC StreamKitchenOrders sin credencial y con una inventada → UNAUTHENTICATED | OK | {"destino":"orders:50051","sinCredencial":"UNAUTHENTICATED","credencialFalsa":"UNAUTHENTICATED","cids":["grpc-sin-credencial-1796770686066","grpc-credencial-falsa-1796770686066"]} |
| Solo frontend, gateway y simuladores publican puertos (Vault solo en 127.0.0.1) | OK | publican: fk-frontend, fk-gateway, fk-correo, fk-servipag, fk-vault |

Evidencias:
- RUN02-E098 (salida): `RUN02/PR12/RUN02-E098-sondas.json` — Resultado de las sondas desde dentro de la red interna
- RUN02-E099 (salida): `RUN02/PR12/RUN02-E099-puertos-publicados.txt` — docker ps: puertos publicados por cada contenedor
- RUN02-E100 (log): `RUN02/PR12/RUN02-E100-orders-rechazos.txt` — fk-orders: [RECHAZADO] para cada intento

## PR14 — Despacho en vivo por gRPC desde la interfaz

- Criterio CA14: Con despacho.php abierto (stream R42 → gRPC), un pedido pagado aparece sin recargar (NUEVO); los cambios EN_PREPARACION → EN_CAMINO → ENTREGADO se reflejan y quedan en la BD; PAGADO → ENTREGADO directo → 409.
- Estado: **Aprobada**
- Esperado: Con despacho.php abierto (stream R42 → gRPC), un pedido pagado aparece sin recargar (NUEVO); los cambios EN_PREPARACION → EN_CAMINO → ENTREGADO se reflejan y quedan en la BD; PAGADO → ENTREGADO directo → 409.
- Observado: despacho.php conectada en vivo (R42 → gRPC StreamKitchenOrders → SSE): ● En vivo por gRPC (StreamKitchenOrders) | El pedido pagado aparece sin recargar (evento NUEVO): 3 ms después del pago; pedido 3F81B013 | Transición inválida PAGADO → ENTREGADO → 409: 409 | Botón "Tomar e imprimir orden" → EN_PREPARACION en pantalla y en la BD: pantalla true; BD EN_PREPARACION | Botón "Entregar a chofer" → EN_CAMINO en pantalla y en la BD: pantalla true; BD EN_CAMINO | Marcar entregado → sale de la cola (SALE_DE_COLA) y queda ENTREGADO: sale true; BD ENTREGADO
- Vinculación: pedido=3f81b013-c5c8-4cb9-93cc-11490e774e52

| Paso | Resultado | Detalle |
|---|---|---|
| despacho.php conectada en vivo (R42 → gRPC StreamKitchenOrders → SSE) | OK | ● En vivo por gRPC (StreamKitchenOrders) |
| El pedido pagado aparece sin recargar (evento NUEVO) | OK | 3 ms después del pago; pedido 3F81B013 |
| Transición inválida PAGADO → ENTREGADO → 409 | OK | 409 |
| Botón "Tomar e imprimir orden" → EN_PREPARACION en pantalla y en la BD | OK | pantalla true; BD EN_PREPARACION |
| Botón "Entregar a chofer" → EN_CAMINO en pantalla y en la BD | OK | pantalla true; BD EN_CAMINO |
| Marcar entregado → sale de la cola (SALE_DE_COLA) y queda ENTREGADO | OK | sale true; BD ENTREGADO |

Evidencias:
- RUN02-E101 (captura): `RUN02/PR14/RUN02-E101-01-cola-en-vivo.png` — Cola de cocina conectada en vivo
- RUN02-E102 (captura): `RUN02/PR14/RUN02-E102-02-pedido-nuevo.png` — La tarjeta del pedido nuevo llega por gRPC/SSE (aviso arriba y tarjeta en la cola) [pedido=3f81b013-c5c8-4cb9-93cc-11490e774e52]
- RUN02-E103 (captura): `RUN02/PR14/RUN02-E103-03-en_preparacion.png` — Estado EN_PREPARACION reflejado en la cola
- RUN02-E104 (captura): `RUN02/PR14/RUN02-E104-03-en_camino.png` — Estado EN_CAMINO reflejado en la cola
- RUN02-E105 (captura): `RUN02/PR14/RUN02-E105-04-entregado.png` — El pedido entregado sale de la cola
- RUN02-E106 (sql): `RUN02/PR14/RUN02-E106-bd-pedido-y-ordenes.txt` — Persistencia de estados y orden de despacho [pedido=3f81b013-c5c8-4cb9-93cc-11490e774e52]
- RUN02-E107 (log): `RUN02/PR14/RUN02-E107-orders-grpc.txt` — fk-orders: servidor gRPC (snapshot, NUEVO, CAMBIO_ESTADO, SALE_DE_COLA)
- RUN02-E108 (log): `RUN02/PR14/RUN02-E108-gateway-grpc.txt` — fk-gateway: cliente gRPC y reenvío SSE al navegador
- RUN02-E109 (red): `RUN02/PR14/RUN02-E109-red-navegador.json` — Red del navegador (R42 y R18)

## PR15 — Reporte de ventas con la venta nueva y exportación

- Criterio CA15: El reporte (R19) del período incluye el pedido pagado en la ejecución (frescura ≤ 30 s, ingesta por outbox); la pestaña muestra el reporte; PDF y Excel se descargan (R33); DESPACHO → 403; rango > 366 días → 400.
- Estado: **Aprobada**
- Esperado: El reporte (R19) del período incluye el pedido pagado en la ejecución (frescura ≤ 30 s, ingesta por outbox); la pestaña muestra el reporte; PDF y Excel se descargan (R33); DESPACHO → 403; rango > 366 días → 400.
- Observado: R19 coincide con los pedidos pagados en fk_orders (frescura de la ingesta por outbox): 200: 5 pedidos / $55410; BD 5 / $55410; 0 s de espera | Reporte sin datos personales: sin correo, RUN ni dirección | DESPACHO → 403; rango > 366 días → 400: 403 / 400 | La pantalla muestra el total del reporte: incluye $55410 | Descarga PDF (R33): reporte-ventas_2026-12-07_2026-12-09.pdf 2504 B | Descarga XLSX (R33): reporte-ventas_2026-12-07_2026-12-09.xlsx 9366 B
- Vinculación: cid=d2bc9b85-7c11-48bd-b9b9-003bf34249cc

| Paso | Resultado | Detalle |
|---|---|---|
| R19 coincide con los pedidos pagados en fk_orders (frescura de la ingesta por outbox) | OK | 200: 5 pedidos / $55410; BD 5 / $55410; 0 s de espera |
| Reporte sin datos personales | OK | sin correo, RUN ni dirección |
| DESPACHO → 403; rango > 366 días → 400 | OK | 403 / 400 |
| La pantalla muestra el total del reporte | OK | incluye $55410 |
| Descarga PDF (R33) | OK | reporte-ventas_2026-12-07_2026-12-09.pdf 2504 B |
| Descarga XLSX (R33) | OK | reporte-ventas_2026-12-07_2026-12-09.xlsx 9366 B |

Evidencias:
- RUN02-E110 (mongo): `RUN02/PR15/RUN02-E110-mongo-ventas.txt` — MongoDB fk_analytics: colecciones y documentos (ingesta desde orders)
- RUN02-E111 (sql): `RUN02/PR15/RUN02-E111-bd-pagados.txt` — Referencia en la base transaccional
- RUN02-E112 (captura): `RUN02/PR15/RUN02-E112-ui-reporte.png` — admin.php → Reporte de ventas (dueño)
- RUN02-E113 (archivo): `RUN02/PR15/RUN02-E113-reporte-ventas_2026-12-07_2026-12-09.pdf` — Reporte descargado desde la interfaz (PDF)
- RUN02-E114 (archivo): `RUN02/PR15/RUN02-E114-reporte-ventas_2026-12-07_2026-12-09.xlsx` — Reporte descargado desde la interfaz (XLSX)
- RUN02-E115 (red): `RUN02/PR15/RUN02-E115-intercambios.json` — Consultas al reporte (incluye esperas de consistencia)

## PR16 — Privilegios editables sin escalamiento

- Criterio CA16: ADMIN da y quita clientes.ver al rol DUEÑO (200, reflejado en fk_auth.rol_permisos); el DUEÑO no puede darse permisos que no tiene (403); ADMIN lista clientes con RUN enmascarado.
- Estado: **Aprobada**
- Esperado: ADMIN da y quita clientes.ver al rol DUEÑO (200, reflejado en fk_auth.rol_permisos); el DUEÑO no puede darse permisos que no tiene (403); ADMIN lista clientes con RUN enmascarado.
- Observado: Dueño sin clientes.ver → 403 y no puede dárselo (403): 403 / 403 | ADMIN se lo da → fila en fk_auth.rol_permisos; dueño ve clientes (RUN enmascarado): 200; BD 1; lista 200 (3 filas, RUN enmascarado true) | ADMIN lo quita → fila eliminada; dueño vuelve a 403: 200; BD 0; 403
- Vinculación: cid=09fbf4e4-862a-4152-83ec-e57c59c2c40d, cid=21785928-a6dc-4abf-9c3c-e66884b353b0, cid=70d5cf38-2e50-49fc-b3c9-c8d676626233

| Paso | Resultado | Detalle |
|---|---|---|
| Dueño sin clientes.ver → 403 y no puede dárselo (403) | OK | 403 / 403 |
| ADMIN se lo da → fila en fk_auth.rol_permisos; dueño ve clientes (RUN enmascarado) | OK | 200; BD 1; lista 200 (3 filas, RUN enmascarado true) |
| ADMIN lo quita → fila eliminada; dueño vuelve a 403 | OK | 200; BD 0; 403 |

Evidencias:
- RUN02-E116 (red): `RUN02/PR16/RUN02-E116-intercambios.json` — Cambios de privilegios y su efecto
- RUN02-E117 (sql): `RUN02/PR16/RUN02-E117-bd-rol-permisos.txt` — Permisos del rol DUENO al terminar (restaurados)
- RUN02-E118 (log): `RUN02/PR16/RUN02-E118-traza-escalamiento.txt` — Auth rechaza el autoescalamiento del dueño [cid=09fbf4e4-862a-4152-83ec-e57c59c2c40d]

## PR17 — Pago por depósito confirmado por el personal

- Criterio CA17: El cliente inicia un pago DEPOSITO (pendiente); un CLIENTE no puede confirmarlo (403); el ADMIN lo confirma con N° de operación (200, folio) y el pedido queda PAGADO; el mismo N° de operación otra vez → 422.
- Estado: **Aprobada**
- Esperado: El cliente inicia un pago DEPOSITO (pendiente); un CLIENTE no puede confirmarlo (403); el ADMIN lo confirma con N° de operación (200, folio) y el pedido queda PAGADO; el mismo N° de operación otra vez → 422.
- Observado: Pago DEPOSITO pendiente con instrucciones y visible para el ADMIN: 201; pendientes 1 | CLIENTE no confirma (403); ADMIN confirma (200, folio): 403 / 200 B-000006 | Pedido PAGADO en la BD; N° de operación repetido → 422: BD PAGADO; repetido 422
- Vinculación: pedido=f7c71acb-7b79-484c-a722-acc4ffea37ed, cid=73921ad4-092a-4c73-a79f-545431f90069

| Paso | Resultado | Detalle |
|---|---|---|
| Pago DEPOSITO pendiente con instrucciones y visible para el ADMIN | OK | 201; pendientes 1 |
| CLIENTE no confirma (403); ADMIN confirma (200, folio) | OK | 403 / 200 B-000006 |
| Pedido PAGADO en la BD; N° de operación repetido → 422 | OK | BD PAGADO; repetido 422 |

Evidencias:
- RUN02-E119 (red): `RUN02/PR17/RUN02-E119-intercambios.json` — Pago por depósito y confirmación [pedido=f7c71acb-7b79-484c-a722-acc4ffea37ed]
- RUN02-E120 (sql): `RUN02/PR17/RUN02-E120-bd-deposito.txt` — Persistencia del depósito confirmado [pedido=f7c71acb-7b79-484c-a722-acc4ffea37ed]
- RUN02-E121 (log): `RUN02/PR17/RUN02-E121-traza-confirmacion.txt` — Confirmación: payments aprueba y orders marca PAGADO [cid=73921ad4-092a-4c73-a79f-545431f90069]

## PR18 — Bitácora con el mismo identificador de correlación

- Criterio CA18: Una acción que cambia datos y un rechazo 403 de la ejecución aparecen en R32 y en MongoDB fk_auditoria con el mismo correlationId, ruta, estado y rol, sin datos personales (IP en hash).
- Estado: **Aprobada**
- Esperado: Una acción que cambia datos y un rechazo 403 de la ejecución aparecen en R32 y en MongoDB fk_auditoria con el mismo correlationId, ruta, estado y rol, sin datos personales (IP en hash).
- Observado: La escritura (crear pedido) está en R32 con su cid, ruta, estado y rol: R06 201 OK rol CLIENTE | El rechazo 403 está en R32 como RECHAZADO: R24 403 RECHAZADO FORBIDDEN | En MongoDB fk_auditoria con los mismos cid y sin datos personales (IP en hash): sin correo, dirección, contraseña ni cookies
- Vinculación: cid=58ccb7cb-25d2-4b66-b63d-b40b245f5857, cid=3d1d8529-7aa2-4f36-9f9a-a5df6ea798a0

| Paso | Resultado | Detalle |
|---|---|---|
| La escritura (crear pedido) está en R32 con su cid, ruta, estado y rol | OK | R06 201 OK rol CLIENTE |
| El rechazo 403 está en R32 como RECHAZADO | OK | R24 403 RECHAZADO FORBIDDEN |
| En MongoDB fk_auditoria con los mismos cid y sin datos personales (IP en hash) | OK | sin correo, dirección, contraseña ni cookies |

Evidencias:
- RUN02-E122 (mongo): `RUN02/PR18/RUN02-E122-mongo-auditoria.txt` — Documentos de fk_auditoria.eventos de esos cid [cid=58ccb7cb-25d2-4b66-b63d-b40b245f5857]
- RUN02-E123 (red): `RUN02/PR18/RUN02-E123-intercambios.json` — Consulta de la bitácora por correlationId (R32)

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
- RUN02-E124 (captura): `RUN02/PR22/RUN02-E124-escritorio-login-erroneo.png` — Login con clave errónea (escritorio) [cid=7862f7c9-3844-4f6d-b76f-f355b2d04124]
- RUN02-E125 (captura): `RUN02/PR22/RUN02-E125-escritorio-carrito-vacio.png` — Carrito vacío (escritorio)
- RUN02-E126 (captura): `RUN02/PR22/RUN02-E126-escritorio-registro-vacio.png` — Registro vacío: el navegador marca los obligatorios (escritorio)
- RUN02-E127 (captura): `RUN02/PR22/RUN02-E127-movil-login-erroneo.png` — Login con clave errónea (movil) [cid=fe475106-574c-4d8b-8b75-936f98974f26]
- RUN02-E128 (captura): `RUN02/PR22/RUN02-E128-movil-menu-abierto.png` — Menú colapsado abierto con el botón (móvil)
- RUN02-E129 (captura): `RUN02/PR22/RUN02-E129-movil-carrito-vacio.png` — Carrito vacío (movil)
- RUN02-E130 (captura): `RUN02/PR22/RUN02-E130-movil-registro-vacio.png` — Registro vacío: el navegador marca los obligatorios (movil)

## PR19 — Rotación de una credencial interna con continuidad del pago (C5)

- Criterio CA19: Rotar payments-orders-token en Vault crea una versión nueva (huella distinta); durante la gracia orders acepta la nueva y la anterior; vencida la gracia la anterior → 401 'revocada' y la nueva → 200; un ciclo continuo de compra+pago no registra fallas antes, durante ni después; ningún valor del secreto aparece en los logs recogidos.
- Estado: **Aprobada**
- Esperado: Rotar payments-orders-token en Vault crea una versión nueva (huella distinta); durante la gracia orders acepta la nueva y la anterior; vencida la gracia la anterior → 401 'revocada' y la nueva → 200; un ciclo continuo de compra+pago no registra fallas antes, durante ni después; ningún valor del secreto aparece en los logs recogidos.
- Observado: Versión nueva en el administrador de secretos (huella distinta): v2 e858ed9f → v3 66090d82 (vault) | Durante la gracia orders acepta la anterior y la nueva: anterior 200, nueva 200 | Vencida la gracia: anterior → 401 'revocada' (y queda en el log); nueva → 200: anterior 401 Credencial de servicio revocada; nueva 200; línea en log true | Ciclo continuo de compra + pago sin fallas antes, durante y después: antes: 2 OK / 0 fallas; rotacion: 0 OK / 0 fallas; gracia: 10 OK / 0 fallas; despues: 2 OK / 0 fallas | Ningún valor del secreto en logs ni en la auditoría de Vault: v1 0, v2 0 en 2867847 bytes | Auditoría de Vault: quién leyó el secreto: token-operador-fukusuke (read): 3; token-operador-fukusuke (update): 1; AppRole orders (read): 2; AppRole payments (read): 1
- Vinculación: secreto=payments-orders-token, cid=rotacion-gracia-v1, cid=rotacion-despues-v1, folio=B-000007, folio=B-000008, folio=B-000009

| Paso | Resultado | Detalle |
|---|---|---|
| Versión nueva en el administrador de secretos (huella distinta) | OK | v2 e858ed9f → v3 66090d82 (vault) |
| Durante la gracia orders acepta la anterior y la nueva | OK | anterior 200, nueva 200 |
| Vencida la gracia: anterior → 401 'revocada' (y queda en el log); nueva → 200 | OK | anterior 401 Credencial de servicio revocada; nueva 200; línea en log true |
| Ciclo continuo de compra + pago sin fallas antes, durante y después | OK | antes: 2 OK / 0 fallas; rotacion: 0 OK / 0 fallas; gracia: 10 OK / 0 fallas; despues: 2 OK / 0 fallas |
| Ningún valor del secreto en logs ni en la auditoría de Vault | OK | v1 0, v2 0 en 2867847 bytes |
| Auditoría de Vault: quién leyó el secreto | — | token-operador-fukusuke (read): 3; token-operador-fukusuke (update): 1; AppRole orders (read): 2; AppRole payments (read): 1 |

Evidencias:
- RUN02-E131 (salida): `RUN02/PR19/RUN02-E131-consola.txt` — Salida de la prueba de rotación (ciclos, rotación y sondas)
- RUN02-E132 (informe): `RUN02/PR19/RUN02-E132-rotacion.json` — Informe completo: versiones y huellas, sondas, ciclos, logs y auditoría de Vault
- RUN02-E133 (informe): `RUN02/PR19/RUN02-E133-rotacion.md` — Resumen legible de la rotación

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
- RUN02-E134 (informe): `RUN02/PR20/RUN02-E134-minimo-privilegio.json` — Resultado por servicio: Vault, /run/secrets, MySQL, MongoDB y red
- RUN02-E135 (informe): `RUN02/PR20/RUN02-E135-minimo-privilegio.md` — Tablas de mínimo privilegio

## PR21 — Sin secretos en el repositorio, su historial ni los logs

- Criterio CA21: Ningún valor de secrets/ (ni versiones anteriores rotadas) ni patrones de claves privadas/API keys aparecen en los archivos versionados, en todo el historial git, en las imágenes construidas ni en los logs de los contenedores y de la ejecución.
- Estado: **Aprobada**
- Esperado: Ningún valor de secrets/ (ni versiones anteriores rotadas) ni patrones de claves privadas/API keys aparecen en los archivos versionados, en todo el historial git, en las imágenes construidas ni en los logs de los contenedores y de la ejecución.
- Observado: archivos versionados: 281; hallazgos 0 | historial git (git log -p --all): 127 commits, 76805102 bytes; hallazgos 0 | logs de 16 contenedores + auditoría de Vault: 4619313 bytes; hallazgos 0 | contenido de la imagen (dentro de fk-orders, sin node_modules): /app; hallazgos 0 | carpeta evidencias: 271 archivos; hallazgos 0 | carpeta tests\resultados: 41 archivos; hallazgos 0 | Valores buscados: 66 valores de 66 referencias + 5 patrones
- Vinculación: —

| Paso | Resultado | Detalle |
|---|---|---|
| archivos versionados | OK | 281; hallazgos 0 |
| historial git (git log -p --all) | OK | 127 commits, 76805102 bytes; hallazgos 0 |
| logs de 16 contenedores + auditoría de Vault | OK | 4619313 bytes; hallazgos 0 |
| contenido de la imagen (dentro de fk-orders, sin node_modules) | OK | /app; hallazgos 0 |
| carpeta evidencias | OK | 271 archivos; hallazgos 0 |
| carpeta tests\resultados | OK | 41 archivos; hallazgos 0 |
| Valores buscados | — | 66 valores de 66 referencias + 5 patrones |

Evidencias:
- RUN02-E136 (informe): `RUN02/PR21/RUN02-E136-escaneo-secretos.json` — Hallazgos por fuente (sin valores)
- RUN02-E137 (informe): `RUN02/PR21/RUN02-E137-escaneo-secretos.md` — Resumen del escaneo
