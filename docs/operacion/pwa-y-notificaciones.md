# App instalable y notificaciones (SPEC 11)

Guía para operar la PWA y las notificaciones de CuentaClara: claves del push, prueba en local, instalación en cada sistema, qué genera cada aviso y qué hacer si algo falla.

## Cómo funciona

- **App instalable.** Cada idioma (`/es/`, `/en/`, `/pt/`) tiene su service worker de Angular (`ngsw-worker.js`), que guarda la app (HTML, JS, CSS, íconos y fuentes) para abrirla sin conexión. Nunca guarda datos de la API ni las fotos: sin conexión, la app abre y muestra la banda "Sin conexión", pero no muestra liquidaciones ni guarda cambios.
- El manifest tiene `id` y `scope` en la raíz del sitio: es **una sola app instalada** para los 3 idiomas.
- **Versión nueva.** Después de publicar, la app avisa "Hay una versión nueva de CuentaClara." con el botón "Actualizar". No recarga sola, para no cortar una importación a medio revisar. Busca versiones nuevas cada 30 minutos y al volver a la pestaña.
- **Campana.** Cada usuario tiene sus notificaciones en la campana del toolbar. Se actualiza cada 60 segundos mientras la pestaña está visible y el usuario la usó en los últimos 10 minutos, y enseguida al volver a usarla, al volver a la pestaña y cuando llega un push. Una pestaña abierta y quieta no consulta: así la base gratis de Azure se puede pausar y no se agota su cuota.
- **Push.** Si el usuario lo activa en **Mi cuenta › Notificaciones**, los avisos también llegan como notificación del sistema, con la app cerrada. Es Web Push estándar con claves VAPID: no usa Firebase ni otro servicio pago. El push solo funciona en el build publicado (con `ng serve` no hay service worker).

## Qué genera una notificación

| Aviso | Cuándo | A quién | Al tocarlo |
| --- | --- | --- | --- |
| Liquidación nueva | Alguien guarda una liquidación | Los otros usuarios del mismo cliente | Historial, con el panel de esa liquidación |
| Conceptos sin clasificar | Se guarda una liquidación con conceptos sin clasificar | Los administradores (menos quien la guardó) | Historial de ese cliente, con el panel abierto |
| Liquidación borrada | Un administrador borra una liquidación | Los usuarios del cliente | Historial |
| Cuenta reactivada | Se reactiva un cliente suspendido | Los usuarios del cliente | Importar |
| Contraseña cambiada | El usuario cambia su contraseña o un administrador se la restablece | El dueño de la cuenta | Mi cuenta |
| Anuncio | Un administrador envía un anuncio (Clientes › "Enviar anuncio") | Los usuarios del cliente elegido o de todos los clientes activos | — |

- Recategorizar conceptos y editar el plan de cuentas no generan avisos.
- Los textos no llevan importes, CUIT ni nombres de archivo: se pueden ver en la pantalla bloqueada.
- Cada usuario elige qué tipos le llegan como push. "Contraseña cambiada" llega siempre (es un aviso de seguridad). En la campana se ven todos.
- Las notificaciones se borran a los 90 días. Una suscripción push que no se usa en 30 días deja de recibir y se borra.

## Anuncios

Administración › **Clientes** › "Enviar anuncio":

1. "Para": un cliente activo o "Todos los clientes activos" (por defecto, el cliente elegido en el toolbar).
2. Título (hasta 80 caracteres) y mensaje (hasta 500). Se muestran tal cual, sin traducir.
3. "Enviar". Con "Todos los clientes activos" pide confirmar.

Queda en el registro de acciones (`AnuncioEnviado`, con el título y la cantidad de destinatarios). No se puede enviar a un cliente suspendido.

## Claves del push (VAPID)

El push necesita 3 valores. Si falta alguno, la API arranca igual con el push apagado: Mi cuenta muestra "Las notificaciones push no están configuradas en el servidor." y la campana funciona igual.

| Clave | Qué es |
| --- | --- |
| `Push:ClavePublica` | Clave pública P-256 en base64url. El navegador la usa para suscribirse. |
| `Push:ClavePrivada` | Clave privada. Es un secreto: nunca va en un archivo del repo. |
| `Push:Asunto` | Contacto para los servicios push: una URL `https://` (la del sitio) o un `mailto:`. |

Generar un par nuevo (desde la raíz del repo, solo usa Node):

```bash
node tools/push/generar-claves.mjs                                             # desarrollo (Push:Asunto = https://localhost:7062)
node tools/push/generar-claves.mjs --asunto https://cuentaclara.azurewebsites.net   # Azure
```

Imprime las dos claves y los comandos `dotnet user-secrets set` para guardarlas.

- **Desarrollo:** en `dotnet user-secrets` del proyecto de la API, con `Push:Asunto` = `https://localhost:7062`.
- **Azure:** en la configuración de la Web App, con otro par (no se reutiliza el de desarrollo):

  ```powershell
  $az = 'D:\Tools\azure-cli\bin\az.cmd'
  & $az webapp config appsettings set -g cuentaclara -n cuentaclara --settings `
    Push__ClavePublica=<pública> Push__ClavePrivada=<privada> Push__Asunto=https://cuentaclara.azurewebsites.net
  ```

  Cambiar la configuración reinicia la app (no tiene costo).

**Cambiar las claves** invalida todas las suscripciones: cada usuario tiene que volver a activar el push en Mi cuenta. Hacelo solo si la privada se filtró.

## Probar la PWA en local

El service worker solo existe en el build de producción, y ese build llama a la API en el mismo origen (`apiUrl: ''`). Para probarlo, la API sirve el build:

1. Cortar cualquier `ng serve` y una API vieja.
2. Build con la URL local (desde `packages/angular`):

   ```powershell
   $env:SITE_URL = 'https://localhost:7062'; npm run build
   ```

3. Arrancar la API sirviendo ese build (desde `api/CuentaClaraAPI`):

   ```powershell
   dotnet run --project CuentaClaraAPI --launch-profile https -- --webroot D:\CuentaClara\CuentaClaraApp\packages\angular\build --Uploads:Ruta D:\CuentaClara\CuentaClaraApp\api\CuentaClaraAPI\CuentaClaraAPI\wwwroot\uploads
   ```

4. Abrir https://localhost:7062/ (redirige al idioma guardado). Chrome y Edge muestran el ícono de instalar en la barra de direcciones.
5. Para probar el push hacen falta las claves de desarrollo en `user-secrets`, y dos navegadores (Chrome y Edge) con dos usuarios del mismo cliente: lo que guarda uno le llega al otro.
6. Para probar "versión nueva": con la app abierta, repetir el paso 2 (la API sirve los archivos nuevos sin reiniciar) y volver a la pestaña. Aparece la banda con "Actualizar".

En DevTools › Application › Service workers se ve el service worker de cada idioma; ahí también se puede simular "Offline".

Los e2e de la PWA (`npm run e2e:pwa`, en `packages/angular`) hacen el build con `SITE_URL=http://localhost:8080`, lo sirven con `http-server` y mockean la API. Con `npm run e2e:pwa -- --sin-build` reusan el build que ya está.

## Instalar la app

| Sistema | Cómo |
| --- | --- |
| Windows, macOS, Linux (Chrome o Edge) | Menú de usuario › "Instalar app", o el ícono de instalar de la barra de direcciones. |
| Android (Chrome) | Menú de usuario › "Instalar app", o el menú ⋮ › "Instalar app". |
| iPhone y iPad (Safari) | Compartir › "Agregar a inicio". Es la única forma de tener push en iOS (16.4 o más). |
| Firefox de escritorio | No instala PWA. La app funciona igual en el navegador, con push. |

Mi cuenta › App dice si la app ya está instalada o cómo instalarla en ese navegador.

## Activar el push en un dispositivo

Mi cuenta › Notificaciones › "Notificaciones en este dispositivo". El navegador pide permiso. Con el switch prendido, "Enviar una de prueba" manda un aviso a ese dispositivo.

- La suscripción es **del dispositivo y del usuario**. Al cerrar sesión se da de baja: en una PC compartida, quien entra después no recibe los avisos del anterior.
- Si el usuario cambia de idioma, la suscripción pasa al idioma nuevo (los avisos llegan en ese idioma).

## Problemas comunes

- **"Bloqueaste las notificaciones de CuentaClara."** El permiso quedó denegado y el navegador no lo vuelve a pedir. Se habilita desde el candado de la barra de direcciones › Notificaciones › Permitir, y se vuelve a prender el switch.
- **No aparece nada en Windows.** Revisar que "No molestar" (o "Asistente de concentración") esté apagado y que el navegador tenga permiso en Configuración › Sistema › Notificaciones.
- **iPhone sin el switch.** En iOS el push solo existe con la app instalada: primero Compartir › "Agregar a inicio", y después abrirla desde el ícono.
- **La prueba dice "No se pudo enviar la notificación de prueba."** El servicio push del navegador rechazó el envío. Justo después de activar, el de Chrome (FCM) puede tardar unos segundos en reconocer la suscripción nueva y responder que no existe: la API la borra (queda en el log como "venció y se borra") y la app la vuelve a registrar en la próxima carga. Esperar unos segundos, recargar y volver a probar; si sigue, desactivar y volver a activar el switch.
- **Un usuario no recibe nada.** Revisar en Mi cuenta que el tipo esté marcado, que su cliente no esté suspendido y que haya entrado en los últimos 30 días.

## Si un service worker queda roto

Si una versión publicada deja la app trabada en los navegadores que ya la tienen guardada, Angular trae `safety-worker.js`, que desinstala el service worker y deja la app funcionando sin caché:

1. En el build, copiar `safety-worker.js` encima de `ngsw-worker.js` en `build/es`, `build/en` y `build/pt`.
2. Publicar con `publicar-azure.ps1`.
3. Los navegadores lo toman en la siguiente visita (la API sirve `ngsw-worker.js` con `no-cache`).
4. Cuando el problema esté corregido, publicar un build normal: el service worker se vuelve a instalar.
