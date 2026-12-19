# Plugin de Stream Deck para GammaLibre

1. Cerrá el software de Stream Deck.
2. Copiá la carpeta `com.gammalibre.streamdeck.sdPlugin` a
   `%APPDATA%\Elgato\StreamDeck\Plugins\`.
3. Abrí Stream Deck: aparece la categoría **GammaLibre** con 4 acciones:
   - **Aplicar preset** (elegís cuál en el panel de la acción)
   - **Modo noche** (prende/apaga)
   - **Restablecer colores**
   - **Ajustar valor**: en una perilla (Stream Deck +) girás para mover gamma, brillo, contraste,
     exposición, sombras, vibrance o temperatura; apretar la perilla lo vuelve a lo normal.
     En una tecla, cada toque sube un paso.

GammaLibre tiene que estar abierta (aunque sea en la bandeja). El plugin le habla por
`http://127.0.0.1:54330`, que sólo acepta conexiones de tu propia PC.
