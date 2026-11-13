-- Privilegios editables desde la página: el ADMIN o el jefe (DUENO) dan o quitan permisos a los roles (R40).
-- ámbito: CLIENTE = solo para el rol cliente (opera sobre sus propios datos); PERSONAL = solo para trabajadores y jefe;
-- TODOS = sirve a ambos (el cliente solo ve lo suyo). Así nadie puede darle permisos del personal al rol CLIENTE.

ALTER TABLE permisos
  ADD COLUMN ambito ENUM('CLIENTE','PERSONAL','TODOS') NOT NULL DEFAULT 'PERSONAL' AFTER permiso;

UPDATE permisos SET ambito = 'CLIENTE' WHERE permiso IN ('pedidos.crear', 'pagos.pagar', 'perfil.ver');
UPDATE permisos SET ambito = 'TODOS'   WHERE permiso IN ('pedidos.ver', 'pedidos.anular', 'boletas.ver', 'consultas.agregadas');
UPDATE permisos SET descripcion = 'Mantenedor de clientes: editar, habilitar y eliminar datos (R26–R28)' WHERE permiso = 'clientes.administrar';
UPDATE permisos SET descripcion = 'Mantenedor de usuarios del personal: crear, cambiar rol, habilitar y restablecer contraseñas (R29–R31, R37)' WHERE permiso = 'usuarios.administrar';

INSERT IGNORE INTO permisos (permiso, ambito, descripcion) VALUES
  ('clientes.ver',      'PERSONAL', 'Ver la lista de clientes y su ficha con el RUN enmascarado (R24, R25)'),
  ('pedidos.listar',    'PERSONAL', 'Ver la lista de pedidos en curso y su detalle (R39)'),
  ('roles.administrar', 'PERSONAL', 'Ver los roles y dar o quitar permisos: solo los que uno mismo tiene (R38, R40)');

INSERT IGNORE INTO rol_permisos (rol, permiso) VALUES
  ('ADMIN', 'clientes.ver'), ('ADMIN', 'pedidos.listar'), ('ADMIN', 'roles.administrar'),
  ('DUENO', 'pedidos.listar'), ('DUENO', 'usuarios.administrar'), ('DUENO', 'roles.administrar');

UPDATE roles SET descripcion = 'Dueño del local: ventas, descargas, pedidos en curso, bitácora; administra al personal y da privilegios a los roles.' WHERE rol = 'DUENO';
UPDATE roles SET descripcion = 'Encargado del local: carta, clientes, pedidos en curso, usuarios del personal, privilegios, depósitos, reportes y bitácora.' WHERE rol = 'ADMIN';
