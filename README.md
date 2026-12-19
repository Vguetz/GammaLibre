# GammaLibre

**Gamma, brillo, contraste, vibrance y color de tu pantalla, ajustados mientras jugás. Gratis y de código abierto.**

👉 **[Descargar para Windows](https://github.com/Vguetz/GammaLibre/releases/latest)** · [Página](https://vguetz.github.io/GammaLibre/) · [Donar](https://ko-fi.com/lucasgomez38167)

![GammaLibre](site/app.png)

## Qué hace

- **Presets de un clic:** Normal, Ver en lo oscuro, Competitivo, Cálido… y los tuyos.
- **Perfiles por juego:** abrís el juego y se aplica su preset; Alt+Tab y vuelve lo normal.
- **Exposición, gamma, brillo, contraste, sombras, luces, levantar negros, temperatura, tinte y RGB.**
- **Curva editable** por canal.
- **Vibrance de NVIDIA** (NVAPI). En AMD/Intel, saturación por software.
- **Filtros:** blanco y negro y modos para daltonismo (protan, deutan, tritan).
- **Luz azul** con horario automático (atardecer o fijo).
- **Galería de la comunidad** (Supabase + login con Discord): presets por juego con foto de antes y después.
- **Códigos para compartir** (`OG1-…`) e **importar/exportar `.cube`** (para OBS).
- **Atajos** de teclado y botones laterales del mouse. **Plugin de Stream Deck.**
- **Brillo, contraste y nitidez del monitor** por DDC/CI.
- **HDR:** detecta HDR y aplica los ajustes con la matriz de color de Windows.
- **Se actualiza sola** desde GitHub Releases.

No se inyecta en los juegos: usa la rampa de gamma de Windows, NVAPI y la lupa de Windows.

## Compilar

Requisitos: Node 22+, Rust estable, Windows 10/11 (WebView2).

```bash
cd app
npm install
npm run app            # modo desarrollo
npx tauri build        # instalador en app/src-tauri/target/release/bundle/nsis/
```

Para la galería, creá `app/.env.local` con `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` (valores públicos).

## Publicar una versión

En GitHub → **Actions → Publicar versión → Run workflow** y escribí la versión (ej. `2.1.0`).
El workflow sube la versión, compila, firma la actualización y crea el Release con `latest.json`.
Las apps instaladas la detectan solas.

## Estructura

| Carpeta | Qué hay |
| --- | --- |
| `app/src` | Interfaz (React + motion) |
| `app/src-tauri/src` | Backend en Rust: gamma, NVAPI, matriz de color, DDC/CI, atajos, API local |
| `app/supabase` | Migraciones de la base de la galería |
| `app/streamdeck` | Plugin de Stream Deck (habla con `127.0.0.1:54330`) |
| `site` | Landing (GitHub Pages) |

## Licencia

Copyright © 2026 Vguetz.

GammaLibre es software libre: podés usarlo, estudiarlo, modificarlo y redistribuirlo bajo los términos de la [GNU General Public License v3](LICENSE) (o, si preferís, cualquier versión posterior). Cualquier copia o versión modificada que se distribuya tiene que publicarse también bajo GPL v3, con su código fuente completo.

Hasta la versión 2.1.0 la app se llamaba **OpenGamma** y se publicó bajo licencia MIT; desde la 2.2.0 se llama GammaLibre y el código es GPL v3.

No está afiliada a NVIDIA, AMD, Valve ni a ningún juego.

### Privacidad y firma de código

- [Política de privacidad](PRIVACY.md): qué datos usa la app y cuándo se conecta a internet.
- [Code signing policy](CODE_SIGNING.md): cómo se compilan y firman las versiones.

### Nombre y logo

La licencia cubre el código, no la marca. El nombre "GammaLibre" y el logo identifican la versión oficial: si publicás una versión modificada, usá otro nombre y otro logo, y no la presentes como la oficial. Podés decir que está basada en GammaLibre.

## Traducciones

La app está en 17 idiomas. El texto en español es la clave (`t("...")` en el código) y cada idioma vive en `app/src/locales/<idioma>.json`.

- Para corregir una traducción, editá `app/scripts/i18n/tx/<idioma>.txt` (una línea por texto, en el mismo orden que `keys.json`) y corré `python app/scripts/i18n/build.py`.
- Si agregás textos nuevos a la interfaz, envolvelos con `t("...")`, sumalos al final de `keys.json` y agregá la línea en cada `tx/*.txt`.
