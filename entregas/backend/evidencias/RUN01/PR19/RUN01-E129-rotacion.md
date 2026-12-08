# Rotación de payments-orders-token con continuidad del pago

- Proveedor de secretos: **vault**; llamador **payments**, verificador **orders**; gracia 25 s
- Inicio 2026-12-08T22:46:58.084Z · fin 2026-12-08T22:47:37.548Z
- Versión anterior: v1 (huella ab002613) → nueva: v2 (huella e858ed9f); anterior aceptada hasta 2026-12-08T22:47:27.315Z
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

Valores del secreto encontrados en logs (orders, payments, gateway, auditoría de Vault): v1 0, v2 0 (1507347 bytes revisados).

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
| 1 | antes | OK | aa9393ed | B-000007 | 213 |
| 2 | antes | OK | 1d0962df | B-000008 | 154 |
| 3 | gracia | OK | e9d89c03 | B-000009 | 164 |
| 4 | gracia | OK | 91d88625 | B-000010 | 184 |
| 5 | gracia | OK | 2dce1bca | B-000011 | 196 |
| 6 | gracia | OK | b5573acb | B-000012 | 168 |
| 7 | gracia | OK | 8021ef7b | B-000013 | 150 |
| 8 | gracia | OK | 70122e8c | B-000014 | 157 |
| 9 | gracia | OK | 5b26ad0a | B-000015 | 165 |
| 10 | gracia | OK | c2929f93 | B-000016 | 157 |
| 11 | gracia | OK | 8cfeebef | B-000017 | 161 |
| 12 | gracia | OK | 227de8d0 | B-000018 | 147 |
| 13 | despues | OK | 633f1072 | B-000019 | 162 |
| 14 | despues | OK | ae4fdc0b | B-000020 | 205 |

## Logs (líneas de secretos, rotación y rechazos)
### fk-orders
```
19:47:02 INFO  [orders] Secret Manager: secreto 'payments-orders-token' ROTADO -> ahora versión v2 (huella e858ed9f); versión anterior (huella ab002613) aceptada hasta 2026-12-08T22:47:27.315Z  origen=vault:secret/fukusuke/payments-orders-token
19:47:02 INFO  [orders] Secret Manager: SIGHUP recibido (rotación): 7 secreto(s) releídos desde Vault
19:47:06 INFO  [orders] [OK] Credencial de servicio verificada con la versión ANTERIOR de 'payments-orders-token' (huella ab002613), aceptada por período de gracia hasta 2026-12-08T22:47:27.315Z: llamador=payments  metodo=GET path=/internal/orders/aa9393ed-6ff0-403e-87ef-15251aa5084a cid=rotacion
19:47:30 AVISO [orders] [RECHAZADO] GET /internal/orders/aa9393ed-6ff0-403e-87ef-15251aa5084a: credencial ANTERIOR de 'payments-orders-token' (huella ab002613): fue rotada y su período de gracia venció (2026-12-08T22:47:27.315Z) -> 401, no se atiende  cid=rotacion
```
### fk-payments
```
19:47:04 INFO  [payments] Secret Manager: secreto 'payments-orders-token' ROTADO -> ahora versión v2 (huella e858ed9f); versión anterior (huella ab002613) aceptada hasta 2026-12-08T22:47:27.315Z  origen=vault:secret/fukusuke/payments-orders-token
19:47:04 INFO  [payments] Secret Manager: SIGHUP recibido (rotación): 8 secreto(s) releídos desde Vault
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
      "hora": "2026-12-08T22:46:59.091577207Z",
      "operacion": "read",
      "quien": "token-operador-fukusuke",
      "politicas": [
        "default",
        "fk-operador"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T22:47:02.307426354Z",
      "operacion": "read",
      "quien": "token-operador-fukusuke",
      "politicas": [
        "default",
        "fk-operador"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T22:47:02.324894743Z",
      "operacion": "update",
      "quien": "token-operador-fukusuke",
      "politicas": [
        "default",
        "fk-operador"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T22:47:02.429376086Z",
      "operacion": "read",
      "quien": "AppRole orders",
      "politicas": [
        "default",
        "fk-orders"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T22:47:04.009678778Z",
      "operacion": "read",
      "quien": "AppRole payments",
      "politicas": [
        "default",
        "fk-payments"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T22:47:04.028900589Z",
      "operacion": "read",
      "quien": "token-operador-fukusuke",
      "politicas": [
        "default",
        "fk-operador"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T22:47:33.403012276Z",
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