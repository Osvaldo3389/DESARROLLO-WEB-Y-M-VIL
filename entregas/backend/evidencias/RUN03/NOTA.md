# Nota sobre RUN03 (desviación de procedimiento)

RUN03 se inició a las 20:00 (America/Santiago) por un error de operación: se lanzó el ejecutor **sin ejecutar antes
`e3-restaurar.bat`**, es decir, sobre los datos que dejó RUN02 y no desde el estado inicial controlado que exige el
protocolo. La versión (10c6689), el entorno y el protocolo (PROTO-1.1) son los mismos de RUN02.

Se conserva el registro completo y sin cambios (integridad de los resultados), pero **RUN03 no se usa como repetición
independiente** de la versión final ni entra en los indicadores. La segunda ejecución independiente de la versión
final es **RUN04**, lanzada después de restaurar el estado inicial (`e3-restaurar.bat`, 20:04).

Lo que sí aporta RUN03 (sin generalizar): los 22 criterios se cumplieron también con datos previos de otra ejecución
(pedidos, clientes y una credencial ya rotada), lo que es una observación adicional de robustez, no de repetibilidad.
