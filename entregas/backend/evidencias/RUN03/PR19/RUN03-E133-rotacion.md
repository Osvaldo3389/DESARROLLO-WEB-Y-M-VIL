# Rotación de payments-orders-token con continuidad del pago

- Proveedor de secretos: **vault**; llamador **payments**, verificador **orders**; gracia 25 s
- Inicio 2026-12-08T23:02:56.169Z · fin 2026-12-08T23:03:35.692Z
- Versión anterior: v3 (huella 66090d82) → nueva: v4 (huella 890ba92a); anterior aceptada hasta 2026-12-08T23:03:25.377Z
- Recarga: verificador "SIGHUP enviado", llamador "SIGHUP enviado"

| Sonda desde el contenedor llamador | Credencial anterior | Credencial nueva |
|---|---|---|
| Durante la gracia | 200 | 200 |
| Gracia vencida | 401 UNAUTHORIZED (Credencial de servicio revocada) | 200 |

| Fase | Ciclos compra + pago OK | Fallas |
|---|---|---|
| antes | 2 | 0 |
| rotacion | 0 | 0 |
| gracia | 10 | 0 |
| despues | 2 | 0 |

Valores del secreto encontrados en logs (orders, payments, gateway, auditoría de Vault): v1 0, v2 0 (3636387 bytes revisados).

## Criterios
- ✔ versionNueva
- ✔ graciaAmbas
- ✔ anteriorRechazada
- ✔ nuevaAceptada
- ✔ continuidad
- ✔ sinValoresEnLogs
- ✔ logRechazoRevocada

**Resultado: APROBADA**

## Ciclos
| # | Fase | Resultado | Pedido | Folio | ms |
|---|---|---|---|---|---|
| 1 | antes | OK | 09c4d8a6 | B-000027 | 184 |
| 2 | antes | OK | d7f77d06 | B-000028 | 141 |
| 3 | gracia | OK | 12252c1c | B-000029 | 154 |
| 4 | gracia | OK | 5ac24e5e | B-000030 | 156 |
| 5 | gracia | OK | 17b7a868 | B-000031 | 137 |
| 6 | gracia | OK | aeac1a38 | B-000032 | 149 |
| 7 | gracia | OK | e01caf16 | B-000033 | 150 |
| 8 | gracia | OK | 6de59cc5 | B-000034 | 171 |
| 9 | gracia | OK | 61691a35 | B-000035 | 142 |
| 10 | gracia | OK | a1b790cc | B-000036 | 167 |
| 11 | gracia | OK | d968d48e | B-000037 | 135 |
| 12 | gracia | OK | b6d5c98b | B-000038 | 160 |
| 13 | despues | OK | 1fd69d5b | B-000039 | 154 |
| 14 | despues | OK | 29ce9095 | B-000040 | 153 |

## Logs (líneas de secretos, rotación y rechazos)
### fk-orders
```
20:03:00 INFO  [orders] Secret Manager: secreto 'payments-orders-token' ROTADO -> ahora versión v4 (huella 890ba92a); versión anterior (huella 66090d82) aceptada hasta 2026-12-08T23:03:25.377Z  origen=vault:secret/fukusuke/payments-orders-token
20:03:00 INFO  [orders] Secret Manager: SIGHUP recibido (rotación): 7 secreto(s) releídos desde Vault
20:03:04 INFO  [orders] [OK] Credencial de servicio verificada con la versión ANTERIOR de 'payments-orders-token' (huella 66090d82), aceptada por período de gracia hasta 2026-12-08T23:03:25.377Z: llamador=payments  metodo=GET path=/internal/orders/09c4d8a6-4d8b-49a5-916f-cc068c795246 cid=rotacion
20:03:28 AVISO [orders] [RECHAZADO] GET /internal/orders/09c4d8a6-4d8b-49a5-916f-cc068c795246: credencial ANTERIOR de 'payments-orders-token' (huella 66090d82): fue rotada y su período de gracia venció (2026-12-08T23:03:25.377Z) -> 401, no se atiende  cid=rotacion
```
### fk-payments
```
20:03:02 INFO  [payments] Secret Manager: secreto 'payments-orders-token' ROTADO -> ahora versión v4 (huella 890ba92a); versión anterior (huella 66090d82) aceptada hasta 2026-12-08T23:03:25.377Z  origen=vault:secret/fukusuke/payments-orders-token
20:03:02 INFO  [payments] Secret Manager: SIGHUP recibido (rotación): 8 secreto(s) releídos desde Vault
```

## Auditoría de Vault (lecturas del secreto, valores en HMAC)
```
{
  "disponible": true,
  "eventos": 7,
  "porQuien": {
    "token-operador-fukusuke (read)": 3,
    "token-operador-fukusuke (update)": 1,
    "AppRole orders (read)": 2,
    "AppRole payments (read)": 1
  },
  "muestra": [
    {
      "hora": "2026-12-08T23:02:57.174801685Z",
      "operacion": "read",
      "quien": "token-operador-fukusuke",
      "politicas": [
        "default",
        "fk-operador"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T23:03:00.370119231Z",
      "operacion": "read",
      "quien": "token-operador-fukusuke",
      "politicas": [
        "default",
        "fk-operador"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T23:03:00.385669658Z",
      "operacion": "update",
      "quien": "token-operador-fukusuke",
      "politicas": [
        "default",
        "fk-operador"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T23:03:00.486117509Z",
      "operacion": "read",
      "quien": "AppRole orders",
      "politicas": [
        "default",
        "fk-orders"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T23:03:02.050459339Z",
      "operacion": "read",
      "quien": "AppRole payments",
      "politicas": [
        "default",
        "fk-payments"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T23:03:02.078185349Z",
      "operacion": "read",
      "quien": "token-operador-fukusuke",
      "politicas": [
        "default",
        "fk-operador"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T23:03:31.456441662Z",
      "operacion": "read",
      "quien": "AppRole orders",
      "politicas": [
        "default",
        "fk-orders"
      ],
      "error": null
    }
  ]
}
```