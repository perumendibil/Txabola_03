# Traspaso · Txabola_03

**Última actualización:** 2026-12-24 · Claude

## Dónde estamos

Los puntos 1 a 8 de la lista de mejoras (`C:\Workspace\ESP32\Txabola_03_repaso\LISTA.md`) están **grabados en la placa y publicados en la app (`txabola-11`; ahora `txabola-13`)** desde el 2026-12-24.

## Siguiente paso

1. Peru prueba en el iPhone y en la cuadra lo de «Sin probar».
2. **Conversación en directo con JARVIS:** hecha y publicada en la app (`txabola-13`) el 2026-12-24, con el sí de Peru. Falta que la pruebe en su iPhone (hay cupo desde las 9:00 del 25).
   - **Qué es:** botón «Conversación en directo» en el chat (`docs/zuzenean.mjs`, `jarvis-pantaila.js`, `zuzenekoJarraibideak` en `nortasuna.mjs`). Usa `gemini-live-1` por WebRTC; el chat escrito y «Hablar» siguen con `gemini-3.5-flash-lite`.
   - **Decidido por Peru (2026-12-24):** datos reales desde el principio; órdenes con la misma puerta que el chat (`ekintzaProposatu`, «¿Lo hago?» y el toque en «Sí»; un «sí» de palabra no vale); respuestas cortas; recados con la herramienta `apuntar_recado`, que solo da por apuntado lo que la app ha guardado; el micrófono se cierra a los 30 min y al salir de la app. Se prueba y se corrige sobre la marcha.
   - **Comprobado con Google real** (en una página suelta, ya borrada): voz, transcripción, interrupciones y aviso del energizador. **Con un Google simulado:** todo lo demás, 6 pruebas «Zuzenean» en `probak/jarvis_e2e.mjs`.
   - **Sin comprobar:** que el modelo de voz real use bien las herramientas `proponer_accion` y `apuntar_recado`, los mensajes «[App]» y el cierre; y el iPhone (sonido, eco, permiso del micrófono).
   - **Cupo gratis: 20 conversaciones al día y 5 por minuto**, por clave; se renueva a las 9:00. El del chat va aparte.
   - **Límite conocido:** la voz suena antes de que el código pueda revisarla. Si falta el aviso de la valla, el código lo escribe y se lo hace decir después; los datos inventados no se detectan, a diferencia del chat.
   - **Codex:** 6 avisos en la versión integrada. Arreglados 2 (aviso de la valla también hablado; datos viejos). Descartados 4: «Sí» con el teclado (el foco está en «No»; ya era así), pregunta abierta con datos viejos (al tocar «Sí» se rechaza; tiene su prueba), micrófono en un corte (el navegador pasa solo a `failed` y se cierra) y sesión sin conectar al cerrar (no lleva audio).
   - **Euskera:** Google no tiene voces marcadas como euskera, pero las de castellano lo hablan (`language: "eu-ES"`). Cuatro muestras en `Escritorio/JARVIS-euskera`; falta el oído de Peru y ver si entiende euskera hablado.

## Qué hay hecho

| Punto | Qué | Dónde |
|---|---|---|
| 1, 2, 7, 8 | La placa: horario con temporizador en marcha, recordatorio de valla apagada cada 6 h, reintento a los 20 s, registro agrupado y con los cambios a mano | `src/logika/`, `Txabola_03.ino`. Desde la madrugada solo ha cambiado el recordatorio, de 2 h a 6 h |
| 5 | JARVIS nuevo: voz, saludo con el estado real, recados | `docs/nortasuna.mjs`, `docs/jarvis.mjs`, `docs/jarvis-pantaila.js` |
| 3 | Tarjeta teñida, verde encendido y roja apagado, en todos los relés. Al apagar la valla pregunta cuánto tiempo y recuerda desenchufar | `releakMarraztu` y el diálogo `#itzali-galdera` (`docs/interfazea.js`, `docs/index.html`, `docs/itxura.css`) |
| 4 | Cabecera según la placa y aviso arriba | `docs/interfazea.js` |
| 6 | Botón fijo abajo que abre el chat de JARVIS y empieza a escuchar. Saluda al abrirlo, con el estado del momento | `docs/jarvis-pantaila.js` |
| Extra | El móvil guarda el último estado y, sin conexión, estima cómo deberían estar los relés con el horario y el temporizador | `egoeraEstimatua`, `estimazioTestua` (`docs/aurkezpena.mjs`), `azkenEgoeraGorde` (`docs/sarea.mjs`) |

La estimación solo se enseña: **nunca se usa para mandar órdenes**. No sabe si se ha ido la luz en la cuadra ni si otro móvil mandó algo. JARVIS no la usa: sin conexión dice que no lo sabe.

## Comprobado

- **JARVIS en el iPhone (Peru, 2026-12-24):** voz, respuestas con Gemini real y orden completa (pregunta, «Sí» y confirmación de la placa). Le convence. El punto naranja del micrófono: dice que no es un problema.
- **Prueba corregida:** «Hesia ukitzea» de `probak/jarvis_e2e.mjs` fallaba a ratos porque tomaba el saludo por la respuesta. No era un fallo de la app.
- **En la cuadra (Peru, 2026-12-24):** la placa con su alimentación, los dos relés desde la app, y la valla encendida con el energizador enchufado y dando impulsos. Antes, por el puerto serie: memoria conservada, hora de internet y conexión a EMQX.
- **PC:** `sh probak/denak.sh` → 6 pruebas del firmware y 232 de la app, bien.
- **Navegador:** `sh probak/nabigatzailea.sh` → 36 bien, 2 saltadas (capturas opcionales). Repaso de uso (`probak/erabilera.mjs`) leído y con capturas. Actualización de la app (`probak/sw_proba.mjs`), bien.
- **El firmware compila** (en la madrugada): 1 141 016 bytes (87 %), RAM 18 %.
- **Diseño:** 4,0 sobre 5, aprobada en la segunda ronda. Los últimos retoques (palabra de la estimación más grande, altura del chat) no están puntuados.
- **Codex:** 4 avisos en la app. Arreglados 2 (la estimación usa el reloj de la placa, con su prueba; el aviso del temporizador de la valla recuerda desenchufar). Descartados 2, ya anotados como `shortcut:` en `docs/aurkezpena.mjs`: la hora repetida de octubre y la deriva de 1-2 min/día en «horas de luz»; solo afectan al texto de la estimación.

## Versión que hay en cada sitio

| Sitio | Versión | Cómo se mira |
|---|---|---|
| Placa | La nueva, grabada el 2026-12-24 a las 14:07 | En el registro salen «eskuz piztu da» y «ordutegiak piztu du» |
| App publicada (el móvil se actualiza solo) | `txabola-13`: conversación en directo con JARVIS | Al pie de la app |
| Esta carpeta | Lo mismo, en un commit | `git status` |

## Sin probar

- En la placa: el horario con un temporizador en marcha, el recordatorio de las 6 h y el registro agrupado, con uso real.
- En el iPhone, mirar: el teclado encima del chat, el micrófono, y si se lee al sol.
- El humor improvisado (idea en `LISTA.md`): sin hacer.
- Wifi de la cuadra: sigue fallando (15 cortes la mañana del 2026-12-24, reales según Peru); pruebas antes de comprar nada.

## Hardware y seguridad

- Relés: GPIO2 = «pastor» (energizador, contacto NA: sin alimentación del ESP32, valla apagada); GPIO4 = «oiloargi». Activos en alto.
- **El energizador está conectado y en uso.** Al grabar o reiniciar, el relé de la valla se abre un momento: desenchufar antes el energizador.
- Al grabar no se borra la memoria: se conservan horarios, estado y registro.

## Cómo retomar

```
sh probak/denak.sh                 (Git Bash, ~10 s)
sh probak/nabigatzailea.sh         (~40 s)
CLI="/c/Users/VICTUS/AppData/Local/Programs/Arduino IDE/resources/app/lib/backend/resources/arduino-cli.exe"
"$CLI" --config-file /c/Users/VICTUS/.arduinoIDE/arduino-cli.yaml compile --warnings all --fqbn esp32:esp32:esp32 --jobs 0 .
Grabar, SOLO con el sí de Peru: lo mismo, añadiendo  --upload -p COM3  (cerrar antes el monitor serie)
```

`arduino-cli` a secas no se encuentra: hay que usar esa ruta.

## Respuestas de Peru (2026-12-23)

- El energizador aguanta cortes de menos de 1 s. La valla se encendió sola a las 02:01. Los textos le suenan bien. La parada a mano y los cables de 230 V: «está bien».
- EMQX y los mensajes retenidos: cerrado, no volver a preguntar. La placa rechaza las órdenes de más de 120 s y la app nunca publica órdenes retenidas.
- El recordatorio «Pastorea oraindik itzalita», cada 6 h (`ITZALITA_ABISU_TARTEA_MS`, `src/konfigurazioa.h`). Decidido, no volver a preguntar.

Lo anterior, con sus porqués: `HISTORIA.md` (no hace falta leerlo para seguir).
