# Operar clientes (SPEC 09)

Guía para el administrador de CuentaClara. Cada **cliente** es una empresa: tiene sus usuarios, sus liquidaciones y su plan de cuentas, y nadie de otro cliente los ve. Los administradores (rol `Admin`) son el personal de CuentaClara: no pertenecen a ningún cliente y ven todo.

## Dar de alta un cliente y sus usuarios

1. Administración › **Clientes** › "Agregar cliente".
2. Completá el nombre (obligatorio, único) y, si los tenés, el CUIT (se valida el dígito verificador), el email de contacto y notas internas.
3. Al guardarlo, el cliente recibe una copia del **plan de cuentas modelo**.
4. En el panel del cliente, "Agregar usuario": el usuario queda en ese cliente. Usá "Generar" para la contraseña y "Copiar" para llevártela.
5. Pasale al usuario la dirección de la app, su usuario y su contraseña por un canal seguro (no hay correo automático). Recomendale cambiarla en el primer ingreso: menú de usuario › "Cambiar contraseña".

Un usuario sin el rol `Admin` tiene que tener cliente. Un usuario con `Admin` no puede tener cliente.

## Restablecer una contraseña

Administración › Usuarios › el usuario › "Restablecer contraseña". Generá una nueva, copiala y pasásela. La contraseña anterior deja de funcionar enseguida (las sesiones abiertas siguen hasta que venzan). Queda en el registro de acciones, sin la contraseña.

## Suspender y reactivar

- **Suspender** (panel del cliente): sus usuarios no pueden entrar, y los que estaban adentro salen en el próximo clic con el aviso de cuenta suspendida. Los datos no se tocan.
- **Reactivar**: vuelven a entrar con las mismas contraseñas.
- **Borrar** solo se puede con un cliente sin usuarios ni liquidaciones (por ejemplo, uno creado por error). Si tiene datos, suspendelo.

## Operar como un cliente

El **selector de cliente** está en el toolbar (en celular, arriba del menú):

- **Todos los clientes**: ves las liquidaciones de todos, con la columna Cliente. No se puede importar, porque no se sabe para quién. El plan de cuentas que ves es el **modelo** (lo copian los clientes nuevos; cambiarlo no toca a los existentes).
- **Un cliente**: ves y hacés todo como si fueras ese cliente (importar, recategorizar, editar su plan de cuentas, borrar). El selector queda resaltado ("Operando como …") para que no te confundas.

Desde el panel del cliente, "Operar como este cliente" lo elige y te lleva al Historial. La elección queda guardada en el navegador hasta que cambies o cierres la sesión.

## Leer el registro de acciones

Administración › **Registro de acciones** (o "Ver registro" desde el panel del cliente). Se filtra por período, cliente, acción y texto (usuario o detalle). Se registra:

- clientes: alta, edición, suspensión, reactivación y borrado;
- usuarios: alta, edición, borrado, cambio y restablecimiento de contraseña;
- liquidaciones: guardada, concepto recategorizado y borrada;
- plan de cuentas: cada cuenta editada (de un cliente o del modelo);
- las descargas del Excel o del original que hace un administrador.

No se registran los ingresos ni lo que los usuarios solo miran. El registro es de solo lectura.

## Datos que había antes del SPEC 09

La migración `ClientesSeparados` creó el cliente **"Cliente de pruebas"** y le pasó todos los usuarios que no eran `Admin`, todas las liquidaciones y el plan de cuentas que había. Se puede renombrar como cualquier otro cliente.
