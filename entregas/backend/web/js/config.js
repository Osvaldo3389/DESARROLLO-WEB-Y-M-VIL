// Dirección del API Gateway que usa la página.
//  - Vacío (por defecto): la página y la API comparten origen (el gateway sirve ambas, modo local npm start / iniciar.bat).
//  - Demo en contenedores: la imagen del frontend reemplaza este archivo para apuntar al contenedor del gateway
//    (http://<mismo host>:8000), así en Inspeccionar → Red se ve que el frontend llama al API Gateway.
window.FUKUSUKE_API_URL = window.FUKUSUKE_API_URL || "";
