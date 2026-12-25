# Paisaje de Marte con Vite + Three.js

## Context
Primer paso de la simulación de Perseverance: un paisaje marciano cinematográfico, visible en vivo en el navegador de Cursor desde muy pronto. Incluye una revisión automática (`npm run check`). El rover queda fuera de este paso.

Entorno revisado: Node 26, npm 11, Chrome instalado, puerto 5173 libre. La carpeta solo contiene `CLAUDE.md`, que no se toca.

## Paso 0: guardar el plan
Copiar este plan a `/Users/sebastian/Documents/PLATZI/PERSEVERANCIA/PLAN.md`, antes de cualquier otra cosa.

## Paso 1: algo visible en menos de 2 minutos
1. Escribir a mano `package.json`, `index.html` y `src/main.js` (sin el asistente de Vite).
2. `npm install three` y `npm install -D vite playwright-core`. `playwright-core` no descarga navegadores.
3. Primera escena: terreno con dunas, cielo caramelo, sol cálido y cámara orbital.
4. Encender `npm run dev` en segundo plano, en `http://localhost:5173` (puerto fijo), y darte el enlace. Cada cambio se recarga solo.

## Paso 2: mejoras de película
- **Dunas** (`src/terrain.js`): ruido por capas, crestas asimétricas, ondulaciones finas de arena y variación de color.
- **Rocas** (`src/rocks.js`): varias formas irregulares con `InstancedMesh`, apoyadas en el terreno, de guijarros a rocas grandes.
- **Cielo** (`src/sky.js`): shader con degradado caramelo, bruma en el horizonte y resplandor alrededor del sol bajo.
- **Polvo**: niebla del color del horizonte y partículas flotando con el viento.
- **Luz**: sol direccional cálido con sombras suaves, luz ambiental hemisférica y tono ACES.
- **Lunas**: Fobos (mayor) y Deimos (pequeña), irregulares y con cráteres. Su tamaño se exagera para que se distingan; ambas entran en el encuadre inicial.
- **Cámara**: encuadre bajo con deriva lenta; se puede arrastrar y no atraviesa el suelo.

Todo es procedural: sin texturas ni archivos externos.

## Paso 3: `npm run check`
`scripts/check.mjs`:
- Usa el servidor en 5173 o, si está apagado, levanta uno temporal y lo cierra al final.
- Abre Chrome invisible con `playwright-core` y `channel: 'chrome'`.
- Espera a que la escena marque que ya dibujó, con tiempo límite.
- Guarda `captures/check.png` (1600×900).
- Lista errores de consola, excepciones y peticiones fallidas; termina con código 1 si hay alguno.

`.gitignore`: `node_modules`, `dist`, `captures`.

## Verificación
Máximo 3 rondas: correr `npm run check`, mirar la captura y corregir.
1. Terreno, cielo y luz.
2. Rocas, polvo y lunas.
3. Ajustes finales.

Listo cuando haya 0 errores y la captura muestre dunas, rocas, cielo caramelo con polvo, sol de tarde, sombras suaves y las dos lunas. Si tras la ronda 3 falta algo, lo diré claramente. El servidor queda encendido.
