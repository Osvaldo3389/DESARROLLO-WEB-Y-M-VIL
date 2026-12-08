# Rotación de payments-orders-token con continuidad del pago

- Proveedor de secretos: **vault**; llamador **payments**, verificador **orders**; gracia 25 s
- Inicio 2026-12-08T23:10:57.315Z · fin 2026-12-08T23:11:36.797Z
- Versión anterior: v4 (huella 890ba92a) → nueva: v5 (huella 2b2dce90); anterior aceptada hasta 2026-12-08T23:11:26.513Z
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

Valores del secreto encontrados en logs (orders, payments, gateway, auditoría de Vault): v1 0, v2 0 (4997236 bytes revisados).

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
| 1 | antes | OK | 646bfaa1 | B-000007 | 165 |
| 2 | antes | OK | 7b671713 | B-000008 | 154 |
| 3 | gracia | OK | 2dc21300 | B-000009 | 146 |
| 4 | gracia | OK | 2497fc2e | B-000010 | 144 |
| 5 | gracia | OK | 5503b1ec | B-000011 | 157 |
| 6 | gracia | OK | f591adf3 | B-000012 | 146 |
| 7 | gracia | OK | e0016ba2 | B-000013 | 135 |
| 8 | gracia | OK | fedfa691 | B-000014 | 142 |
| 9 | gracia | OK | 64bb25cb | B-000015 | 142 |
| 10 | gracia | OK | 00b6223b | B-000016 | 170 |
| 11 | gracia | OK | 47fc9a48 | B-000017 | 148 |
| 12 | gracia | OK | 4888cec3 | B-000018 | 153 |
| 13 | despues | OK | 5c31715f | B-000019 | 160 |
| 14 | despues | OK | e8c503f5 | B-000020 | 163 |

## Logs (líneas de secretos, rotación y rechazos)
### fk-orders
```
20:11:01 INFO  [orders] Secret Manager: secreto 'payments-orders-token' ROTADO -> ahora versión v5 (huella 2b2dce90); versión anterior (huella 890ba92a) aceptada hasta 2026-12-08T23:11:26.513Z  origen=vault:secret/fukusuke/payments-orders-token
20:11:01 INFO  [orders] Secret Manager: SIGHUP recibido (rotación): 7 secreto(s) releídos desde Vault
20:11:05 INFO  [orders] [OK] Credencial de servicio verificada con la versión ANTERIOR de 'payments-orders-token' (huella 890ba92a), aceptada por período de gracia hasta 2026-12-08T23:11:26.513Z: llamador=payments  metodo=GET path=/internal/orders/646bfaa1-e486-4300-94a9-1ff9d06176bd cid=rotacion
20:11:29 AVISO [orders] [RECHAZADO] GET /internal/orders/646bfaa1-e486-4300-94a9-1ff9d06176bd: credencial ANTERIOR de 'payments-orders-token' (huella 890ba92a): fue rotada y su período de gracia venció (2026-12-08T23:11:26.513Z) -> 401, no se atiende  cid=rotacion
```
### fk-payments
```
20:11:03 INFO  [payments] Secret Manager: secreto 'payments-orders-token' ROTADO -> ahora versión v5 (huella 2b2dce90); versión anterior (huella 890ba92a) aceptada hasta 2026-12-08T23:11:26.513Z  origen=vault:secret/fukusuke/payments-orders-token
20:11:03 INFO  [payments] Secret Manager: SIGHUP recibido (rotación): 8 secreto(s) releídos desde Vault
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
      "hora": "2026-12-08T23:10:58.320628924Z",
      "operacion": "read",
      "quien": "token-operador-fukusuke",
      "politicas": [
        "default",
        "fk-operador"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T23:11:01.507025176Z",
      "operacion": "read",
      "quien": "token-operador-fukusuke",
      "politicas": [
        "default",
        "fk-operador"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T23:11:01.522728725Z",
      "operacion": "update",
      "quien": "token-operador-fukusuke",
      "politicas": [
        "default",
        "fk-operador"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T23:11:01.621829733Z",
      "operacion": "read",
      "quien": "AppRole orders",
      "politicas": [
        "default",
        "fk-orders"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T23:11:03.189543633Z",
      "operacion": "read",
      "quien": "AppRole payments",
      "politicas": [
        "default",
        "fk-payments"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T23:11:03.220316389Z",
      "operacion": "read",
      "quien": "token-operador-fukusuke",
      "politicas": [
        "default",
        "fk-operador"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T23:11:32.61518411Z",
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