# Página de recuerdos

## Qué hay en esta carpeta

- **sitio/**: la página lista para publicar. Las fotos y videos van cifrados (AES-256-GCM). Sin la llave, en el servidor solo hay archivos ilegibles, y ni siquiera el HTML dice de quién es la página.
- **llave-privada.txt**: la llave. **Nunca la subas a internet ni a un repositorio.** Guárdala: la necesitas para agregar fotos sin cambiar el link.
- **herramientas/**: los scripts para volver a generar el sitio.
- **_trabajo/**: archivos temporales que usé para revisar las fotos. Puedes borrar esta carpeta.

## Publicar en Railway

Esta carpeta ya trae lo necesario: un `Dockerfile` que sirve la carpeta `sitio` con Caddy (con los encabezados de privacidad) y un `.gitignore` que deja **fuera** `llave-privada.txt`.

El sitio pesa unos 190 MB, demasiado para `railway up` (el CLI suele fallar con subidas grandes). Lo más confiable es un repositorio privado de GitHub:

1. Dentro de esta carpeta:

   ```
   git init
   git add .
   git status        # confirma que llave-privada.txt NO aparece
   git commit -m "Página de recuerdos"
   ```

2. Crea un repositorio **privado** en GitHub con un nombre neutro y súbelo (`git remote add origin ...` y `git push -u origin main`).
3. En Railway: **New Project → Deploy from GitHub repo** → elige el repositorio. Railway detecta el `Dockerfile` solo.
4. En el servicio: **Settings → Networking → Generate Domain**.
5. El link para compartir es ese dominio + `#` + el contenido de `llave-privada.txt`:

   ```
   https://tu-servicio.up.railway.app/#LA_LLAVE
   ```

Cada vez que hagas `git push`, Railway vuelve a publicar. Aunque alguien llegara a ver el repositorio, solo encontraría archivos cifrados.

## Alternativa: Cloudflare Pages (gratis)

1. Entra a dash.cloudflare.com con tu cuenta.
2. Ve a **Workers & Pages → Create → Pages → Upload assets**.
3. Ponle al proyecto un nombre neutro que no revele de quién es la página (por ejemplo `album-k7q2`).
4. Arrastra la carpeta **sitio** completa y publica.

   O desde la terminal, dentro de esta carpeta:

   ```
   npx wrangler pages deploy sitio --project-name=album-k7q2
   ```

5. El link para compartir es la dirección del proyecto + `#` + el contenido de `llave-privada.txt`:

   ```
   https://album-k7q2.pages.dev/#LA_LLAVE
   ```

   Comparte ese link completo. Si alguien abre la dirección sin la parte del `#`, solo ve "Esta página es privada".

## Agregar fotos o videos

Necesitas en tu Mac: `brew install ffmpeg` y `pip3 install pillow pillow-heif`.

1. Pon las fotos y videos **nuevos** en una carpeta.
2. Desde `herramientas/`:

   ```
   python3 procesar.py /ruta/a/las/fotos-nuevas /tmp/recuerdos-opt
   node agregar.mjs /tmp/recuerdos-opt ../sitio ../llave-privada.txt
   ```

   `agregar.mjs` cifra solo lo nuevo y lo suma a lo que ya hay. Si una foto ya estaba, la salta. (`cifrar.mjs` vuelve a armar todo desde cero; úsalo solo si quieres reconstruir la página completa.)

3. Vuelve a publicar (en Railway: `git add . && git commit -m "Nuevas fotos" && git push`). El link sigue siendo el mismo.

Para cambiar los nombres que salen en la página, edita `herramientas/config.json`.

## Si el link llega a quien no debía

Borra `llave-privada.txt`, corre otra vez `cifrar.mjs` (crea una llave nueva) y vuelve a publicar. El link viejo deja de funcionar. Después comparte el nuevo solo con quien quieras.

## Detalles de privacidad

- Las fotos y videos se publican sin metadatos: se quitaron la ubicación GPS y los datos del celular o la cámara. La fecha de cada recuerdo solo existe dentro del índice cifrado.
- La llave va después del `#`. Esa parte del link nunca se envía al servidor ni queda en los registros del hosting.
- La página pide a los buscadores que no la indexen y no envía la dirección a otros sitios.
- Quien tenga el link puede ver, descargar o tomar pantallazos de las fotos. La privacidad es frente a extraños, no frente a quienes tienen acceso.
