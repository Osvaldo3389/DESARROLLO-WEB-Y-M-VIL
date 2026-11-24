@echo off
chcp 65001 >nul
cd /d "%~dp0"
REM Abre una ventana de log por contenedor (evidencias 1 a 5 del video). Cierra cada ventana con Ctrl+C.
start "1 FRONTEND  - fk-frontend (Apache)" cmd /k "chcp 65001 >nul & docker logs -f --tail 15 fk-frontend"
start "2 API GATEWAY - fk-gateway" cmd /k "chcp 65001 >nul & docker logs -f --tail 15 fk-gateway"
start "3 AUTH SERVICE - fk-auth" cmd /k "chcp 65001 >nul & docker logs -f --tail 15 fk-auth"
start "4 BACKEND - fk-inventory" cmd /k "chcp 65001 >nul & docker logs -f --tail 15 fk-inventory"
start "6 CUENTAS - fk-clients y correo de prueba" cmd /k "chcp 65001 >nul & docker compose -f docker-compose.demo.yml logs -f --tail 15 clients mail-sandbox"
start "5 PERSISTENCIA - consultas de los backend a MySQL (fk-mysql)" cmd /k "chcp 65001 >nul & docker compose -f docker-compose.demo.yml logs -f --tail 30 auth inventory clients | findstr /C:fk_inventory: /C:fk_auth: /C:fk_clients:"
