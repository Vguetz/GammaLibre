# Privacy policy · Política de privacidad

*English below · Español más abajo*

## English

GammaLibre has no ads, no analytics and no telemetry. It does not track what you do.

### What stays on your PC
- Your settings, presets, game profiles and hotkeys: `%APPDATA%\GammaLibre\config.json`.
- Your original NVIDIA vibrance value, so it can be restored: `%APPDATA%\GammaLibre\nvidia-original.json`.
- The interface language and, if you signed in, your session: in the app's WebView data folder.

### When the app connects to the internet

**On its own (both can be turned off in Settings):**
1. **Update check:** when the app opens and every 6 hours, it downloads a small file from GitHub (`github.com/Vguetz/GammaLibre/releases`) to see if there is a new version. GitHub receives your IP address, like any download.
2. **Per-game suggestions:** when a game comes to the foreground, the app asks the community gallery (Supabase) how many presets exist for it. It sends the name of the game's `.exe` (for example `cs2`). Nothing is stored about you.

**Only when you use these features:**
3. **Community gallery** (Supabase, `hfindnbqrzfcspcjfnvk.supabase.co`): opening the Community tab loads the public presets. Voting, saving or reporting a preset creates an anonymous account (a random ID, no personal data) so each person votes once.
4. **Sign in with Discord:** Discord shares your Discord user ID, display name and avatar with the gallery. They are shown as the author of the presets you publish.
5. **Publishing a preset:** the name, description, game, settings and, if you choose to take them, the before/after screenshots of your main monitor are **public**.
6. **Cloud backup:** if you press Save in the Cloud section, your presets, game profiles and hotkeys are stored in your account. Only you can read them.
7. **Donate:** opens the Ko-fi page in your browser.

The local Stream Deck API (`127.0.0.1:54330`) and the sign-in callback (`127.0.0.1:54329`) only listen on your own PC.

### Deleting your data
- You can delete your published presets from the app.
- To delete your account, cloud backup or anything else, open an issue at <https://github.com/Vguetz/GammaLibre/issues> and it will be removed.

### Third parties
- GitHub (updates and downloads): <https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement>
- Supabase (gallery and cloud backup): <https://supabase.com/privacy>
- Discord (sign-in): <https://discord.com/privacy>

---

## Español

GammaLibre no tiene publicidad, ni estadísticas, ni telemetría. No registra lo que hacés.

### Qué queda en tu PC
- Tus ajustes, presets, perfiles de juego y atajos: `%APPDATA%\GammaLibre\config.json`.
- Tu valor original de vibrance de NVIDIA, para poder restaurarlo: `%APPDATA%\GammaLibre\nvidia-original.json`.
- El idioma y, si entraste con Discord, tu sesión: en la carpeta de datos del WebView de la app.

### Cuándo se conecta a internet

**Por su cuenta (las dos cosas se pueden apagar en Ajustes):**
1. **Buscar actualizaciones:** al abrir la app y cada 6 horas baja un archivo chico de GitHub (`github.com/Vguetz/GammaLibre/releases`) para ver si hay una versión nueva. GitHub recibe tu dirección IP, como en cualquier descarga.
2. **Sugerencias por juego:** cuando un juego pasa a primer plano, la app le pregunta a la galería de la comunidad (Supabase) cuántos presets hay para ese juego. Envía el nombre del `.exe` (por ejemplo `cs2`). No se guarda nada sobre vos.

**Sólo cuando usás estas funciones:**
3. **Galería de la comunidad** (Supabase, `hfindnbqrzfcspcjfnvk.supabase.co`): al abrir la pestaña Comunidad se cargan los presets públicos. Al votar, guardar o reportar un preset se crea una cuenta anónima (un identificador al azar, sin datos personales) para que cada persona vote una sola vez.
4. **Entrar con Discord:** Discord le pasa a la galería tu identificador, tu nombre visible y tu avatar. Se muestran como autor de los presets que publiques.
5. **Publicar un preset:** el nombre, la descripción, el juego, los valores y, si elegís sacarlas, las capturas de antes y después de tu monitor principal son **públicos**.
6. **Copia en la nube:** si tocás Guardar en la sección Nube, tus presets, perfiles de juego y atajos se guardan en tu cuenta. Sólo vos podés leerlos.
7. **Donar:** abre la página de Ko-fi en tu navegador.

La API local para Stream Deck (`127.0.0.1:54330`) y la respuesta del login (`127.0.0.1:54329`) sólo escuchan en tu propia PC.

### Borrar tus datos
- Tus presets publicados los podés borrar desde la app.
- Para borrar tu cuenta, tu copia en la nube o cualquier otra cosa, abrí un issue en <https://github.com/Vguetz/GammaLibre/issues> y se elimina.

### Servicios de terceros
- GitHub (actualizaciones y descargas): <https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement>
- Supabase (galería y copia en la nube): <https://supabase.com/privacy>
- Discord (login): <https://discord.com/privacy>
