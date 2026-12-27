# Guía de activación — Integración con Google Forms de Nutri Health

**Para la sesión guiada con Alex.** La app ya trae todo el código: la pantalla
«Formularios de Google» (Más opciones → Formularios), la Edge Function
`google` y la migración de tablas. Mientras no se haga esta activación, la
app muestra con honestidad «La conexión con Google aún no está activada» y
nada se rompe.

La activación se hace **una sola vez** y tiene tres partes: Google Cloud
(cuenta de Alex), Supabase (pegar la migración, desplegar la función y
capturar los secretos) y la prueba dentro de la app. Ningún secreto se
manda por chat: el ID y el secreto del cliente OAuth se copian de Google
Cloud **directo** a los secretos de Supabase.

Archivos de esta carpeta que se usan aquí:

- `migracion-google-forms.sql` — las tres tablas de la función.
- `functions/google/index.ts` — la Edge Function completa.

---

## Parte A — Google Cloud Console (la cuenta de Alex)

1. Entra a <https://console.cloud.google.com> con la cuenta de Google que
   administrará la plataforma.
2. Arriba, en el selector de proyectos, elige **Proyecto nuevo**:
   - Nombre: `Nutri Health`
   - Crear. Espera a que quede seleccionado ese proyecto.
3. Menú **APIs y servicios → Biblioteca**. Busca y **habilita** estas dos:
   - **Google Forms API**
   - **Google Drive API**
4. Menú **APIs y servicios → Pantalla de consentimiento de OAuth**:
   - Tipo de usuario: **Externo** → Crear.
   - Nombre de la aplicación: `Nutri Health`
   - Correo de asistencia al usuario: el de Alex.
   - Datos de contacto del desarrollador: el mismo correo.
   - Guardar y continuar.
   - En el paso **Permisos/Ámbitos**: «Agregar o quitar permisos» →
     escribir y marcar estos tres:
     - `https://www.googleapis.com/auth/forms.body`
     - `https://www.googleapis.com/auth/forms.responses.readonly`
     - `https://www.googleapis.com/auth/drive.file`
   - Guardar y continuar hasta terminar.
   - **Publicar la app**: en la misma pantalla de consentimiento, botón
     **«Publicar aplicación»**. Esto importa: en modo de *prueba* los
     tokens de acceso de Google **caducan a los 7 días** y cada
     nutriólogo tendría que reconectar su cuenta cada semana. Publicada,
     la conexión es permanente.
     - Nota honesta: estos permisos son «sensibles» para Google. Si algún
       día se abre el registro a muchos nutriólogos desconocidos, Google
       puede pedir una **verificación** de la app. Mientras la usen
       cuentas conocidas, al conectar aparecerá la advertencia «Google no
       verificó esta app»: se avanza con **«Configuración avanzada» →
       «Ir a Nutri Health»**. Es la app propia; es seguro.
5. Menú **APIs y servicios → Credenciales → Crear credenciales → ID de
   cliente de OAuth**:
   - Tipo de aplicación: **Aplicación web**
   - Nombre: `Nutri Health Web`
   - **Orígenes de JavaScript autorizados** → Agregar URI:
     `https://nutri-health-drab.vercel.app`
   - **URI de redireccionamiento autorizados** → Agregar URI (cópialo
     exacto, sin diagonal al final):
     `https://kjemhtuleasglgozkjvh.supabase.co/functions/v1/google/callback`
   - **Crear.** Google muestra el **ID de cliente** y el **Secreto de
     cliente**: déjalos en esa pantalla, se copian en la Parte B.

## Parte B — Supabase (proyecto de Nutri Health)

1. **Tablas.** SQL Editor → New query → pega TODO el contenido de
   `migracion-google-forms.sql` → **Run**. Debe decir «Success. No rows
   returned». Crea `google_conexiones` (el token vive ahí, sin acceso
   desde la app), `google_formularios` y `google_envios`, cada una con su
   RLS por dueño.
2. **La función.** Edge Functions → **Deploy a new function**:
   - Nombre exacto: `google`
   - Pega TODO el contenido de `functions/google/index.ts`.
   - **Desactiva «Verify JWT»** para esta función. Es a propósito: el
     retorno de Google llega al navegador sin JWT, y la función valida la
     sesión del usuario a mano en cada acción (igual que el webhook de
     Mercado Pago valida su firma).
   - Deploy.
3. **Los secretos.** Project Settings → Edge Functions → **Secrets** →
   Add new secret, dos veces:
   - Nombre `GOOGLE_CLIENT_ID` — valor: el ID de cliente de la Parte A.
   - Nombre `GOOGLE_CLIENT_SECRET` — valor: el secreto de cliente.
   
   (Se pegan aquí, directo desde Google Cloud. Nunca por chat ni en el
   código: la función los lee solo del entorno del servidor.)
4. **Comprobación.** Abre en el navegador:
   `https://kjemhtuleasglgozkjvh.supabase.co/functions/v1/google`
   Debe responder: `{"ok":true,"funcion":"google","configurado":true}`.
   Si dice `"configurado":false`, falta alguno de los dos secretos.

## Parte C — Probar dentro de la app

1. Entra a Nutri Health → menú lateral → **Más opciones → Formularios**.
   La tarjeta de conexión ya no dirá «aún no está activada»: mostrará el
   botón **Conectar con Google**.
2. Conéctate con una cuenta de Google de prueba: acepta los permisos
   (si sale la advertencia de app no verificada: **Configuración
   avanzada → Ir a Nutri Health**). Al volver, la app abre la pantalla de
   Formularios con el aviso «Tu cuenta de Google quedó conectada».
3. Crea un formulario desde la plantilla **Seguimiento** → aparece en
   «Mis formularios» → **Copiar enlace** → ábrelo en otra ventana: es el
   formulario real, en el Drive de la cuenta conectada.
4. Desde la ficha de un paciente de prueba, herramienta **Formularios de
   Google → Enviar**: llega el WhatsApp con el enlace y el envío queda
   anotado en su ficha. Responde el formulario y, en la pantalla de
   Formularios, **Respuestas** lo muestra dentro de la app con la
   etiqueta del paciente.

## Problemas frecuentes

- **«La conexión con Google aún no está activada» en la app** → la
  función no está desplegada o faltan los secretos (repite la
  comprobación de la Parte B, paso 4).
- **Error `redirect_uri_mismatch` en Google** → el URI de redirección de
  la credencial no coincide carácter por carácter con
  `https://kjemhtuleasglgozkjvh.supabase.co/functions/v1/google/callback`
  (sin diagonal final, sin espacios).
- **La conexión se cae cada semana** → la pantalla de consentimiento
  quedó en modo de prueba: publícala (Parte A, paso 4) y vuelve a
  conectar la cuenta.
- **Un nutriólogo no puede conectar** → su cuenta entra por la misma
  pantalla; si Google muestra la advertencia de app no verificada, se
  avanza por «Configuración avanzada». No hay que agregar «usuarios de
  prueba» una vez publicada la app.
- **Las respuestas no aparecen** → el formulario se responde con el
  enlace de «Copiar enlace»; las respuestas se leen de la cuenta que lo
  creó. Si el nutriólogo desconecta y conecta OTRA cuenta, los
  formularios de la cuenta anterior ya no serán legibles desde la app
  (siguen existiendo en el Drive de su dueña).

## Qué NO hace esta fase (a propósito)

- No importa respuestas a los campos del expediente automáticamente:
  las respuestas se **muestran** junto a la ficha (por correo o nombre)
  y el nutriólogo decide qué captura.
- No lee formularios que no se hayan creado desde la app: el permiso
  `drive.file` solo alcanza los archivos que la propia app crea.
- La herramienta anterior de «Pre-Consulta» (un enlace pegado a mano en
  Ajustes) sigue funcionando igual; esta integración la supera, no la
  rompe.
