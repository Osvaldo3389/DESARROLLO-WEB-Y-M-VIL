# Contenedor FRONTEND de la demo: la página de Fukusuke (PHP + Bootstrap + JS) servida por Apache en el puerto 80.
# Apache deja en el log del contenedor cada página y archivo que entrega. Las llamadas a la API NO pasan por aquí:
# el JavaScript del navegador llama directo al contenedor del API Gateway (puerto 8000), como se ve en Inspeccionar → Red.
FROM php:8.3-apache
COPY . /var/www/html/
ARG API_PORT=8000
RUN printf '%s\n' \
      "// Generado por la imagen del frontend (demo en contenedores): la pagina llama al contenedor del API Gateway." \
      "window.FUKUSUKE_API_URL = location.protocol + \"//\" + location.hostname + \":${API_PORT}\";" \
      > /var/www/html/js/config.js \
 && a2enmod headers > /dev/null \
 && printf 'ServerName localhost\nHeader always set X-Contenedor "frontend"\n' > /etc/apache2/conf-enabled/fukusuke.conf
