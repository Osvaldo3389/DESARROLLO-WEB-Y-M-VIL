-- Roles y permisos guardados en la base de datos (idea tomada de ConviData: tabla rol + usuario con FK al rol).
-- Cada cuenta tiene un rol; cada rol tiene una lista de permisos. El Auth Service lee los permisos del rol al
-- iniciar o renovar la sesión y los pone en el JWT; el API Gateway autoriza cada ruta por permiso
-- (gateway/routes.js) y cada servicio vuelve a revisar el rol. Cambiar rol_permisos aquí cambia lo que puede
-- hacer ese rol desde su próximo inicio o renovación de sesión (máx. 15 min).

CREATE TABLE IF NOT EXISTS roles (
  rol         VARCHAR(20)  NOT NULL PRIMARY KEY,
  nombre      VARCHAR(60)  NOT NULL,
  tipo        ENUM('CLIENTE','TRABAJADOR','JEFE') NOT NULL,
  descripcion VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS permisos (
  permiso     VARCHAR(40)  NOT NULL PRIMARY KEY,
  descripcion VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS rol_permisos (
  rol     VARCHAR(20) NOT NULL,
  permiso VARCHAR(40) NOT NULL,
  PRIMARY KEY (rol, permiso),
  CONSTRAINT fk_rp_rol FOREIGN KEY (rol) REFERENCES roles(rol),
  CONSTRAINT fk_rp_permiso FOREIGN KEY (permiso) REFERENCES permisos(permiso)
);

INSERT IGNORE INTO roles (rol, nombre, tipo, descripcion) VALUES
  ('CLIENTE',  'Cliente',                        'CLIENTE',    'Compra por la página: arma su pedido, paga y ve o descarga sus boletas. Solo ve lo suyo.'),
  ('DESPACHO', 'Trabajador de cocina y despacho', 'TRABAJADOR', 'Atiende la cola de pedidos pagados e imprime la orden de despacho. No ve RUN, correo ni teléfono.'),
  ('ADMIN',    'Administrador del local',        'TRABAJADOR', 'Encargado del local: carta, clientes, usuarios del personal, depósitos, reportes y bitácora.'),
  ('DUENO',    'Jefe (dueño)',                   'JEFE',       'Revisa las ventas por período, descarga los reportes y la bitácora. No opera pedidos ni datos personales.');

INSERT IGNORE INTO permisos (permiso, descripcion) VALUES
  ('pedidos.crear',            'Crear su pedido y cambiar cantidades (R06, R07)'),
  ('pedidos.ver',              'Ver un pedido: el cliente solo los propios (R09)'),
  ('pedidos.anular',           'Anular ítems con motivo (R08)'),
  ('pagos.pagar',              'Pagar su pedido con Servipag o depósito (R10)'),
  ('pagos.confirmar_deposito', 'Ver depósitos pendientes y confirmarlos (R12, R23)'),
  ('boletas.ver',              'Ver y descargar en PDF la boleta: el cliente solo las propias (R13, R34)'),
  ('perfil.ver',               'Ver su perfil y direcciones (R22)'),
  ('consultas.agregadas',      'Consultas GraphQL registradas: resumen del pedido o cola de despacho (R21)'),
  ('productos.administrar',    'Crear, editar y deshabilitar productos de la carta (R15, R16)'),
  ('despacho.gestionar',       'Ver la cola de despacho y cambiar el estado de los pedidos (R17, R18)'),
  ('reportes.ver',             'Ver el reporte de ventas (R19)'),
  ('reportes.descargar',       'Descargar el reporte en PDF o Excel (R33)'),
  ('clientes.administrar',     'Mantenedor de clientes: buscar, ver ficha, editar, habilitar y eliminar datos (R24–R28)'),
  ('usuarios.administrar',     'Mantenedor de usuarios del personal, restablecer contraseñas y ver roles y permisos (R29–R31, R37, R38)'),
  ('bitacora.ver',             'Ver la bitácora de acciones (R32)');

INSERT IGNORE INTO rol_permisos (rol, permiso) VALUES
  ('CLIENTE', 'pedidos.crear'), ('CLIENTE', 'pedidos.ver'), ('CLIENTE', 'pedidos.anular'), ('CLIENTE', 'pagos.pagar'),
  ('CLIENTE', 'boletas.ver'), ('CLIENTE', 'perfil.ver'), ('CLIENTE', 'consultas.agregadas'),
  ('DESPACHO', 'despacho.gestionar'), ('DESPACHO', 'consultas.agregadas'),
  ('DUENO', 'reportes.ver'), ('DUENO', 'reportes.descargar'), ('DUENO', 'bitacora.ver'),
  ('ADMIN', 'pedidos.ver'), ('ADMIN', 'pedidos.anular'), ('ADMIN', 'pagos.confirmar_deposito'), ('ADMIN', 'boletas.ver'),
  ('ADMIN', 'consultas.agregadas'), ('ADMIN', 'productos.administrar'), ('ADMIN', 'despacho.gestionar'),
  ('ADMIN', 'reportes.ver'), ('ADMIN', 'reportes.descargar'), ('ADMIN', 'clientes.administrar'),
  ('ADMIN', 'usuarios.administrar'), ('ADMIN', 'bitacora.ver');

-- La cuenta pasa a referenciar la tabla de roles y gana: nombre de usuario (para entrar con usuario o correo),
-- contraseña temporal que se debe cambiar en el primer ingreso y fecha del último acceso.
ALTER TABLE cuentas
  MODIFY rol VARCHAR(20) NOT NULL,
  ADD COLUMN usuario VARCHAR(30) NULL AFTER email,
  ADD COLUMN debe_cambiar_clave TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN clave_cambiada_en DATETIME NULL,
  ADD COLUMN ultimo_acceso DATETIME NULL,
  ADD UNIQUE KEY uq_cuentas_usuario (usuario),
  ADD CONSTRAINT fk_cuentas_rol FOREIGN KEY (rol) REFERENCES roles(rol);
