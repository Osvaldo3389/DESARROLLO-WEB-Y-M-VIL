# Verificación de mínimo privilegio

Inicio 2026-12-08T22:47:37.866Z · fin 2026-12-08T22:47:59.053Z · **APROBADA**

## 1. Vault: AppRole por servicio

| Sujeto | Resultado | Observado |
|---|---|---|
| auth | ✔ | propias 5/6 → 200; ajenas gw-orders-token=403, payments-orders-token=403, rut-encryption-key=403, servipag-webhook-secret=403; escribir 403 |
| inventory | ✔ | propias 4/4 → 200; ajenas auth-jwt-private-key=403, gw-orders-token=403, payments-orders-token=403, rut-encryption-key=403; escribir 403 |
| orders | ✔ | propias 7/7 → 200; ajenas auth-jwt-private-key=403, rut-encryption-key=403, servipag-webhook-secret=403, db-payments=403; escribir 403 |
| clients | ✔ | propias 7/8 → 200; ajenas auth-jwt-private-key=403, gw-orders-token=403, payments-orders-token=403, servipag-webhook-secret=403; escribir 403 |
| payments | ✔ | propias 8/9 → 200; ajenas auth-jwt-private-key=403, gw-orders-token=403, rut-encryption-key=403, mongo-audit=403; escribir 403 |
| analytics | ✔ | propias 3/3 → 200; ajenas auth-jwt-private-key=403, gw-orders-token=403, payments-orders-token=403, rut-encryption-key=403; escribir 403 |
| audit | ✔ | propias 2/2 → 200; ajenas auth-jwt-private-key=403, gw-orders-token=403, payments-orders-token=403, rut-encryption-key=403; escribir 403 |
| graphql | ✔ | propias 4/4 → 200; ajenas auth-jwt-private-key=403, gw-orders-token=403, payments-orders-token=403, rut-encryption-key=403; escribir 403 |
| gateway | ✔ | propias 10/10 → 200; ajenas auth-jwt-private-key=403, payments-orders-token=403, rut-encryption-key=403, db-payments=403; escribir 403 |

## 2. Contenedores: /run/secrets y variables de entorno

| Sujeto | Resultado | Observado |
|---|---|---|
| auth | ✔ | /run/secrets: vault-role-id, vault-secret-id; variables con credenciales: ninguna |
| inventory | ✔ | /run/secrets: vault-role-id, vault-secret-id; variables con credenciales: ninguna |
| orders | ✔ | /run/secrets: vault-role-id, vault-secret-id; variables con credenciales: ninguna |
| clients | ✔ | /run/secrets: vault-role-id, vault-secret-id; variables con credenciales: ninguna |
| payments | ✔ | /run/secrets: vault-role-id, vault-secret-id; variables con credenciales: ninguna |
| analytics | ✔ | /run/secrets: vault-role-id, vault-secret-id; variables con credenciales: ninguna |
| audit | ✔ | /run/secrets: vault-role-id, vault-secret-id; variables con credenciales: ninguna |
| graphql | ✔ | /run/secrets: vault-role-id, vault-secret-id; variables con credenciales: ninguna |
| gateway | ✔ | /run/secrets: vault-role-id, vault-secret-id; variables con credenciales: ninguna |

## 3. MySQL: un usuario por esquema

| Sujeto | Resultado | Observado |
|---|---|---|
| auth | ✔ | permisos solo en fk_auth: true; SELECT en fk_inventory: ERROR 1142 (42000) at line 1: SELECT command denied to user 'fk_auth'@'localhost' for table 'productos' |
| inventory | ✔ | permisos solo en fk_inventory: true; SELECT en fk_orders: ERROR 1142 (42000) at line 1: SELECT command denied to user 'fk_inventory'@'localhost' for table 'pedidos' |
| orders | ✔ | permisos solo en fk_orders: true; SELECT en fk_clients: ERROR 1142 (42000) at line 1: SELECT command denied to user 'fk_orders'@'localhost' for table 'clientes' |
| clients | ✔ | permisos solo en fk_clients: true; SELECT en fk_payments: ERROR 1142 (42000) at line 1: SELECT command denied to user 'fk_clients'@'localhost' for table 'pagos' |
| payments | ✔ | permisos solo en fk_payments: true; SELECT en fk_auth: ERROR 1142 (42000) at line 1: SELECT command denied to user 'fk_payments'@'localhost' for table 'cuentas' |

## 4. MongoDB: un usuario por base

| Sujeto | Resultado | Observado |
|---|---|---|
| analytics_svc | ✔ | fk_analytics: permitido; fk_auditoria: Unauthorized |
| audit_svc | ✔ | fk_auditoria: permitido; fk_analytics: Unauthorized |

## 5. Red

| Sujeto | Resultado | Observado |
|---|---|---|
| fk-frontend → internos | ✔ | orders:8082=SIN ACCESO; payments:8084=SIN ACCESO; mysql:3306=SIN ACCESO; vault:8200=SIN ACCESO |
| puertos publicados | ✔ | fk-frontend 0.0.0.0:8080->80/tcp, [::]:8080->80/tcp; fk-gateway 0.0.0.0:8000->8000/tcp, [::]:8000->8000/tcp; fk-analytics ; fk-orders ; fk-inventory ; fk-clients ; fk-audit ; fk-auth ; fk-graphql ; fk-payments ; fk-servipag 0.0.0.0:8090->8090/tcp, [::]:8090->8090/tcp; fk-correo 0.0.0.0:8025->8025/tcp, [::]:8025->8025/tcp; fk-mongo 27017/tcp; fk-vault 127.0.0.1:8200->8200/tcp; fk-mysql 3306/tcp, 33060/tcp |
