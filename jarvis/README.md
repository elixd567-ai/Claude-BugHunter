# Jarvis holo mesa

Página web en español estilo Jarvis: seguimiento de manos con la cámara, paneles holográficos, voz y figuras 3D con archivo STL.

    cd jarvis && python3 -m http.server 8000

Abre `http://localhost:8000` en Chrome. Las preguntas libres y "¿Qué ves?" solo funcionan cuando la página está publicada como artifact en claude.ai; las órdenes de pantalla funcionan en los dos sitios.

`lib/` contiene MediaPipe Tasks Vision 0.10.21 y el modelo Hand Landmarker, de Google, con licencia Apache 2.0.

## Colombia y voz

- Panel **Colombia**: hora, festivos, sol y Carnaval se calculan en `colombia.js`. Clima, TRM, pico y placa y noticias se buscan en internet con Claude al tocar Actualizar.
- Las frases fijas de `voz/` se generaron con ElevenLabs (elevenlabs.io), plan gratuito: uso no comercial y con atribución. No imitan a ningún actor.

## Traje

"Ponme el traje" (o la frase que elijas: "mi frase es …") arma la **Centella**, una armadura de diseño original. "Open the mask" / "close the mask", "dispara", "rayo del pecho" y "quita el traje". Cerrar el puño y abrir la mano dispara. `lib/pose_landmarker_lite.task` es de MediaPipe (Apache 2.0).
