# Rotación de payments-orders-token con continuidad del pago

- Proveedor de secretos: **vault**; llamador **payments**, verificador **orders**; gracia 25 s
- Inicio 2026-12-08T22:58:24.352Z · fin 2026-12-08T22:59:03.810Z
- Versión anterior: v2 (huella e858ed9f) → nueva: v3 (huella 66090d82); anterior aceptada hasta 2026-12-08T22:58:53.546Z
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

Valores del secreto encontrados en logs (orders, payments, gateway, auditoría de Vault): v1 0, v2 0 (2867847 bytes revisados).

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
| 1 | antes | OK | 51518659 | B-000007 | 171 |
| 2 | antes | OK | 61f1a600 | B-000008 | 154 |
| 3 | gracia | OK | 13519fe2 | B-000009 | 144 |
| 4 | gracia | OK | 913c8eab | B-000010 | 152 |
| 5 | gracia | OK | 2c783878 | B-000011 | 144 |
| 6 | gracia | OK | 4ded67d5 | B-000012 | 156 |
| 7 | gracia | OK | 0e9d707b | B-000013 | 142 |
| 8 | gracia | OK | dc8490de | B-000014 | 161 |
| 9 | gracia | OK | 14be784c | B-000015 | 139 |
| 10 | gracia | OK | a1d13151 | B-000016 | 155 |
| 11 | gracia | OK | 971453be | B-000017 | 132 |
| 12 | gracia | OK | 5a06687e | B-000018 | 154 |
| 13 | despues | OK | c258ae51 | B-000019 | 155 |
| 14 | despues | OK | b1fba3fe | B-000020 | 145 |

## Logs (líneas de secretos, rotación y rechazos)
### fk-orders
```
19:58:28 INFO  [orders] Secret Manager: secreto 'payments-orders-token' ROTADO -> ahora versión v3 (huella 66090d82); versión anterior (huella e858ed9f) aceptada hasta 2026-12-08T22:58:53.546Z  origen=vault:secret/fukusuke/payments-orders-token
19:58:28 INFO  [orders] Secret Manager: SIGHUP recibido (rotación): 7 secreto(s) releídos desde Vault
19:58:32 INFO  [orders] [OK] Credencial de servicio verificada con la versión ANTERIOR de 'payments-orders-token' (huella e858ed9f), aceptada por período de gracia hasta 2026-12-08T22:58:53.546Z: llamador=payments  metodo=GET path=/internal/orders/51518659-a98b-4e42-a9d8-70afd84820af cid=rotacion
19:58:56 AVISO [orders] [RECHAZADO] GET /internal/orders/51518659-a98b-4e42-a9d8-70afd84820af: credencial ANTERIOR de 'payments-orders-token' (huella e858ed9f): fue rotada y su período de gracia venció (2026-12-08T22:58:53.546Z) -> 401, no se atiende  cid=rotacion
```
### fk-payments
```
19:58:30 INFO  [payments] Secret Manager: secreto 'payments-orders-token' ROTADO -> ahora versión v3 (huella 66090d82); versión anterior (huella e858ed9f) aceptada hasta 2026-12-08T22:58:53.546Z  origen=vault:secret/fukusuke/payments-orders-token
19:58:30 INFO  [payments] Secret Manager: SIGHUP recibido (rotación): 8 secreto(s) releídos desde Vault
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
      "hora": "2026-12-08T22:58:25.357985919Z",
      "operacion": "read",
      "quien": "token-operador-fukusuke",
      "politicas": [
        "default",
        "fk-operador"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T22:58:28.538810314Z",
      "operacion": "read",
      "quien": "token-operador-fukusuke",
      "politicas": [
        "default",
        "fk-operador"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T22:58:28.5557511Z",
      "operacion": "update",
      "quien": "token-operador-fukusuke",
      "politicas": [
        "default",
        "fk-operador"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T22:58:28.654950939Z",
      "operacion": "read",
      "quien": "AppRole orders",
      "politicas": [
        "default",
        "fk-orders"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T22:58:30.230381352Z",
      "operacion": "read",
      "quien": "AppRole payments",
      "politicas": [
        "default",
        "fk-payments"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T22:58:30.248520498Z",
      "operacion": "read",
      "quien": "token-operador-fukusuke",
      "politicas": [
        "default",
        "fk-operador"
      ],
      "error": null
    },
    {
      "hora": "2026-12-08T22:58:59.646720581Z",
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