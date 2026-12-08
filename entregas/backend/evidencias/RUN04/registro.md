# Registro de ejecución RUN04

| Campo | Valor |
|---|---|
| Ejecución | RUN04 |
| Versión (commit) | 10c6689 (rama final) |
| Protocolo | PROTO-1.1 |
| Inicio | 08-12-2026, 8:08:02 p. m. (America/Santiago) |
| Fin | 08-12-2026, 8:12:07 p. m. |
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
- Vinculación: cid=07812336-9e86-44c8-bd58-8f8c185c2eff, cid=dded14c8-771a-4433-83b2-096d2ad4a13a

| Paso | Resultado | Detalle |
|---|---|---|
| escritorio: tarjetas UI = productos R01 = filas BD | OK | UI 11; R01 11 (status 200, inventory); BD 11 |
| movil: tarjetas UI = productos R01 = filas BD | OK | UI 11; R01 11 (status 200, inventory (caché)); BD 11 |

Evidencias:
- RUN04-E001 (sql): `RUN04/PR01/RUN04-E001-bd-productos-disponibles.txt` — Persistencia: productos con disponible=1 en fk_inventory
- RUN04-E002 (captura): `RUN04/PR01/RUN04-E002-ui-carta-escritorio.png` — menu.php en escritorio (1366×768)
- RUN04-E003 (red): `RUN04/PR01/RUN04-E003-red-r01-escritorio.json` — Respuesta de R01 vista por el navegador (escritorio) [cid=07812336-9e86-44c8-bd58-8f8c185c2eff]
- RUN04-E004 (log): `RUN04/PR01/RUN04-E004-traza-r01-escritorio.txt` — Logs gateway → inventory del cid 07812336 (puede venir de la caché del gateway) [cid=07812336-9e86-44c8-bd58-8f8c185c2eff]
- RUN04-E005 (captura): `RUN04/PR01/RUN04-E005-ui-carta-movil.png` — menu.php en movil (390×844)
- RUN04-E006 (red): `RUN04/PR01/RUN04-E006-red-r01-movil.json` — Respuesta de R01 vista por el navegador (movil) [cid=dded14c8-771a-4433-83b2-096d2ad4a13a]
- RUN04-E007 (log): `RUN04/PR01/RUN04-E007-traza-r01-movil.txt` — Logs gateway → inventory del cid dded14c8 (puede venir de la caché del gateway) [cid=dded14c8-771a-4433-83b2-096d2ad4a13a]

## PR02 — Carta con inventory detenido y recuperación

- Criterio CA02: Con inventory detenido, R01 responde 503 sin productos y la pantalla muestra 'No pudimos cargar la carta' (no una carta vacía ni datos locales); al reiniciar inventory la misma pantalla vuelve a mostrar la carta.
- Estado: **Aprobada**
- Esperado: Con inventory detenido, R01 responde 503 sin productos y la pantalla muestra 'No pudimos cargar la carta' (no una carta vacía ni datos locales); al reiniciar inventory la misma pantalla vuelve a mostrar la carta.
- Observado: docker stop fk-inventory: unhealthy | R01 con inventory detenido (caché del gateway vencida): 503 SERVICE_UNAVAILABLE (esperas de caché: 12) | escritorio: la pantalla avisa el error y no muestra productos: No pudimos cargar la carta en este momento. Intenta nuevamente en unos segundos. Reintenta | movil: la pantalla avisa el error y no muestra productos: No pudimos cargar la carta en este momento. Intenta nuevamente en unos segundos. Reintenta | docker start fk-inventory y salud: healthy | escritorio: la carta vuelve a cargarse: R01 200 cid=89d2f490 | movil: la carta vuelve a cargarse: R01 200 cid=6decb0e2
- Vinculación: cid=b5d1a117-6cfb-48ac-8e13-2b27e249eb0c

| Paso | Resultado | Detalle |
|---|---|---|
| docker stop fk-inventory | OK | unhealthy |
| R01 con inventory detenido (caché del gateway vencida) | OK | 503 SERVICE_UNAVAILABLE (esperas de caché: 12) |
| escritorio: la pantalla avisa el error y no muestra productos | OK | No pudimos cargar la carta en este momento. Intenta nuevamente en unos segundos. Reintenta |
| movil: la pantalla avisa el error y no muestra productos | OK | No pudimos cargar la carta en este momento. Intenta nuevamente en unos segundos. Reintenta |
| docker start fk-inventory y salud | OK | healthy |
| escritorio: la carta vuelve a cargarse | OK | R01 200 cid=89d2f490 |
| movil: la carta vuelve a cargarse | OK | R01 200 cid=6decb0e2 |

Evidencias:
- RUN04-E008 (red): `RUN04/PR02/RUN04-E008-r01-inventory-detenido.json` — R01 durante la caída de inventory [cid=b5d1a117-6cfb-48ac-8e13-2b27e249eb0c]
- RUN04-E009 (captura): `RUN04/PR02/RUN04-E009-ui-carta-sin-inventory-escritorio.png` — menu.php con inventory detenido (escritorio)
- RUN04-E010 (captura): `RUN04/PR02/RUN04-E010-ui-carta-sin-inventory-movil.png` — menu.php con inventory detenido (movil)
- RUN04-E011 (log): `RUN04/PR02/RUN04-E011-traza-caida.txt` — Log del gateway: inventory no respondió [cid=b5d1a117-6cfb-48ac-8e13-2b27e249eb0c]
- RUN04-E012 (captura): `RUN04/PR02/RUN04-E012-ui-carta-recuperada-escritorio.png` — menu.php después de reiniciar inventory (escritorio)
- RUN04-E013 (captura): `RUN04/PR02/RUN04-E013-ui-carta-recuperada-movil.png` — menu.php después de reiniciar inventory (movil)

## PR03 — Producto deshabilitado por el ADMIN desaparece de la carta

- Criterio CA03: Tras PUT R16 con disponible=false (ADMIN, 200), el producto no aparece en R01 ni en la BD como disponible; un CLIENTE que intenta lo mismo recibe 403 y el precio no cambia.
- Estado: **Aprobada**
- Esperado: Tras PUT R16 con disponible=false (ADMIN, 200), el producto no aparece en R01 ni en la BD como disponible; un CLIENTE que intenta lo mismo recibe 403 y el precio no cambia.
- Observado: CLIENTE intenta cambiar el producto: 403 | ADMIN deshabilita (R16): 200 | No aparece en R01 (cliente con sesión y visitante sin caché): cliente: oculto; visitante: oculto (X-Cache MISS) | Pedido con el producto deshabilitado se rechaza: 409 PRODUCTO_NO_DISPONIBLE | Restauración: ADMIN lo vuelve a habilitar: 200 | Estado restaurado (disponible=1 y visible): disponible=1; visible true
- Vinculación: producto=1801b02f-72f9-49ef-acf6-c79056a33362, cid=e54ff61a-381b-4307-9d51-512999db79ac, cid=80a89462-4414-40f8-a410-01156c5083d6

| Paso | Resultado | Detalle |
|---|---|---|
| CLIENTE intenta cambiar el producto | OK | 403 |
| ADMIN deshabilita (R16) | OK | 200 |
| No aparece en R01 (cliente con sesión y visitante sin caché) | OK | cliente: oculto; visitante: oculto (X-Cache MISS) |
| Pedido con el producto deshabilitado se rechaza | OK | 409 PRODUCTO_NO_DISPONIBLE |
| Restauración: ADMIN lo vuelve a habilitar | OK | 200 |
| Estado restaurado (disponible=1 y visible) | OK | disponible=1; visible true |

Evidencias:
- RUN04-E014 (red): `RUN04/PR03/RUN04-E014-intercambios.json` — Solicitudes y respuestas de la prueba (ADMIN, CLIENTE, visitante) [producto=1801b02f-72f9-49ef-acf6-c79056a33362]
- RUN04-E015 (sql): `RUN04/PR03/RUN04-E015-bd-antes-durante-despues.txt` — fk_inventory.productos antes, durante y después [producto=1801b02f-72f9-49ef-acf6-c79056a33362]
- RUN04-E016 (log): `RUN04/PR03/RUN04-E016-traza-r16.txt` — Gateway → auth (permiso productos.administrar) → inventory UPDATE [cid=e54ff61a-381b-4307-9d51-512999db79ac]
- RUN04-E017 (log): `RUN04/PR03/RUN04-E017-traza-rechazo-cliente.txt` — Rechazo 403 del CLIENTE (inventory no recibe la solicitud) [cid=80a89462-4414-40f8-a410-01156c5083d6]

## PR13 — Registro con verificación de correo desde la interfaz

- Criterio CA13: El registro desde registro.php crea la cuenta sin verificar (login → 403), llega el correo con enlace a la bandeja, el enlace activa la cuenta (200, reutilizado → 410) y el login funciona; el RUN duplicado → 409; el RUN inválido muestra el mensaje de validación en escritorio y móvil.
- Estado: **Aprobada**
- Esperado: El registro desde registro.php crea la cuenta sin verificar (login → 403), llega el correo con enlace a la bandeja, el enlace activa la cuenta (200, reutilizado → 410) y el login funciona; el RUN duplicado → 409; el RUN inválido muestra el mensaje de validación en escritorio y móvil.
- Observado: escritorio: RUN inválido → mensaje en pantalla: Datos de registro inválidos (run) | escritorio: registro 201 → login sin verificar 403 → enlace OK → reutilizado 410 → login OK; RUN duplicado 409; BD verificada y RUN cifrado: 201; 403; 410; login true; dup 409; email_verificado=1; RUN en claro: 0 | movil: RUN inválido → mensaje en pantalla: Datos de registro inválidos (run) | movil: registro 201 → login sin verificar 403 → enlace OK → reutilizado 410 → login OK; RUN duplicado 409; BD verificada y RUN cifrado: 201; 403; 410; login true; dup 409; email_verificado=1; RUN en claro: 0
- Vinculación: cid=aed1dc3f-06fd-44c9-9b66-d1e203e97b94, cid=bdc0a1ac-5b9b-4f05-b943-d9b32e494fc8

| Paso | Resultado | Detalle |
|---|---|---|
| escritorio: RUN inválido → mensaje en pantalla | OK | Datos de registro inválidos (run) |
| escritorio: registro 201 → login sin verificar 403 → enlace OK → reutilizado 410 → login OK; RUN duplicado 409; BD verificada y RUN cifrado | OK | 201; 403; 410; login true; dup 409; email_verificado=1; RUN en claro: 0 |
| movil: RUN inválido → mensaje en pantalla | OK | Datos de registro inválidos (run) |
| movil: registro 201 → login sin verificar 403 → enlace OK → reutilizado 410 → login OK; RUN duplicado 409; BD verificada y RUN cifrado | OK | 201; 403; 410; login true; dup 409; email_verificado=1; RUN en claro: 0 |

Evidencias:
- RUN04-E018 (captura): `RUN04/PR13/RUN04-E018-escritorio-01-run-invalido.png` — RUN inválido: mensaje del servidor en registro.php (escritorio)
- RUN04-E019 (captura): `RUN04/PR13/RUN04-E019-escritorio-02-registro-enviado.png` — Registro aceptado: correo de verificación enviado (escritorio)
- RUN04-E020 (correo): `RUN04/PR13/RUN04-E020-escritorio-03-correo.json` — Correo de verificación en la bandeja (escritorio)
- RUN04-E021 (captura): `RUN04/PR13/RUN04-E021-escritorio-04-correo-confirmado.png` — Enlace abierto: cuenta activada (escritorio)
- RUN04-E022 (captura): `RUN04/PR13/RUN04-E022-escritorio-05-login.png` — Login con el nombre de usuario (escritorio)
- RUN04-E023 (sql): `RUN04/PR13/RUN04-E023-escritorio-bd-cliente.txt` — Persistencia del cliente (RUN cifrado) y de la cuenta verificada (escritorio) [email=e3.run04.escritorio.71360431@example.com]
- RUN04-E024 (red): `RUN04/PR13/RUN04-E024-escritorio-red.json` — Red del navegador y llamadas de verificación (escritorio)
- RUN04-E025 (log): `RUN04/PR13/RUN04-E025-escritorio-traza-registro.txt` — Registro: gateway → clients → auth (cuenta) → correo (escritorio) [cid=aed1dc3f-06fd-44c9-9b66-d1e203e97b94]
- RUN04-E026 (captura): `RUN04/PR13/RUN04-E026-movil-01-run-invalido.png` — RUN inválido: mensaje del servidor en registro.php (movil)
- RUN04-E027 (captura): `RUN04/PR13/RUN04-E027-movil-02-registro-enviado.png` — Registro aceptado: correo de verificación enviado (movil)
- RUN04-E028 (correo): `RUN04/PR13/RUN04-E028-movil-03-correo.json` — Correo de verificación en la bandeja (movil)
- RUN04-E029 (captura): `RUN04/PR13/RUN04-E029-movil-04-correo-confirmado.png` — Enlace abierto: cuenta activada (movil)
- RUN04-E030 (captura): `RUN04/PR13/RUN04-E030-movil-05-login.png` — Login con el nombre de usuario (movil)
- RUN04-E031 (sql): `RUN04/PR13/RUN04-E031-movil-bd-cliente.txt` — Persistencia del cliente (RUN cifrado) y de la cuenta verificada (movil) [email=e3.run04.movil.71365634@example.com]
- RUN04-E032 (red): `RUN04/PR13/RUN04-E032-movil-red.json` — Red del navegador y llamadas de verificación (movil)
- RUN04-E033 (log): `RUN04/PR13/RUN04-E033-movil-traza-registro.txt` — Registro: gateway → clients → auth (cuenta) → correo (movil) [cid=bdc0a1ac-5b9b-4f05-b943-d9b32e494fc8]

## PR04 — Compra completa desde el frontend: pedido, anulación con motivo, pago Servipag y boleta

- Criterio CA04: Desde la interfaz: el pedido se crea en el servidor con el total calculado por orders; la anulación guarda el motivo; el pago Servipag deja el pedido PAGADO, el pago APROBADO y una boleta con folio; la boleta (G01) muestra el mismo folio y total; tras recargar y en una sesión nueva se ve igual; PDF descargado. Escritorio y móvil.
- Estado: **Aprobada**
- Esperado: Desde la interfaz: el pedido se crea en el servidor con el total calculado por orders; la anulación guarda el motivo; el pago Servipag deja el pedido PAGADO, el pago APROBADO y una boleta con folio; la boleta (G01) muestra el mismo folio y total; tras recargar y en una sesión nueva se ve igual; PDF descargado. Escritorio y móvil.
- Observado: escritorio: PAGADO, folio B-000001, total $11.980 | movil: PAGADO, folio B-000002, total $11.980
- Vinculación: pedido=587dbf26-4e42-4c85-b33d-8a889508f702, pago=89b1572d-74ba-4937-ab86-54dfa3addb1d, folio=B-000001, cid=14eb43e9-72f6-44a5-be36-e3c05e91b0c9, cid=bb2311a3-617b-40c6-89b4-4d63890a04a9, cid=3cc22e30-efb5-4227-a3b6-bb1a56c67b72, pedido=666a0596-4f44-46ca-bdce-64099d188a75, pago=fa23be48-de60-42db-a893-3d9a288c334b, folio=B-000002, cid=91e5e238-8734-47fa-a8aa-c4e5dd0777df, cid=245b8cc5-2217-48c8-bb86-18c224c344cc, cid=836cd746-0ff3-491f-9267-63363af53bad

| Paso | Resultado | Detalle |
|---|---|---|
| escritorio: login del cliente en registro.php | OK | /menu.php |
| escritorio: interfaz (folio igual tras recargar y en sesión nueva; PDF) | OK | folio B-000001 / recarga B-000001 / sesión nueva B-000001; PDF boleta-B-000001.pdf 2392 B |
| escritorio: API autorizada (R09, R13) | OK | pedido 200 PAGADO; boleta 200 B-000001 |
| escritorio: BD (pedidos, detalles, pagos, boletas) | OK | pedido PAGADO total 11980 (UI carrito $11.980, UI boleta $11.980); pago APROBADO; boleta B-000001; motivo "Me equivoqué de bebida" |
| escritorio: correo con la boleta (RF8) | OK | asunto "Boleta B-000001 — Fukusuke Sushi-Delivery" |
| escritorio: errores de consola del navegador | — | ninguno |
| movil: login del cliente en registro.php | OK | /menu.php |
| movil: interfaz (folio igual tras recargar y en sesión nueva; PDF) | OK | folio B-000002 / recarga B-000002 / sesión nueva B-000002; PDF boleta-B-000002.pdf 2390 B |
| movil: API autorizada (R09, R13) | OK | pedido 200 PAGADO; boleta 200 B-000002 |
| movil: BD (pedidos, detalles, pagos, boletas) | OK | pedido PAGADO total 11980 (UI carrito $11.980, UI boleta $11.980); pago APROBADO; boleta B-000002; motivo "Me equivoqué de bebida" |
| movil: correo con la boleta (RF8) | OK | asunto "Boleta B-000002 — Fukusuke Sushi-Delivery" |
| movil: errores de consola del navegador | — | ninguno |

Evidencias:
- RUN04-E034 (captura): `RUN04/PR04/RUN04-E034-escritorio-01-carrito-borrador.png` — Carrito (borrador local) antes de crear el pedido (escritorio)
- RUN04-E035 (captura): `RUN04/PR04/RUN04-E035-escritorio-02-pedido-servidor.png` — Pedido creado en el servidor (S06): total calculado por orders (escritorio)
- RUN04-E036 (captura): `RUN04/PR04/RUN04-E036-escritorio-03-anulacion-motivo.png` — Anulación de la bebida con motivo (S08, RF3) (escritorio)
- RUN04-E037 (captura): `RUN04/PR04/RUN04-E037-escritorio-04-pago.png` — pago.php: total entregado por el backend y método Servipag (escritorio)
- RUN04-E038 (captura): `RUN04/PR04/RUN04-E038-escritorio-05-servipag-sandbox.png` — Simulador de Servipag (doble de prueba del proveedor) (escritorio)
- RUN04-E039 (captura): `RUN04/PR04/RUN04-E039-escritorio-06-boleta.png` — boleta.php (G01 por GraphQL + S13): pago confirmado y folio (escritorio)
- RUN04-E040 (archivo): `RUN04/PR04/RUN04-E040-escritorio-boleta-B-000001.pdf` — Boleta descargada en PDF desde boleta.php (S32/R34) (escritorio) [folio=B-000001]
- RUN04-E041 (captura): `RUN04/PR04/RUN04-E041-escritorio-07-boleta-nueva-sesion.png` — La misma boleta en una sesión nueva (escritorio) [folio=B-000001]
- RUN04-E042 (red): `RUN04/PR04/RUN04-E042-escritorio-red-navegador.json` — Red del navegador hacia el API Gateway (método, ruta, estado, X-Correlation-Id) (escritorio)
- RUN04-E043 (red): `RUN04/PR04/RUN04-E043-escritorio-consulta-posterior.json` — Consulta posterior autorizada del pedido y la boleta (escritorio) [pedido=587dbf26-4e42-4c85-b33d-8a889508f702]
- RUN04-E044 (sql): `RUN04/PR04/RUN04-E044-escritorio-bd-pedido-pago-boleta.txt` — Persistencia del pedido, detalle, pago y boleta (escritorio) [pedido=587dbf26-4e42-4c85-b33d-8a889508f702]
- RUN04-E045 (log): `RUN04/PR04/RUN04-E045-escritorio-traza-crear-pedido.txt` — Crear pedido: gateway → auth → orders → clients/inventory → BD (escritorio) [cid=14eb43e9-72f6-44a5-be36-e3c05e91b0c9]
- RUN04-E046 (log): `RUN04/PR04/RUN04-E046-escritorio-traza-anulacion.txt` — Anulación con motivo (escritorio) [cid=62b6d5bc-64a2-4f3f-a67c-bf577f403179]
- RUN04-E047 (log): `RUN04/PR04/RUN04-E047-escritorio-traza-iniciar-pago.txt` — Iniciar pago: payments obtiene el monto desde orders (escritorio) [cid=bb2311a3-617b-40c6-89b4-4d63890a04a9]
- RUN04-E048 (log): `RUN04/PR04/RUN04-E048-escritorio-traza-boleta-graphql.txt` — Boleta G01: agregación orders + inventory + payments (escritorio) [cid=3cc22e30-efb5-4227-a3b6-bb1a56c67b72]
- RUN04-E049 (log): `RUN04/PR04/RUN04-E049-escritorio-aviso-servipag.txt` — Aviso firmado de Servipag → gateway → payments → orders (escritorio) [pago=89b1572d-74ba-4937-ab86-54dfa3addb1d]
- RUN04-E050 (correo): `RUN04/PR04/RUN04-E050-escritorio-correo-boleta.json` — Boleta enviada por correo (bandeja del simulador) (escritorio) [folio=B-000001]
- RUN04-E051 (captura): `RUN04/PR04/RUN04-E051-movil-01-carrito-borrador.png` — Carrito (borrador local) antes de crear el pedido (movil)
- RUN04-E052 (captura): `RUN04/PR04/RUN04-E052-movil-02-pedido-servidor.png` — Pedido creado en el servidor (S06): total calculado por orders (movil)
- RUN04-E053 (captura): `RUN04/PR04/RUN04-E053-movil-03-anulacion-motivo.png` — Anulación de la bebida con motivo (S08, RF3) (movil)
- RUN04-E054 (captura): `RUN04/PR04/RUN04-E054-movil-04-pago.png` — pago.php: total entregado por el backend y método Servipag (movil)
- RUN04-E055 (captura): `RUN04/PR04/RUN04-E055-movil-05-servipag-sandbox.png` — Simulador de Servipag (doble de prueba del proveedor) (movil)
- RUN04-E056 (captura): `RUN04/PR04/RUN04-E056-movil-06-boleta.png` — boleta.php (G01 por GraphQL + S13): pago confirmado y folio (movil)
- RUN04-E057 (archivo): `RUN04/PR04/RUN04-E057-movil-boleta-B-000002.pdf` — Boleta descargada en PDF desde boleta.php (S32/R34) (movil) [folio=B-000002]
- RUN04-E058 (captura): `RUN04/PR04/RUN04-E058-movil-07-boleta-nueva-sesion.png` — La misma boleta en una sesión nueva (movil) [folio=B-000002]
- RUN04-E059 (red): `RUN04/PR04/RUN04-E059-movil-red-navegador.json` — Red del navegador hacia el API Gateway (método, ruta, estado, X-Correlation-Id) (movil)
- RUN04-E060 (red): `RUN04/PR04/RUN04-E060-movil-consulta-posterior.json` — Consulta posterior autorizada del pedido y la boleta (movil) [pedido=666a0596-4f44-46ca-bdce-64099d188a75]
- RUN04-E061 (sql): `RUN04/PR04/RUN04-E061-movil-bd-pedido-pago-boleta.txt` — Persistencia del pedido, detalle, pago y boleta (movil) [pedido=666a0596-4f44-46ca-bdce-64099d188a75]
- RUN04-E062 (log): `RUN04/PR04/RUN04-E062-movil-traza-crear-pedido.txt` — Crear pedido: gateway → auth → orders → clients/inventory → BD (movil) [cid=91e5e238-8734-47fa-a8aa-c4e5dd0777df]
- RUN04-E063 (log): `RUN04/PR04/RUN04-E063-movil-traza-anulacion.txt` — Anulación con motivo (movil) [cid=2be1e3e4-1f7e-472a-8e84-2c93c6ec5ed3]
- RUN04-E064 (log): `RUN04/PR04/RUN04-E064-movil-traza-iniciar-pago.txt` — Iniciar pago: payments obtiene el monto desde orders (movil) [cid=245b8cc5-2217-48c8-bb86-18c224c344cc]
- RUN04-E065 (log): `RUN04/PR04/RUN04-E065-movil-traza-boleta-graphql.txt` — Boleta G01: agregación orders + inventory + payments (movil) [cid=836cd746-0ff3-491f-9267-63363af53bad]
- RUN04-E066 (log): `RUN04/PR04/RUN04-E066-movil-aviso-servipag.txt` — Aviso firmado de Servipag → gateway → payments → orders (movil) [pago=fa23be48-de60-42db-a893-3d9a288c334b]
- RUN04-E067 (correo): `RUN04/PR04/RUN04-E067-movil-correo-boleta.json` — Boleta enviada por correo (bandeja del simulador) (movil) [folio=B-000002]

## PR05 — Reintentos sin efectos duplicados (pedido, pago y aviso)

- Criterio CA05: El mismo POST R06 con la misma Idempotency-Key devuelve el mismo pedidoId (Idempotent-Replayed) y la BD tiene 1 pedido; la misma clave con otro contenido → 409; sin clave → 400; un segundo POST R10 devuelve el mismo pago; el aviso Servipag repetido no crea otra boleta.
- Estado: **Aprobada**
- Esperado: El mismo POST R06 con la misma Idempotency-Key devuelve el mismo pedidoId (Idempotent-Replayed) y la BD tiene 1 pedido; la misma clave con otro contenido → 409; sin clave → 400; un segundo POST R10 devuelve el mismo pago; el aviso Servipag repetido no crea otra boleta.
- Observado: Pedido: misma clave → mismo pedidoId (Idempotent-Replayed): 201 / 200 replayed | BD: un solo pedido nuevo: pedidos 2 → 3 | Misma clave con otro contenido → 409; sin clave → 400: 409 IDEMPOTENCY_CONFLICT / 400 | Pago: reintento con la misma clave → mismo pagoId; 1 fila: 201/201; pagos del pedido 1 | Aviso aprobado y reenviado → 200 sin segunda boleta: aviso 200; reenvío 200; boletas 1
- Vinculación: pedido=f6d9be69-8c96-4c38-8c3c-a142208730fc, pago=e04d5344-ce83-482a-8daa-e3b672f32dc1, cid=f22c87f9-0bdd-4a9a-988f-4d452d2cc05b, cid=307242d9-6e81-4d88-af7a-cbc483b6c0a9

| Paso | Resultado | Detalle |
|---|---|---|
| Pedido: misma clave → mismo pedidoId (Idempotent-Replayed) | OK | 201 / 200 replayed |
| BD: un solo pedido nuevo | OK | pedidos 2 → 3 |
| Misma clave con otro contenido → 409; sin clave → 400 | OK | 409 IDEMPOTENCY_CONFLICT / 400 |
| Pago: reintento con la misma clave → mismo pagoId; 1 fila | OK | 201/201; pagos del pedido 1 |
| Aviso aprobado y reenviado → 200 sin segunda boleta | OK | aviso 200; reenvío 200; boletas 1 |

Evidencias:
- RUN04-E068 (red): `RUN04/PR05/RUN04-E068-intercambios.json` — Solicitudes y respuestas (pedido, pago, aviso) [pedido=f6d9be69-8c96-4c38-8c3c-a142208730fc]
- RUN04-E069 (sql): `RUN04/PR05/RUN04-E069-bd-conteos.txt` — Persistencia: 1 pedido con la clave, 1 pago, 1 boleta [pedido=f6d9be69-8c96-4c38-8c3c-a142208730fc]
- RUN04-E070 (log): `RUN04/PR05/RUN04-E070-traza-reintento-pedido.txt` — Reintento: orders responde el pedido previo [cid=f22c87f9-0bdd-4a9a-988f-4d452d2cc05b]
- RUN04-E071 (log): `RUN04/PR05/RUN04-E071-traza-aviso-duplicado.txt` — Aviso repetido sin efectos [cid=307242d9-6e81-4d88-af7a-cbc483b6c0a9]

## PR06 — Validaciones y datos alterados se rechazan sin efectos

- Criterio CA06: Cantidad 0 o 21 (máximo 20) → 400; producto inexistente → 409 PRODUCTO_NO_DISPONIBLE; el precio enviado por el navegador se ignora (total = precio oficial); aviso sin firma → 401; aviso firmado con monto distinto → 409; el pedido sigue PENDIENTE_PAGO y no hay boleta.
- Estado: **Aprobada**
- Esperado: Cantidad 0 o 21 (máximo 20) → 400; producto inexistente → 409 PRODUCTO_NO_DISPONIBLE; el precio enviado por el navegador se ignora (total = precio oficial); aviso sin firma → 401; aviso firmado con monto distinto → 409; el pedido sigue PENDIENTE_PAGO y no hay boleta.
- Observado: Cantidad 0 → 400; 21 → 400; producto inexistente → 409; sin filas nuevas: 400 / 400 / 409 PRODUCTO_NO_DISPONIBLE; pedidos 3 → 3 | Precio y total enviados por el navegador se ignoran: 201; total 13470 (esperado 13470; enviado 3) | El monto del pago lo obtiene payments desde orders (monto enviado = 1 se ignora): 201; monto en BD 13470 | Aviso sin firma → 401; aviso firmado con monto alterado → 409; pedido PENDIENTE_PAGO y sin boleta: 401 / 409 MONTO_DISTINTO; pedido PENDIENTE_PAGO; boletas 0
- Vinculación: pedido=13589986-e595-4973-b27b-33867ee1df3f, cid=4817aa81-62ad-4945-87cb-9be8385ed988, cid=fdd03781-1d7c-450d-b252-6703f8d67a79

| Paso | Resultado | Detalle |
|---|---|---|
| Cantidad 0 → 400; 21 → 400; producto inexistente → 409; sin filas nuevas | OK | 400 / 400 / 409 PRODUCTO_NO_DISPONIBLE; pedidos 3 → 3 |
| Precio y total enviados por el navegador se ignoran | OK | 201; total 13470 (esperado 13470; enviado 3) |
| El monto del pago lo obtiene payments desde orders (monto enviado = 1 se ignora) | OK | 201; monto en BD 13470 |
| Aviso sin firma → 401; aviso firmado con monto alterado → 409; pedido PENDIENTE_PAGO y sin boleta | OK | 401 / 409 MONTO_DISTINTO; pedido PENDIENTE_PAGO; boletas 0 |

Evidencias:
- RUN04-E072 (red): `RUN04/PR06/RUN04-E072-intercambios.json` — Solicitudes inválidas y avisos alterados con sus respuestas [pedido=13589986-e595-4973-b27b-33867ee1df3f]
- RUN04-E073 (sql): `RUN04/PR06/RUN04-E073-bd-pedido-alterado.txt` — El pedido sigue PENDIENTE_PAGO, pago PENDIENTE y sin boleta [pedido=13589986-e595-4973-b27b-33867ee1df3f]
- RUN04-E074 (log): `RUN04/PR06/RUN04-E074-traza-monto-alterado.txt` — payments rechaza el aviso con monto distinto (MONTO_DISTINTO) [cid=4817aa81-62ad-4945-87cb-9be8385ed988]

## PR07 — Pago con orders detenido y recuperación

- Criterio CA07: Con orders detenido, iniciar el pago responde 503 y la pantalla de pago muestra un mensaje comprensible para el cliente, sin nombres de servicios, hosts ni puertos internos; no se crea fila en fk_payments.pagos; al reiniciar orders el mismo pedido se paga y queda PAGADO.
- Estado: **Aprobada**
- Esperado: Con orders detenido, iniciar el pago responde 503 y la pantalla de pago muestra un mensaje comprensible para el cliente, sin nombres de servicios, hosts ni puertos internos; no se crea fila en fk_payments.pagos; al reiniciar orders el mismo pedido se paga y queda PAGADO.
- Observado: docker stop fk-orders con pago.php abierto: unhealthy | POST R10 → 503; sin fila en fk_payments.pagos: 503; pagos 0 | Mensaje comprensible para el cliente y sin detalles internos: "No pudimos completar la operación en este momento. Intenta nuevamente en unos segundos." | docker start fk-orders y salud: healthy | Reintento desde la misma pantalla → pago aprobado y pedido PAGADO: sello Pago confirmado; BD PAGADO
- Vinculación: pedido=c1934660-485d-4991-acbf-0473071879a9, cid=15c638e1-e2b6-4559-8814-e04e199f5977

| Paso | Resultado | Detalle |
|---|---|---|
| docker stop fk-orders con pago.php abierto | OK | unhealthy |
| POST R10 → 503; sin fila en fk_payments.pagos | OK | 503; pagos 0 |
| Mensaje comprensible para el cliente y sin detalles internos | OK | "No pudimos completar la operación en este momento. Intenta nuevamente en unos segundos." |
| docker start fk-orders y salud | OK | healthy |
| Reintento desde la misma pantalla → pago aprobado y pedido PAGADO | OK | sello Pago confirmado; BD PAGADO |

Evidencias:
- RUN04-E075 (captura): `RUN04/PR07/RUN04-E075-escritorio-mensaje-orders-detenido.png` — pago.php muestra el error con orders detenido
- RUN04-E076 (log): `RUN04/PR07/RUN04-E076-traza-pago-sin-orders.txt` — payments no puede obtener el monto desde orders → 503 [cid=15c638e1-e2b6-4559-8814-e04e199f5977]
- RUN04-E077 (sql): `RUN04/PR07/RUN04-E077-bd-sin-pago.txt` — Sin efecto en pagos mientras orders no está [pedido=c1934660-485d-4991-acbf-0473071879a9]
- RUN04-E078 (captura): `RUN04/PR07/RUN04-E078-escritorio-boleta-tras-recuperar.png` — El mismo pedido se paga después de reiniciar orders
- RUN04-E079 (sql): `RUN04/PR07/RUN04-E079-bd-despues.txt` — Pedido y pago después de la recuperación [pedido=c1934660-485d-4991-acbf-0473071879a9]
- RUN04-E080 (red): `RUN04/PR07/RUN04-E080-escritorio-red-navegador.json` — Red del navegador durante la prueba

## PR08 — GraphQL: agregación real, permisos, fallo parcial y límite

- Criterio CA08: G01 devuelve pedido (orders) + productos (inventory) + pago/boleta (payments) coherentes con la BD; con inventory detenido responde con producto null y error INVENTORY_UNAVAILABLE (no como dato completo); una consulta libre o distinta de la registrada → 400 OPERATION_NOT_ALLOWED; G02 con first sobre el límite configurado (50) → error BAD_REQUEST sin datos; G02 con CLIENTE → 403; pedido ajeno → NOT_FOUND.
- Estado: **Aprobada**
- Esperado: G01 devuelve pedido (orders) + productos (inventory) + pago/boleta (payments) coherentes con la BD; con inventory detenido responde con producto null y error INVENTORY_UNAVAILABLE (no como dato completo); una consulta libre o distinta de la registrada → 400 OPERATION_NOT_ALLOWED; G02 con first sobre el límite configurado (50) → error BAD_REQUEST sin datos; G02 con CLIENTE → 403; pedido ajeno → NOT_FOUND.
- Observado: G01 agrega orders (estado/total) + inventory (productos) + payments (folio), igual a la BD: 200; total 11980 (BD 11980); folio B-000001 (BD B-000001); llamadas a inventory 1 | Con inventory detenido: respuesta parcial MARCADA (producto null + error INVENTORY_UNAVAILABLE): 200; errores INVENTORY_UNAVAILABLE,INVENTORY_UNAVAILABLE | La boleta carga en la interfaz con inventory detenido: sello 'Pago confirmado' visible | La interfaz no presenta la boleta parcial como completa (aviso visible): Boleta incompleta: en este momento no pudimos obtener los nombres de los productos. Los montos son los registrados; vuelve a cargar en unos segundos. | Consulta libre/introspección y consulta distinta a la registrada → 400 OPERATION_NOT_ALLOWED: 400 OPERATION_NOT_ALLOWED / 400 | G02 (cola de despacho) como CLIENTE → 403: 403 | G02 con first=1000 (límite configurado 50) → error BAD_REQUEST sin datos: 200 BAD_REQUEST · first debe estar entre 1 y 50; data null | G01 de un pedido ajeno → NOT_FOUND sin datos: 200 NOT_FOUND
- Vinculación: pedido=587dbf26-4e42-4c85-b33d-8a889508f702, cid=52d439b5-8b45-4916-8038-76d02088ff83, cid=fc1b122d-6c81-4dd2-aee5-2a7779b81135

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
- RUN04-E081 (captura): `RUN04/PR08/RUN04-E081-ui-boleta-inventory-detenido.png` — boleta.php con inventory detenido: debe avisar que faltan datos
- RUN04-E082 (red): `RUN04/PR08/RUN04-E082-graphql.json` — Consultas GraphQL y respuestas (completa, parcial, rechazadas) [pedido=587dbf26-4e42-4c85-b33d-8a889508f702]
- RUN04-E083 (log): `RUN04/PR08/RUN04-E083-traza-g01.txt` — G01 completa [cid=52d439b5-8b45-4916-8038-76d02088ff83]
- RUN04-E084 (log): `RUN04/PR08/RUN04-E084-traza-g01-parcial.txt` — G01 con inventory detenido [cid=fc1b122d-6c81-4dd2-aee5-2a7779b81135]

## PR09 — Sin sesión y con sesión expirada

- Criterio CA09: Sin cookie de sesión R09/R06 → 401 y orders no recibe la solicitud; con un JWT vencido → 401 TOKEN_EXPIRED sin datos; la interfaz de pago sin sesión no muestra datos de pedidos.
- Estado: **Aprobada**
- Esperado: Sin cookie de sesión R09/R06 → 401 y orders no recibe la solicitud; con un JWT vencido → 401 TOKEN_EXPIRED sin datos; la interfaz de pago sin sesión no muestra datos de pedidos.
- Observado: GET R09 sin sesión → 401; orders no recibe la solicitud: 401; líneas en orders con su cid: 0 | POST R06 sin sesión → 401; orders no recibe la solicitud: 401; líneas en orders: 0 | JWT vencido → 401 TOKEN_EXPIRED sin datos del pedido; orders no la recibe: 401 TOKEN_EXPIRED; sin datos true; líneas en orders: 0 | escritorio: la interfaz sin sesión pide ingresar y no muestra datos: cuenta.php: aviso true; boleta.php: "Inicia sesión para ver tu boleta." | movil: la interfaz sin sesión pide ingresar y no muestra datos: cuenta.php: aviso true; boleta.php: "Inicia sesión para ver tu boleta."
- Vinculación: cid=d9ba074c-8727-4891-a26e-64b602d3140e, cid=1a594342-cf19-467c-a188-6d7179217710, cid=24e07cd1-c8fa-42bd-a3ae-2b0b167f1ff5

| Paso | Resultado | Detalle |
|---|---|---|
| GET R09 sin sesión → 401; orders no recibe la solicitud | OK | 401; líneas en orders con su cid: 0 |
| POST R06 sin sesión → 401; orders no recibe la solicitud | OK | 401; líneas en orders: 0 |
| JWT vencido → 401 TOKEN_EXPIRED sin datos del pedido; orders no la recibe | OK | 401 TOKEN_EXPIRED; sin datos true; líneas en orders: 0 |
| escritorio: la interfaz sin sesión pide ingresar y no muestra datos | OK | cuenta.php: aviso true; boleta.php: "Inicia sesión para ver tu boleta." |
| movil: la interfaz sin sesión pide ingresar y no muestra datos | OK | cuenta.php: aviso true; boleta.php: "Inicia sesión para ver tu boleta." |

Evidencias:
- RUN04-E085 (red): `RUN04/PR09/RUN04-E085-intercambios.json` — Solicitudes sin sesión y con sesión expirada (JWT enmascarado)
- RUN04-E086 (log): `RUN04/PR09/RUN04-E086-traza-sin-sesion.txt` — Gateway rechaza y no enruta; orders sin líneas para esos cid [cid=d9ba074c-8727-4891-a26e-64b602d3140e]
- RUN04-E087 (captura): `RUN04/PR09/RUN04-E087-ui-cuenta-sin-sesion-escritorio.png` — cuenta.php sin sesión (escritorio)
- RUN04-E088 (captura): `RUN04/PR09/RUN04-E088-ui-boleta-sin-sesion-escritorio.png` — boleta.php de un pedido real sin sesión (escritorio)
- RUN04-E089 (captura): `RUN04/PR09/RUN04-E089-ui-cuenta-sin-sesion-movil.png` — cuenta.php sin sesión (movil)
- RUN04-E090 (captura): `RUN04/PR09/RUN04-E090-ui-boleta-sin-sesion-movil.png` — boleta.php de un pedido real sin sesión (movil)

## PR10 — Rol sin permiso

- Criterio CA10: CLIENTE: R24, R29, R17, R42 y R19 → 403; DESPACHO: R30 crear usuario → 403; admin.php con CLIENTE muestra el aviso de acceso del personal y ninguna pestaña; nada cambia en la BD.
- Estado: **Aprobada**
- Esperado: CLIENTE: R24, R29, R17, R42 y R19 → 403; DESPACHO: R30 crear usuario → 403; admin.php con CLIENTE muestra el aviso de acceso del personal y ninguna pestaña; nada cambia en la BD.
- Observado: CLIENTE → R24 GET /clients: 403 FORBIDDEN cid=c07fe937 | CLIENTE → R29 GET /users: 403 FORBIDDEN cid=81459f47 | CLIENTE → R17 GET /orders/dispatch-queue: 403 FORBIDDEN cid=c9e38401 | CLIENTE → R42 GET /orders/kitchen-stream: 403 FORBIDDEN cid=588d6b4b | CLIENTE → R19 GET /reports/sales: 403 FORBIDDEN cid=66069fc8 | DESPACHO → R30 POST /users: 403 FORBIDDEN cid=11fe6f86 | Sin cambios en fk_auth.cuentas: 6 → 6 | escritorio: admin.php como CLIENTE sin pestañas y con aviso: pestañas 0; "Ingresa con una cuenta del personal que tenga permisos de administraci" | movil: admin.php como CLIENTE sin pestañas y con aviso: pestañas 0; "Ingresa con una cuenta del personal que tenga permisos de administraci"
- Vinculación: cid=c07fe937-70df-4130-ba34-db76816e2cfc, cid=81459f47-793a-4356-ac89-8d4a6cb8b467, cid=c9e38401-68bc-485b-abf0-52bd6a26e48f, cid=588d6b4b-f2ae-4728-a40e-6f07fe0084aa, cid=66069fc8-498a-4801-9885-343f9c548e08, cid=11fe6f86-f609-4055-a518-4f475189e142

| Paso | Resultado | Detalle |
|---|---|---|
| CLIENTE → R24 GET /clients | OK | 403 FORBIDDEN cid=c07fe937 |
| CLIENTE → R29 GET /users | OK | 403 FORBIDDEN cid=81459f47 |
| CLIENTE → R17 GET /orders/dispatch-queue | OK | 403 FORBIDDEN cid=c9e38401 |
| CLIENTE → R42 GET /orders/kitchen-stream | OK | 403 FORBIDDEN cid=588d6b4b |
| CLIENTE → R19 GET /reports/sales | OK | 403 FORBIDDEN cid=66069fc8 |
| DESPACHO → R30 POST /users | OK | 403 FORBIDDEN cid=11fe6f86 |
| Sin cambios en fk_auth.cuentas | OK | 6 → 6 |
| escritorio: admin.php como CLIENTE sin pestañas y con aviso | OK | pestañas 0; "Ingresa con una cuenta del personal que tenga permisos de administraci" |
| movil: admin.php como CLIENTE sin pestañas y con aviso | OK | pestañas 0; "Ingresa con una cuenta del personal que tenga permisos de administraci" |

Evidencias:
- RUN04-E091 (red): `RUN04/PR10/RUN04-E091-intercambios.json` — Llamadas protegidas con roles sin el permiso
- RUN04-E092 (log): `RUN04/PR10/RUN04-E092-traza-denegado.txt` — Auth: permiso DENEGADO (fk_auth.rol_permisos); el gateway no enruta [cid=c07fe937-70df-4130-ba34-db76816e2cfc]
- RUN04-E093 (captura): `RUN04/PR10/RUN04-E093-ui-admin-como-cliente-escritorio.png` — admin.php abierto por un CLIENTE (escritorio)
- RUN04-E094 (captura): `RUN04/PR10/RUN04-E094-ui-admin-como-cliente-movil.png` — admin.php abierto por un CLIENTE (movil)

## PR11 — Recurso ajeno (pedido, boleta, PDF y GraphQL)

- Criterio CA11: Un segundo cliente que pide el pedido, la boleta, el PDF o G01 del primero recibe 404/NOT_FOUND sin datos del pedido; el dueño sí los ve; la BD no cambia.
- Estado: **Aprobada**
- Esperado: Un segundo cliente que pide el pedido, la boleta, el PDF o G01 del primero recibe 404/NOT_FOUND sin datos del pedido; el dueño sí los ve; la BD no cambia.
- Observado: Cliente A (dueño): pedido 200, boleta 200, G01 con datos: 200 / 200 / G01 con datos | Cliente B: pedido 404, boleta 404, PDF 404, G01 NOT_FOUND; sin datos del pedido: 404 / 404 / 404 / G01 NOT_FOUND | BD sin cambios: pedido idéntico antes y después
- Vinculación: pedido=587dbf26-4e42-4c85-b33d-8a889508f702, cid=3336ded1-3346-414e-923d-0130ec891930, cid=65527fca-9c1f-487c-bb9b-3d45a5c02c9e, cid=96c290f5-160f-4d6f-9cfb-3e90e2822eb1, cid=6d724763-2027-4872-9e2c-3389f1deb5e5

| Paso | Resultado | Detalle |
|---|---|---|
| Cliente A (dueño): pedido 200, boleta 200, G01 con datos | OK | 200 / 200 / G01 con datos |
| Cliente B: pedido 404, boleta 404, PDF 404, G01 NOT_FOUND; sin datos del pedido | OK | 404 / 404 / 404 / G01 NOT_FOUND |
| BD sin cambios | OK | pedido idéntico antes y después |

Evidencias:
- RUN04-E095 (red): `RUN04/PR11/RUN04-E095-intercambios.json` — Dueño vs. otro cliente (REST y GraphQL) [pedido=587dbf26-4e42-4c85-b33d-8a889508f702]
- RUN04-E096 (sql): `RUN04/PR11/RUN04-E096-bd-antes-despues.txt` — El pedido no cambia [pedido=587dbf26-4e42-4c85-b33d-8a889508f702]
- RUN04-E097 (log): `RUN04/PR11/RUN04-E097-traza-ajeno.txt` — orders/graphql responden NOT_FOUND al no ser el dueño [cid=3336ded1-3346-414e-923d-0130ec891930]

## PR12 — Acceso directo a los servicios privados

- Criterio CA12: Desde un contenedor dentro de la red interna: sin credencial de servicio → 401; con credencial inventada → 401; con JWT forjado (otra clave) → 401; gRPC a orders sin credencial → UNAUTHENTICATED. Los puertos internos no se publican al equipo.
- Estado: **Aprobada**
- Esperado: Desde un contenedor dentro de la red interna: sin credencial de servicio → 401; con credencial inventada → 401; con JWT forjado (otra clave) → 401; gRPC a orders sin credencial → UNAUTHENTICATED. Los puertos internos no se publican al equipo.
- Observado: Sin credencial de servicio → 401: {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Falta credencial de servicio","huella":null,"cid":"intruso-sin-credencial"} | Credencial inventada → 401: {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Credencial de servicio inválida","huella":"ddb2a862","cid":"intruso-credencial-falsa"} | Credencial válida + JWT forjado con otra clave → 401: {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Token con clave desconocida","huella":"(credencial real, se omite)","cid":"intruso-jwt-forjado"} | gRPC StreamKitchenOrders sin credencial y con una inventada → UNAUTHENTICATED: {"destino":"orders:50051","sinCredencial":"UNAUTHENTICATED","credencialFalsa":"UNAUTHENTICATED","cids":["grpc-sin-credencial-1796771438327","grpc-credencial-falsa-1796771438327"]} | Solo frontend, gateway y simuladores publican puertos (Vault solo en 127.0.0.1): publican: fk-frontend, fk-gateway, fk-servipag, fk-correo, fk-vault
- Vinculación: cid=intruso-sin-credencial, cid=intruso-credencial-falsa, cid=intruso-jwt-forjado

| Paso | Resultado | Detalle |
|---|---|---|
| Sin credencial de servicio → 401 | OK | {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Falta credencial de servicio","huella":null,"cid":"intruso-sin-credencial"} |
| Credencial inventada → 401 | OK | {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Credencial de servicio inválida","huella":"ddb2a862","cid":"intruso-credencial-falsa"} |
| Credencial válida + JWT forjado con otra clave → 401 | OK | {"status":401,"codigo":"UNAUTHORIZED","mensaje":"Token con clave desconocida","huella":"(credencial real, se omite)","cid":"intruso-jwt-forjado"} |
| gRPC StreamKitchenOrders sin credencial y con una inventada → UNAUTHENTICATED | OK | {"destino":"orders:50051","sinCredencial":"UNAUTHENTICATED","credencialFalsa":"UNAUTHENTICATED","cids":["grpc-sin-credencial-1796771438327","grpc-credencial-falsa-1796771438327"]} |
| Solo frontend, gateway y simuladores publican puertos (Vault solo en 127.0.0.1) | OK | publican: fk-frontend, fk-gateway, fk-servipag, fk-correo, fk-vault |

Evidencias:
- RUN04-E098 (salida): `RUN04/PR12/RUN04-E098-sondas.json` — Resultado de las sondas desde dentro de la red interna
- RUN04-E099 (salida): `RUN04/PR12/RUN04-E099-puertos-publicados.txt` — docker ps: puertos publicados por cada contenedor
- RUN04-E100 (log): `RUN04/PR12/RUN04-E100-orders-rechazos.txt` — fk-orders: [RECHAZADO] para cada intento

## PR14 — Despacho en vivo por gRPC desde la interfaz

- Criterio CA14: Con despacho.php abierto (stream R42 → gRPC), un pedido pagado aparece sin recargar (NUEVO); los cambios EN_PREPARACION → EN_CAMINO → ENTREGADO se reflejan y quedan en la BD; PAGADO → ENTREGADO directo → 409.
- Estado: **Aprobada**
- Esperado: Con despacho.php abierto (stream R42 → gRPC), un pedido pagado aparece sin recargar (NUEVO); los cambios EN_PREPARACION → EN_CAMINO → ENTREGADO se reflejan y quedan en la BD; PAGADO → ENTREGADO directo → 409.
- Observado: despacho.php conectada en vivo (R42 → gRPC StreamKitchenOrders → SSE): ● En vivo por gRPC (StreamKitchenOrders) | El pedido pagado aparece sin recargar (evento NUEVO): 3 ms después del pago; pedido 25C390A9 | Transición inválida PAGADO → ENTREGADO → 409: 409 | Botón "Tomar e imprimir orden" → EN_PREPARACION en pantalla y en la BD: pantalla true; BD EN_PREPARACION | Botón "Entregar a chofer" → EN_CAMINO en pantalla y en la BD: pantalla true; BD EN_CAMINO | Marcar entregado → sale de la cola (SALE_DE_COLA) y queda ENTREGADO: sale true; BD ENTREGADO
- Vinculación: pedido=25c390a9-6748-4c5f-8240-45ce00416415

| Paso | Resultado | Detalle |
|---|---|---|
| despacho.php conectada en vivo (R42 → gRPC StreamKitchenOrders → SSE) | OK | ● En vivo por gRPC (StreamKitchenOrders) |
| El pedido pagado aparece sin recargar (evento NUEVO) | OK | 3 ms después del pago; pedido 25C390A9 |
| Transición inválida PAGADO → ENTREGADO → 409 | OK | 409 |
| Botón "Tomar e imprimir orden" → EN_PREPARACION en pantalla y en la BD | OK | pantalla true; BD EN_PREPARACION |
| Botón "Entregar a chofer" → EN_CAMINO en pantalla y en la BD | OK | pantalla true; BD EN_CAMINO |
| Marcar entregado → sale de la cola (SALE_DE_COLA) y queda ENTREGADO | OK | sale true; BD ENTREGADO |

Evidencias:
- RUN04-E101 (captura): `RUN04/PR14/RUN04-E101-01-cola-en-vivo.png` — Cola de cocina conectada en vivo
- RUN04-E102 (captura): `RUN04/PR14/RUN04-E102-02-pedido-nuevo.png` — La tarjeta del pedido nuevo llega por gRPC/SSE (aviso arriba y tarjeta en la cola) [pedido=25c390a9-6748-4c5f-8240-45ce00416415]
- RUN04-E103 (captura): `RUN04/PR14/RUN04-E103-03-en_preparacion.png` — Estado EN_PREPARACION reflejado en la cola
- RUN04-E104 (captura): `RUN04/PR14/RUN04-E104-03-en_camino.png` — Estado EN_CAMINO reflejado en la cola
- RUN04-E105 (captura): `RUN04/PR14/RUN04-E105-04-entregado.png` — El pedido entregado sale de la cola
- RUN04-E106 (sql): `RUN04/PR14/RUN04-E106-bd-pedido-y-ordenes.txt` — Persistencia de estados y orden de despacho [pedido=25c390a9-6748-4c5f-8240-45ce00416415]
- RUN04-E107 (log): `RUN04/PR14/RUN04-E107-orders-grpc.txt` — fk-orders: servidor gRPC (snapshot, NUEVO, CAMBIO_ESTADO, SALE_DE_COLA)
- RUN04-E108 (log): `RUN04/PR14/RUN04-E108-gateway-grpc.txt` — fk-gateway: cliente gRPC y reenvío SSE al navegador
- RUN04-E109 (red): `RUN04/PR14/RUN04-E109-red-navegador.json` — Red del navegador (R42 y R18)

## PR15 — Reporte de ventas con la venta nueva y exportación

- Criterio CA15: El reporte (R19) del período incluye el pedido pagado en la ejecución (frescura ≤ 30 s, ingesta por outbox); la pestaña muestra el reporte; PDF y Excel se descargan (R33); DESPACHO → 403; rango > 366 días → 400.
- Estado: **Aprobada**
- Esperado: El reporte (R19) del período incluye el pedido pagado en la ejecución (frescura ≤ 30 s, ingesta por outbox); la pestaña muestra el reporte; PDF y Excel se descargan (R33); DESPACHO → 403; rango > 366 días → 400.
- Observado: R19 coincide con los pedidos pagados en fk_orders (frescura de la ingesta por outbox): 200: 5 pedidos / $55410; BD 5 / $55410; 0 s de espera | Reporte sin datos personales: sin correo, RUN ni dirección | DESPACHO → 403; rango > 366 días → 400: 403 / 400 | La pantalla muestra el total del reporte: incluye $55410 | Descarga PDF (R33): reporte-ventas_2026-12-07_2026-12-09.pdf 2504 B | Descarga XLSX (R33): reporte-ventas_2026-12-07_2026-12-09.xlsx 9366 B
- Vinculación: cid=ec63ba8e-394d-42d5-8c49-2835fe01901d

| Paso | Resultado | Detalle |
|---|---|---|
| R19 coincide con los pedidos pagados en fk_orders (frescura de la ingesta por outbox) | OK | 200: 5 pedidos / $55410; BD 5 / $55410; 0 s de espera |
| Reporte sin datos personales | OK | sin correo, RUN ni dirección |
| DESPACHO → 403; rango > 366 días → 400 | OK | 403 / 400 |
| La pantalla muestra el total del reporte | OK | incluye $55410 |
| Descarga PDF (R33) | OK | reporte-ventas_2026-12-07_2026-12-09.pdf 2504 B |
| Descarga XLSX (R33) | OK | reporte-ventas_2026-12-07_2026-12-09.xlsx 9366 B |

Evidencias:
- RUN04-E110 (mongo): `RUN04/PR15/RUN04-E110-mongo-ventas.txt` — MongoDB fk_analytics: colecciones y documentos (ingesta desde orders)
- RUN04-E111 (sql): `RUN04/PR15/RUN04-E111-bd-pagados.txt` — Referencia en la base transaccional
- RUN04-E112 (captura): `RUN04/PR15/RUN04-E112-ui-reporte.png` — admin.php → Reporte de ventas (dueño)
- RUN04-E113 (archivo): `RUN04/PR15/RUN04-E113-reporte-ventas_2026-12-07_2026-12-09.pdf` — Reporte descargado desde la interfaz (PDF)
- RUN04-E114 (archivo): `RUN04/PR15/RUN04-E114-reporte-ventas_2026-12-07_2026-12-09.xlsx` — Reporte descargado desde la interfaz (XLSX)
- RUN04-E115 (red): `RUN04/PR15/RUN04-E115-intercambios.json` — Consultas al reporte (incluye esperas de consistencia)

## PR16 — Privilegios editables sin escalamiento

- Criterio CA16: ADMIN da y quita clientes.ver al rol DUEÑO (200, reflejado en fk_auth.rol_permisos); el DUEÑO no puede darse permisos que no tiene (403); ADMIN lista clientes con RUN enmascarado.
- Estado: **Aprobada**
- Esperado: ADMIN da y quita clientes.ver al rol DUEÑO (200, reflejado en fk_auth.rol_permisos); el DUEÑO no puede darse permisos que no tiene (403); ADMIN lista clientes con RUN enmascarado.
- Observado: Dueño sin clientes.ver → 403 y no puede dárselo (403): 403 / 403 | ADMIN se lo da → fila en fk_auth.rol_permisos; dueño ve clientes (RUN enmascarado): 200; BD 1; lista 200 (3 filas, RUN enmascarado true) | ADMIN lo quita → fila eliminada; dueño vuelve a 403: 200; BD 0; 403
- Vinculación: cid=24a293ff-1262-4125-a75f-3aca2272eb24, cid=fcd386e1-d80a-491c-89c1-78f2e0e8537e, cid=ae07b6ad-10fc-480c-9d8f-5eb3715adb27

| Paso | Resultado | Detalle |
|---|---|---|
| Dueño sin clientes.ver → 403 y no puede dárselo (403) | OK | 403 / 403 |
| ADMIN se lo da → fila en fk_auth.rol_permisos; dueño ve clientes (RUN enmascarado) | OK | 200; BD 1; lista 200 (3 filas, RUN enmascarado true) |
| ADMIN lo quita → fila eliminada; dueño vuelve a 403 | OK | 200; BD 0; 403 |

Evidencias:
- RUN04-E116 (red): `RUN04/PR16/RUN04-E116-intercambios.json` — Cambios de privilegios y su efecto
- RUN04-E117 (sql): `RUN04/PR16/RUN04-E117-bd-rol-permisos.txt` — Permisos del rol DUENO al terminar (restaurados)
- RUN04-E118 (log): `RUN04/PR16/RUN04-E118-traza-escalamiento.txt` — Auth rechaza el autoescalamiento del dueño [cid=24a293ff-1262-4125-a75f-3aca2272eb24]

## PR17 — Pago por depósito confirmado por el personal

- Criterio CA17: El cliente inicia un pago DEPOSITO (pendiente); un CLIENTE no puede confirmarlo (403); el ADMIN lo confirma con N° de operación (200, folio) y el pedido queda PAGADO; el mismo N° de operación otra vez → 422.
- Estado: **Aprobada**
- Esperado: El cliente inicia un pago DEPOSITO (pendiente); un CLIENTE no puede confirmarlo (403); el ADMIN lo confirma con N° de operación (200, folio) y el pedido queda PAGADO; el mismo N° de operación otra vez → 422.
- Observado: Pago DEPOSITO pendiente con instrucciones y visible para el ADMIN: 201; pendientes 1 | CLIENTE no confirma (403); ADMIN confirma (200, folio): 403 / 200 B-000006 | Pedido PAGADO en la BD; N° de operación repetido → 422: BD PAGADO; repetido 422
- Vinculación: pedido=7df72cdf-be9f-46fc-a101-eaa0974adedb, cid=3883006f-77f7-4991-9a8a-74952ecc9c08

| Paso | Resultado | Detalle |
|---|---|---|
| Pago DEPOSITO pendiente con instrucciones y visible para el ADMIN | OK | 201; pendientes 1 |
| CLIENTE no confirma (403); ADMIN confirma (200, folio) | OK | 403 / 200 B-000006 |
| Pedido PAGADO en la BD; N° de operación repetido → 422 | OK | BD PAGADO; repetido 422 |

Evidencias:
- RUN04-E119 (red): `RUN04/PR17/RUN04-E119-intercambios.json` — Pago por depósito y confirmación [pedido=7df72cdf-be9f-46fc-a101-eaa0974adedb]
- RUN04-E120 (sql): `RUN04/PR17/RUN04-E120-bd-deposito.txt` — Persistencia del depósito confirmado [pedido=7df72cdf-be9f-46fc-a101-eaa0974adedb]
- RUN04-E121 (log): `RUN04/PR17/RUN04-E121-traza-confirmacion.txt` — Confirmación: payments aprueba y orders marca PAGADO [cid=3883006f-77f7-4991-9a8a-74952ecc9c08]

## PR18 — Bitácora con el mismo identificador de correlación

- Criterio CA18: Una acción que cambia datos y un rechazo 403 de la ejecución aparecen en R32 y en MongoDB fk_auditoria con el mismo correlationId, ruta, estado y rol, sin datos personales (IP en hash).
- Estado: **Aprobada**
- Esperado: Una acción que cambia datos y un rechazo 403 de la ejecución aparecen en R32 y en MongoDB fk_auditoria con el mismo correlationId, ruta, estado y rol, sin datos personales (IP en hash).
- Observado: La escritura (crear pedido) está en R32 con su cid, ruta, estado y rol: R06 201 OK rol CLIENTE | El rechazo 403 está en R32 como RECHAZADO: R24 403 RECHAZADO FORBIDDEN | En MongoDB fk_auditoria con los mismos cid y sin datos personales (IP en hash): sin correo, dirección, contraseña ni cookies
- Vinculación: cid=691e8b7f-0afc-4d51-ac2b-4e9055f7f6fa, cid=c07fe937-70df-4130-ba34-db76816e2cfc

| Paso | Resultado | Detalle |
|---|---|---|
| La escritura (crear pedido) está en R32 con su cid, ruta, estado y rol | OK | R06 201 OK rol CLIENTE |
| El rechazo 403 está en R32 como RECHAZADO | OK | R24 403 RECHAZADO FORBIDDEN |
| En MongoDB fk_auditoria con los mismos cid y sin datos personales (IP en hash) | OK | sin correo, dirección, contraseña ni cookies |

Evidencias:
- RUN04-E122 (mongo): `RUN04/PR18/RUN04-E122-mongo-auditoria.txt` — Documentos de fk_auditoria.eventos de esos cid [cid=691e8b7f-0afc-4d51-ac2b-4e9055f7f6fa]
- RUN04-E123 (red): `RUN04/PR18/RUN04-E123-intercambios.json` — Consulta de la bitácora por correlationId (R32)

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
- RUN04-E124 (captura): `RUN04/PR22/RUN04-E124-escritorio-login-erroneo.png` — Login con clave errónea (escritorio) [cid=4a6c54f2-a758-43a4-a877-bd269eea58e7]
- RUN04-E125 (captura): `RUN04/PR22/RUN04-E125-escritorio-carrito-vacio.png` — Carrito vacío (escritorio)
- RUN04-E126 (captura): `RUN04/PR22/RUN04-E126-escritorio-registro-vacio.png` — Registro vacío: el navegador marca los obligatorios (escritorio)
- RUN04-E127 (captura): `RUN04/PR22/RUN04-E127-movil-login-erroneo.png` — Login con clave errónea (movil) [cid=22a814ac-8d6a-42c5-8ee7-b3721ee668ed]
- RUN04-E128 (captura): `RUN04/PR22/RUN04-E128-movil-menu-abierto.png` — Menú colapsado abierto con el botón (móvil)
- RUN04-E129 (captura): `RUN04/PR22/RUN04-E129-movil-carrito-vacio.png` — Carrito vacío (movil)
- RUN04-E130 (captura): `RUN04/PR22/RUN04-E130-movil-registro-vacio.png` — Registro vacío: el navegador marca los obligatorios (movil)

## PR19 — Rotación de una credencial interna con continuidad del pago (C5)

- Criterio CA19: Rotar payments-orders-token en Vault crea una versión nueva (huella distinta); durante la gracia orders acepta la nueva y la anterior; vencida la gracia la anterior → 401 'revocada' y la nueva → 200; un ciclo continuo de compra+pago no registra fallas antes, durante ni después; ningún valor del secreto aparece en los logs recogidos.
- Estado: **Aprobada**
- Esperado: Rotar payments-orders-token en Vault crea una versión nueva (huella distinta); durante la gracia orders acepta la nueva y la anterior; vencida la gracia la anterior → 401 'revocada' y la nueva → 200; un ciclo continuo de compra+pago no registra fallas antes, durante ni después; ningún valor del secreto aparece en los logs recogidos.
- Observado: Versión nueva en el administrador de secretos (huella distinta): v4 890ba92a → v5 2b2dce90 (vault) | Durante la gracia orders acepta la anterior y la nueva: anterior 200, nueva 200 | Vencida la gracia: anterior → 401 'revocada' (y queda en el log); nueva → 200: anterior 401 Credencial de servicio revocada; nueva 200; línea en log true | Ciclo continuo de compra + pago sin fallas antes, durante y después: antes: 2 OK / 0 fallas; rotacion: 0 OK / 0 fallas; gracia: 10 OK / 0 fallas; despues: 2 OK / 0 fallas | Ningún valor del secreto en logs ni en la auditoría de Vault: v1 0, v2 0 en 4997236 bytes | Auditoría de Vault: quién leyó el secreto: token-operador-fukusuke (read): 3; token-operador-fukusuke (update): 1; AppRole orders (read): 2; AppRole payments (read): 1
- Vinculación: secreto=payments-orders-token, cid=rotacion-gracia-v1, cid=rotacion-despues-v1, folio=B-000007, folio=B-000008, folio=B-000009

| Paso | Resultado | Detalle |
|---|---|---|
| Versión nueva en el administrador de secretos (huella distinta) | OK | v4 890ba92a → v5 2b2dce90 (vault) |
| Durante la gracia orders acepta la anterior y la nueva | OK | anterior 200, nueva 200 |
| Vencida la gracia: anterior → 401 'revocada' (y queda en el log); nueva → 200 | OK | anterior 401 Credencial de servicio revocada; nueva 200; línea en log true |
| Ciclo continuo de compra + pago sin fallas antes, durante y después | OK | antes: 2 OK / 0 fallas; rotacion: 0 OK / 0 fallas; gracia: 10 OK / 0 fallas; despues: 2 OK / 0 fallas |
| Ningún valor del secreto en logs ni en la auditoría de Vault | OK | v1 0, v2 0 en 4997236 bytes |
| Auditoría de Vault: quién leyó el secreto | — | token-operador-fukusuke (read): 3; token-operador-fukusuke (update): 1; AppRole orders (read): 2; AppRole payments (read): 1 |

Evidencias:
- RUN04-E131 (salida): `RUN04/PR19/RUN04-E131-consola.txt` — Salida de la prueba de rotación (ciclos, rotación y sondas)
- RUN04-E132 (informe): `RUN04/PR19/RUN04-E132-rotacion.json` — Informe completo: versiones y huellas, sondas, ciclos, logs y auditoría de Vault
- RUN04-E133 (informe): `RUN04/PR19/RUN04-E133-rotacion.md` — Resumen legible de la rotación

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
- RUN04-E134 (informe): `RUN04/PR20/RUN04-E134-minimo-privilegio.json` — Resultado por servicio: Vault, /run/secrets, MySQL, MongoDB y red
- RUN04-E135 (informe): `RUN04/PR20/RUN04-E135-minimo-privilegio.md` — Tablas de mínimo privilegio

## PR21 — Sin secretos en el repositorio, su historial ni los logs

- Criterio CA21: Ningún valor de secrets/ (ni versiones anteriores rotadas) ni patrones de claves privadas/API keys aparecen en los archivos versionados, en todo el historial git, en las imágenes construidas ni en los logs de los contenedores y de la ejecución.
- Estado: **Aprobada**
- Esperado: Ningún valor de secrets/ (ni versiones anteriores rotadas) ni patrones de claves privadas/API keys aparecen en los archivos versionados, en todo el historial git, en las imágenes construidas ni en los logs de los contenedores y de la ejecución.
- Observado: archivos versionados: 281; hallazgos 0 | historial git (git log -p --all): 127 commits, 76805102 bytes; hallazgos 0 | logs de 16 contenedores + auditoría de Vault: 6946504 bytes; hallazgos 0 | contenido de la imagen (dentro de fk-orders, sin node_modules): /app; hallazgos 0 | carpeta evidencias: 552 archivos; hallazgos 0 | carpeta tests\resultados: 41 archivos; hallazgos 0 | Valores buscados: 66 valores de 66 referencias + 5 patrones
- Vinculación: —

| Paso | Resultado | Detalle |
|---|---|---|
| archivos versionados | OK | 281; hallazgos 0 |
| historial git (git log -p --all) | OK | 127 commits, 76805102 bytes; hallazgos 0 |
| logs de 16 contenedores + auditoría de Vault | OK | 6946504 bytes; hallazgos 0 |
| contenido de la imagen (dentro de fk-orders, sin node_modules) | OK | /app; hallazgos 0 |
| carpeta evidencias | OK | 552 archivos; hallazgos 0 |
| carpeta tests\resultados | OK | 41 archivos; hallazgos 0 |
| Valores buscados | — | 66 valores de 66 referencias + 5 patrones |

Evidencias:
- RUN04-E136 (informe): `RUN04/PR21/RUN04-E136-escaneo-secretos.json` — Hallazgos por fuente (sin valores)
- RUN04-E137 (informe): `RUN04/PR21/RUN04-E137-escaneo-secretos.md` — Resumen del escaneo
