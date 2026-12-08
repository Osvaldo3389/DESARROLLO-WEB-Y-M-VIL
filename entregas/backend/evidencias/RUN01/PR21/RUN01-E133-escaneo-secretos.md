# Escaneo de secretos

66 valores de 66 referencias de secrets/ (vigentes, anteriores y credenciales de Vault) + patrones de claves. **Sin hallazgos**.

| Fuente | Revisado | Hallazgos |
|---|---|---|
| archivos versionados | 281 | 0 |
| historial git (git log -p --all) | 125 commits, 76793994 bytes | 0 |
| logs de 16 contenedores + auditoría de Vault | 3471243 bytes | 0 |
| contenido de la imagen (dentro de fk-orders, sin node_modules) | /app | 0 |
| carpeta evidencias | 131 archivos | 0 |
| carpeta tests\resultados | 41 archivos | 0 |