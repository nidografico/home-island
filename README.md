<p align="center">
  <img src="resources/icon.png" width="120" alt="Home Island" />
</p>

<h1 align="center">Home Island</h1>

<p align="center">
  Una isla dinámica de código abierto para <b>Windows</b> y <b>macOS</b>.<br/>
  Música, letra y búsqueda de canciones, todo en una misma pantalla y sin salir de la isla.
</p>

<p align="center">
  <a href="https://github.com/nidografico/home-island/releases/download/v0.1.26/HomeIsland-Setup-0.1.26.exe">
    <img src="https://img.shields.io/badge/Descargar-Windows-0078D6?style=for-the-badge&logo=windows11&logoColor=white" alt="Descargar para Windows" />
  </a>
  <a href="https://github.com/nidografico/home-island/releases/download/v0.1.26/HomeIsland-0.1.26-arm64.dmg">
    <img src="https://img.shields.io/badge/Descargar-macOS%20Apple%20Silicon-000000?style=for-the-badge&logo=apple&logoColor=white" alt="Descargar para macOS (Apple Silicon)" />
  </a>
  <a href="https://github.com/nidografico/home-island/releases/download/v0.1.26/HomeIsland-0.1.26-x64.dmg">
    <img src="https://img.shields.io/badge/Descargar-macOS%20Intel-555555?style=for-the-badge&logo=apple&logoColor=white" alt="Descargar para macOS (Intel)" />
  </a>
</p>

<p align="center">
  <a href="https://github.com/nidografico/home-island/releases/latest">Todas las versiones</a> ·
  <a href="#desarrollo">Desarrollo</a> ·
  <a href="#-apoya-el-proyecto">Donar ☕</a>
</p>

---

## Capturas

<p align="center">
  <img src="docs/screenshots/reproductor.png" width="760" alt="Reproductor con volumen, repetir y botón para quitar la música" />
</p>

<p align="center"><b>Música, letra y búsqueda en una misma pantalla.</b></p>

### 🔎 Buscar sin salir de la isla

<p align="center">
  <img src="docs/screenshots/buscar.gif" width="720" alt="Escribir en el buscador y ver los resultados dentro de la isla" />
</p>
<p align="center">
  <img src="docs/screenshots/buscar.png" width="760" alt="Resultados de búsqueda de YouTube Music dentro de la isla" />
</p>

### ⚙️ Ajustes

<p align="center">
  <img src="docs/screenshots/ajustes.png" width="760" alt="Ajustes rediseñados: apoyo al proyecto y servicio de música" />
</p>

### 🗓️ Isla cerrada y Agenda

<p align="center">
  <img src="docs/screenshots/cerrada.png" width="420" alt="Isla cerrada, junto a la cámara" />
</p>
<p align="center">
  <img src="docs/screenshots/agenda.png" width="760" alt="Agenda: próximos eventos del calendario" />
</p>

---

## Qué hace

- **🏝️ Isla en la parte superior de la pantalla.** Pasa el cursor para abrirla y retíralo para cerrarla. Si haces clic dentro, queda abierta hasta que hagas clic fuera o pulses Esc. En las Mac con notch se funde con él, y en Windows flota en la parte superior central.
- **🎧 Música.** Muestra la canción que suena, con carátula, progreso y controles (anterior, reproducir/pausa, siguiente y adelantar o retroceder).
  - En **macOS** controla Spotify y Música (Apple Music), y también YouTube y otros sitios en Safari, Chrome, Edge o Firefox, además de cualquier app que aparezca en "Reproduciendo ahora".
  - En **Windows** controla cualquier app que use los controles multimedia del sistema: Spotify, Chrome, Edge, el Reproductor multimedia y otras.
  - En el reproductor también tienes **volumen**, **repetir** y un botón para **quitar la música** (apagar lo que suena dentro de la isla, como YouTube Music, sin tener que ir al servicio).
- **🔋 Vistazos.** Batería y carga, clima (escribe tu ciudad en Ajustes), un **HUD de volumen** al subir o bajarlo y, con la URL iCal de tu calendario, una pestaña **Agenda** con tus próximos eventos.
- **🎚️ Tamaño de la isla.** Elige en Ajustes entre **Compacta**, **Normal** o **Grande**.
- **🎧 Aviso de Bluetooth.** Opcional: la isla avisa al conectar o desconectar un accesorio Bluetooth (auriculares, altavoz…).
- **🎼 Todo en una pantalla.** Música, **Letra** y **Buscar** están juntos en la misma pantalla: *Letra* es un botón que muestra la letra de lo que suena y *Buscar* abre el buscador debajo del reproductor, sin cambiar de pestaña.
- **🎤 Letra.** La letra sincronizada (de [LRCLIB](https://lrclib.net)) avanza con la canción; con un clic en una línea saltas a ese momento. La isla cerrada muestra la línea que se está cantando o el título.
- **💙 Donar.** Si Home Island te sirve, puedes apoyar el proyecto con PayPal desde el botón del corazón (arriba) o desde Ajustes.
- **↔️ Mueve la isla.** Está fija por defecto; actívalo con clic derecho → *Permitir mover la isla* y arrástrala desde la pastilla o desde un espacio vacío de la barra de pestañas. Si la sueltas cerca del centro superior vuelve a encajar en el notch; también puedes usar *Centrar isla* en el menú del clic derecho.
- **🎵 Tu servicio de música.** En el modo config eliges con qué escuchas:
  - **YouTube Music** (gratis): buscas y escuchas dentro de la isla, solo música. Sigue sonando con la isla cerrada.
  - **Spotify**: das acceso con tu cuenta en el navegador; buscas en la isla y suena en la app de Spotify (en macOS funciona con cuentas gratis; en Windows, controlar la reproducción requiere Premium).
  - **Apple Music** (macOS): controla la app Música.
- **🔎 Búsqueda simple.** Un solo campo: escribes y los resultados salen del servicio elegido, con tus canciones del equipo primero.
- **📁 Carpetas, accesos directos y estante.**
  - Suelta carpetas en la barra de accesos directos para tenerlas a un clic; se exploran dentro de la isla.
  - Arrastra archivos a la isla para guardarlos en el estante, y arrástralos de vuelta a cualquier app.
  - Explora tus carpetas favoritas, abre archivos y reproduce audio desde la propia isla.
- **🔔 Notificaciones en la isla.** Las notificaciones de las demás apps (Chrome, Mail, WhatsApp…) aparecen en la isla unos segundos y luego vuelve la música. Un clic abre la app que la envió.
  - **macOS:** activa Home Island en *Ajustes del Sistema → Privacidad y seguridad → Acceso total al disco* y reiníciala.
  - **Windows:** no necesita permisos.
  - Para que **solo** salgan en la isla, desactiva los banners del sistema en cada app (macOS: estilo *Ninguno*; Windows: *Mostrar banners de notificación* desactivado) y deja activo el centro de notificaciones.
- **⚙️ Modo config.** Al abrirla por primera vez, un asistente pide los permisos necesarios: notificaciones, control de música (Automatización en macOS) y carpetas de música. Puedes volver a abrirlo desde **Ajustes**, con clic derecho sobre la isla o desde el icono de la barra de menús o de la bandeja.
- **🖱️ Clic derecho sobre la isla.** Abre el menú con Ajustes, Modo config, Buscar actualizaciones, Reiniciar y **Salir**. También puedes salir con Cmd+Q (Ctrl+Q en Windows) con la isla abierta.
- **⬆️ Actualizaciones desde GitHub.** La app busca versiones nuevas en GitHub Releases.

## Instalación

Descarga el instalador desde [Releases](https://github.com/nidografico/home-island/releases/latest):

| Sistema | Archivo |
| --- | --- |
| macOS (Apple Silicon) | `HomeIsland-x.y.z-arm64.dmg` |
| macOS (Intel) | `HomeIsland-x.y.z-x64.dmg` |
| Windows | `HomeIsland-Setup-x.y.z.exe` |

### macOS: primer arranque

Home Island no está firmada con una cuenta de Apple Developer, así que macOS la bloqueará la primera vez. Después de moverla a *Aplicaciones*, ejecuta:

```bash
xattr -dr com.apple.quarantine "/Applications/Home Island.app"
```

Sin firma, las actualizaciones en macOS no se instalan solas: la app te avisa y abre la página de la versión nueva.

### Windows: SmartScreen

Si aparece "Windows protegió tu PC", haz clic en **Más información → Ejecutar de todas formas**. En Windows, las actualizaciones se descargan e instalan automáticamente al cerrar la app.

## Permisos

| Permiso | macOS | Windows |
| --- | --- | --- |
| Notificaciones | El sistema pregunta la primera vez (botón *Permitir* en el modo config). | Configuración → Sistema → Notificaciones |
| Control de música | Ajustes del Sistema → Privacidad → **Automatización** | No hace falta |
| Carpetas | Se concede al elegir cada carpeta | No hace falta |
| Notificaciones de otras apps | Ajustes del Sistema → Privacidad y seguridad → **Acceso total al disco** | No hace falta |

## Conectar tu cuenta de YouTube Music (opcional, una sola vez)

Buscar y escuchar en la isla funciona sin cuenta. Con tu cuenta ves tus listas y tus «me gusta». El acceso se da en el **navegador predeterminado** del equipo, que es lo que Google exige a las apps de escritorio:

1. En [Google Cloud](https://console.cloud.google.com/), crea un proyecto y activa la **YouTube Data API v3**.
2. En *Pantalla de consentimiento de OAuth*, añade tu correo como usuario de prueba.
3. En *Credenciales*, crea un **ID de cliente de OAuth** de tipo **App de escritorio**.
4. Pega el ID y el secreto en Home Island (Ajustes → Servicio de música → YouTube Music), o ponlos en `DEFAULT_GOOGLE_CLIENT_ID` / `DEFAULT_GOOGLE_CLIENT_SECRET` en `src/main/google.ts`.
5. Pulsa **Cuenta** en la pestaña Buscar: se abre el navegador para iniciar sesión y dar acceso.

El reproductor de la isla no comparte la sesión del navegador, así que reproduce sin tu cuenta (sin las ventajas de Premium).

## Conectar Spotify (una sola vez)

Spotify exige que cada app esté registrada:

1. Entra a [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) y crea una app.
2. En *Redirect URIs* agrega `http://127.0.0.1:43821/callback` y marca *Web API*.
3. Copia el **Client ID** y pégalo en Home Island (modo config → Tu música → Spotify), o ponlo en `DEFAULT_SPOTIFY_CLIENT_ID` dentro de `src/main/spotify.ts` para que quien instale no tenga que hacerlo.
4. Pulsa **Conectar con Spotify**: se abre el navegador para iniciar sesión y dar acceso.

Mientras la app de Spotify esté en *modo desarrollo*, solo pueden conectarse las cuentas que agregues en el panel (hasta 25).

## Desarrollo

Requisitos: Node.js 20 o superior.

```bash
git clone https://github.com/nidografico/home-island.git
cd home-island
npm install
npm run dev
```

> Si `npm run dev` dice que falta Electron (npm 11 puede bloquear los scripts de instalación), ejecuta `node node_modules/electron/install.js`.

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Abre la app con recarga en caliente |
| `npm run typecheck` | Revisa los tipos de TypeScript |
| `npm run dist:mac` | Genera el `.dmg` en `release/` |
| `npm run dist:win` | Genera el instalador `.exe` en `release/` |

### Estructura

```
src/
  main/            Proceso principal de Electron
    index.ts       Ventana de la isla, bandeja, IPC
    media/         Control de música: mac.ts (AppleScript) y windows.ts (SMTC vía PowerShell)
    search.ts      Biblioteca local e iTunes
    files.ts       Carpetas y estante
    permissions.ts Modo config y Ajustes del Sistema
    updater.ts     Actualizaciones desde GitHub Releases
  preload/         API segura `window.island`
  renderer/        Interfaz en React
  shared/          Tipos compartidos
```

## Publicar una versión

Las versiones se manejan desde GitHub. Al subir una etiqueta `v*`, GitHub Actions compila en macOS y Windows y publica los instaladores en Releases:

```bash
npm version patch        # o minor / major
git push --follow-tags
```

La app instalada detecta la nueva versión por sí sola.

## ☕ Apoya el proyecto

Home Island es **gratis y de código abierto**. Si te sirve y quieres que siga creciendo, me ayudas muchísimo con un café.

<p align="center">
  <a href="https://github.com/nidografico">
    <img src="https://github.com/nidografico.png" width="96" alt="nidografico" style="border-radius:50%" />
  </a>
</p>
<p align="center">
  Hecho con 💙 por <a href="https://github.com/nidografico"><b>@nidografico</b></a>
</p>
<p align="center">
  <a href="https://www.paypal.com/donate/?business=ericksuarezdo%40gmail.com&no_recurring=0&item_name=Apoyar%20el%20desarrollo%20de%20Home%20Island&currency_code=USD">
    <img src="https://img.shields.io/badge/Regálame%20un%20café-PayPal-FFDD00?style=for-the-badge&logo=paypal&logoColor=003087" alt="Regálame un café" />
  </a>
</p>

## Licencia

[MIT](LICENSE). Inspirada en la idea de la isla dinámica y en proyectos como [Boring Notch](https://github.com/TheBoredTeam/boring.notch); el código de Home Island es original.
