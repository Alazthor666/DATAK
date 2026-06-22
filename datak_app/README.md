# DATAK Inmobiliaria · Captación — App de campo

App instalable en tu celular para llenar la ficha de captación de clientes
sin papel, con la identidad institucional de DATAK Inmobiliaria, y generar
Excel y Word automáticamente.

## ¿Qué hace?

- El formulario de captación en 5 secciones, con la imagen y colores
  oficiales de DATAK Inmobiliaria (oro, arena, azul mar profundo, negro
  carbón, blanco hueso).
- Autocompleta colonias de Gómez Palacio, Lerdo y Torreón mientras escribes.
  Si no aparece la colonia, puedes darla de alta con el botón
  **"+ Agregar nueva colonia"** (nombre, ciudad y estado) — queda marcada
  como **pendiente de validación** hasta que se revise.
- Mapa interactivo (OpenStreetMap) para marcar la ubicación exacta de la
  propiedad, con botón de "Mi ubicación" y generación automática del link
  de Google Maps.
- Tipo de propiedad: Casa, Departamento, Terreno, Comercial u Otro.
- Escrituras con 3 estados: Escriturado / En proceso / Sin escrituras.
- Estacionamiento (con cantidad de autos), Patio y Jardín.
- Adeudos de agua/luz/predial solo como Sí/No (sin montos).
- Guarda cada ficha en tu teléfono (funciona sin internet).
- Con un botón genera: Excel de la ficha, Word de la ficha (listo para
  imprimir, con el mismo diseño institucional), o el Excel acumulativo con
  todos los clientes.
- Respaldo automático en Google Drive (opcional, ver abajo).

## Instalación en tu Android (como app, sin Google Play)

1. Sube esta carpeta completa a un hosting gratuito de archivos estáticos:
   - **Netlify Drop** (arrastras la carpeta a netlify.com/drop, sin cuenta)
   - **GitHub Pages** o **Cloudflare Pages**
2. Abre el link resultante en Chrome en tu Android.
3. Menú ⋮ de Chrome → **"Instalar app"** o **"Agregar a pantalla de inicio"**.
4. El ícono de DATAK queda en tu pantalla de inicio, abre a pantalla
   completa, y funciona sin internet una vez cargada la primera vez
   (excepto el mapa, que necesita internet para mostrar las calles).

> Nota: los navegadores solo permiten instalar como app un sitio servido
> por **HTTPS**. Cualquiera de los hostings de arriba ya da HTTPS gratis.

## Uso diario

1. Abre la app, llena la ficha del cliente.
2. Marca la ubicación de la propiedad en el mapa (toca el punto exacto, o
   usa "Mi ubicación" si estás ahí mismo).
3. Si la colonia no aparece, usa "+ Agregar nueva colonia".
4. Presiona **Guardar**.
5. Presiona **XLS** o **Word** si quieres ese documento de inmediato.
6. En **Clientes** ves todas las fichas guardadas, buscas por nombre o
   colonia, y tocas una para editarla.
7. En **Ajustes** descargas la base de datos completa en Excel cuando
   quieras.

## Sobre las colonias "pendientes de validación"

Cuando un asesor agrega una colonia que no estaba en el catálogo, queda
guardada en el teléfono de ese asesor marcada como pendiente. Por ahora la
validación es informativa (aparece el contador en Ajustes); si más adelante
se centraliza la base de datos en un servidor de DATAK (ver siguiente
sección), ahí es donde tendría sentido que un administrador apruebe o
rechace esas colonias antes de que se sumen al catálogo oficial de todos
los asesores.

## Sistema de usuarios / asesores con base de datos centralizada

Esto **no está incluido en esta app** porque es un proyecto distinto: requiere
un servidor con base de datos, login con roles, y sincronización en tiempo
real entre los teléfonos de todos los asesores. Esta app, tal como está,
guarda los datos en el teléfono de cada asesor (con respaldo opcional a su
propio Google Drive), pero no los centraliza automáticamente en un solo
lugar para todos.

Si se decide construir esa parte, las opciones típicas son:
- Un backend ligero (ej. Firebase, Supabase) al que, si se configura, esta
  misma app se puede conectar sin rehacer el formulario.
- Una aplicación administrativa aparte para que DATAK revise captaciones,
  apruebe colonias pendientes, y administre asesores.

## Activar el respaldo en Google Drive (opcional, un solo paso)

1. Ve a [Google Cloud Console](https://console.cloud.google.com/).
2. Crea un proyecto nuevo (gratis).
3. "APIs y servicios" → "Pantalla de consentimiento OAuth" → configúrala
   como app externa.
4. "Credenciales" → "Crear credenciales" → "ID de cliente de OAuth" → tipo
   **Aplicación web** → agrega el dominio de tu hosting en "Orígenes de
   JavaScript autorizados".
5. Copia el Client ID generado.
6. Abre `app.js`, busca:
   ```js
   const GOOGLE_CLIENT_ID = "";
   ```
   y pega tu Client ID entre las comillas.
7. Vuelve a subir la app actualizada a tu hosting.

Mientras no lo configures, puedes respaldar manualmente con "Descargar
base de datos (Excel)" y subir ese archivo a Drive a mano.

## Archivos del proyecto

```
index.html             → estructura de la app (formulario, listas, ajustes)
app.js                  → toda la lógica (mapa, colonias, guardado, Excel, Word, Drive)
colonias.js             → catálogo de colonias de la Comarca Lagunera
manifest.webmanifest    → hace la app instalable
service-worker.js       → hace la app funcionar sin internet
brand/                  → logo oficial de DATAK Inmobiliaria (dos variantes)
icons/                  → íconos de la app generados a partir del logo
lib/                    → librerías: xlsx (Excel), docx (Word), leaflet (mapa)
```

## Privacidad de los datos

Toda la información (incluyendo NSS y contraseñas de Mi Cuenta Infonavit) se
guarda únicamente en el almacenamiento local de tu teléfono, salvo que
conectes el respaldo en Google Drive — en ese caso se sube solo el archivo
Excel a tu propia cuenta de Drive.
