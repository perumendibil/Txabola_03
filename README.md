# Txabola_03

Un ESP32 en la cuadra controla dos relés: **Pastorea** (el energizador de la valla eléctrica, GPIO2) y **Oilo argia** (la luz del gallinero, GPIO4). Cumple sus horarios él solo aunque no haya internet y guarda en su memoria el estado, los horarios y un registro de eventos. Habla MQTT con EMQX Serverless, manda avisos al móvil con ntfy.sh y avisa con healthchecks.io si deja de dar señal. Una app web instalable (en `docs/`, publicada con GitHub Pages, textos en euskera) deja a la familia ver el estado, encender y apagar, poner temporizadores y cambiar los horarios.

## ⚠ Seguridad de la valla

- **Para trabajar en la valla, desconecta el energizador de la corriente a mano.** No te fíes de la app.
  - Un horario o el final de un temporizador vuelven a dar corriente solos.
  - Un corte de luz con la memoria borrada deja el pastor **encendido**: es su estado por defecto.
- Las pruebas en la placa (P1–P5 de `PLAN.md` y las del temporizador de `HISTORIA.md`) se hacen **con el energizador desconectado** del relé. Usa una lámpara o un polímetro.
- «Piztuta» en la app quiere decir que el ESP32 ha cerrado el relé, no que la valla tenga tensión. Medirla de verdad es una idea futura.

## Qué necesitas

- Una placa ESP32 (núcleo Arduino-ESP32 **3.3.12**, placa «ESP32 Dev Module»). El módulo de relés va en GPIO2 y GPIO4; activo en alto (`RELE_AKTIBOA_GOIAN` en `src/konfigurazioa.h`).
- La librería **PubSubClient 2.8** (Nick O'Leary).
- Cuentas gratuitas:
  - **EMQX Serverless:** el broker MQTT, con dos usuarios, `txabola-esp32` y el de la familia.
  - **ntfy.sh:** la app del móvil, suscrita a tu tema secreto.
  - **healthchecks.io:** un check con periodo de 5 min, gracia de 25 min e integración con ntfy.

## Secretos: `src/sekretuak.h`

No está en el repositorio (`.gitignore`). Créalo copiando `src/sekretuak_adibidea.h` y rellena todo lo que pone `BETETZEKO`:

| Campo | Qué es |
|---|---|
| `WIFI_SSID`, `WIFI_PASAHITZA` | La wifi de la cuadra |
| `MQTT_ERABILTZAILEA`, `MQTT_PASAHITZA` | El usuario del ESP32 en EMQX |
| `NTFY_GAIA` | Tu tema secreto de ntfy: largo y aleatorio. Quien lo sepa, lee tus avisos |
| `LATIDO_URL` | La URL de ping de healthchecks.io (`https://hc-ping.com/<uuid>`); también secreta |
| `KOKAPENA_LAT`, `KOKAPENA_LON` | Coordenadas de la cuadra redondeadas a 0,1°, para la hora del sol |

La dirección del broker va en `MQTT_ZERBITZARIA` (`src/konfigurazioa.h`) y, para la app, en `BROKER_URL` (`docs/sarea.mjs`). Mientras algún campo siga en `BETETZEKO`, el ESP32 no se conecta a ese servicio.

## Compilar y grabar

- **Arduino IDE:** abre `Txabola_03.ino`, elige «ESP32 Dev Module» y **Tools → Core Debug Level: None**.
  - Con «Debug» o «Verbose», la librería HTTP imprime por el puerto serie las URL de ntfy y de healthchecks.io, que son secretas.
- **En línea de comandos:**
  ```
  arduino-cli compile --fqbn esp32:esp32:esp32 --warnings all .
  ```
  Tiene que compilar sin avisos.
- **No uses «Erase All Flash»** salvo que quieras empezar de cero: el pastor arrancará encendido, la luz apagada y sin horarios.
- **El puerto serie (115200)** dice al arrancar cómo ha restaurado cada relé, la hora local y la última sincronización NTP, cuánto tarda el cálculo del sol y cada evento del temporizador.

## La app (`docs/`)

- **Se publica con GitHub Pages** desde la carpeta `docs/`.
  - Todas las páginas de una cuenta comparten el origen `https://<usuario>.github.io` y, con él, el `localStorage` donde la app guarda usuario y contraseña.
  - Así que no publiques otras páginas en esa cuenta, o usa un dominio propio.
- **Al cambiar algo de `docs/`**, sube `BERTSIOA` en `docs/sw.js`. Si no, los móviles siguen con la versión guardada. La versión que tiene cada móvil se ve en el pie de la app («Bertsioa: txabola-N»). Al volver a la app, busca versión nueva y se recarga sola (si no hay una orden pendiente ni un diálogo abierto; si los hay, al salir de la app). GitHub Pages pone 10 min de caché: un cambio puede tardar eso en llegar.
- **Dependencias copiadas, sin CDN al usarla:**
  - MQTT.js **5.18.0**, en `docs/vendor/mqtt.esm.js` (SHA-256 `005a663c00ab094c67e2a03b7fd9e062704471241bab0162984a06d5c59ad0b7`);
  - las fuentes Literata e IBM Plex Mono, en `docs/letrak/` (licencia OFL, junto a ellas).
- **La tarjeta se tiñe:** verde encendido, rojo apagado, papel si no se sabe. El color solo sale cuando la placa lo ha confirmado. La cabecera dice cómo está la placa, no la app.
- **Apagar la valla con el interruptor pregunta antes** cuánto tiempo y recuerda desenchufar el energizador. Lo hacen los relés con `abisatu_berriz_piztean`; la luz se apaga sin preguntar.
- **Si la placa no responde**, la app calcula cómo debería estar cada relé (`egoeraEstimatua` en `docs/aurkezpena.mjs`) con el último estado visto, que guarda en el móvil, más el temporizador y el horario.
  - Es una estimación: no sabe si se ha ido la luz en la cuadra ni si alguien ha mandado otra orden. Nunca abre los interruptores.
  - Con «horas de luz» usa la última ventana que dio la placa: se desvía 1 o 2 minutos por día sin conexión.
- **El botón de abajo abre el chat de JARVIS y se pone a escuchar** con un solo toque. Al tocar el campo de texto, deja de escuchar.
- **Un horario nuevo no cambia el relé hasta su siguiente hora** (lo decide el firmware, a propósito). Si al guardarlo el relé no está como tocaría ahora, la app pregunta si lo cambia ya: en la tarjeta o, si lo ha puesto JARVIS, en su ventana.
- **JARVIS, el asistente IA** (`docs/jarvis*.{mjs,js}`, `laburpena.mjs`, `gemini.mjs`, `ahotsa.mjs`, `zuzenean.mjs`; plan en `PLAN-jarvis.md`):
  - Hace un resumen de la noche en euskera (si la IA falla, lo hacen las reglas) y tiene chat y voz en castellano.
  - Puede proponer órdenes, pero no envía nada sin un toque en «Sí», y solo lo que permitirían los interruptores.
  - Usa Gemini `gemini-3.5-flash-lite` en el nivel gratuito (15 peticiones por minuto, 500 al día). Si Google retira el modelo (error 404), se cambia `GEMINI_EREDUA` en `docs/gemini.mjs`.
  - **Conversación en directo** (`docs/zuzenean.mjs`): botón aparte en el chat, con el modelo de voz `gemini-live-1`. Nivel gratuito: 20 conversaciones al día y 5 por minuto. Las órdenes pasan por el mismo «¿Lo hago?» y solo salen con el toque en «Sí». La voz (`LIVE_AHOTSA`) y el modelo (`LIVE_EREDUA`) se cambian en ese archivo.
  - La clave se pega en «Clave de Gemini» y queda en ese móvil (`localStorage`). Créala en un proyecto de Google **sin facturación**: así otra página del mismo origen no podría gastar nada aunque la leyera.
  - Si alguien habla de tocar la valla, el aviso de desenchufar el energizador lo pone el código aunque la IA lo olvide (`hesiAbisuarekin` en `docs/jarvis.mjs`). Si piden apagarla sin decir cuánto tiempo, primero avisa y lo pregunta.
  - El texto de la IA se tira si trae horas o números que no están en los datos, o si dice que ya ha hecho algo.

## Pruebas

| Qué | Comando |
|---|---|
| **Todo lo del PC de una vez** (firmware y app, unos 10 s) | `sh probak/denak.sh` (Git Bash) |
| El firmware entero en el PC: `Txabola_03.ino` de verdad con placa, reloj y red de mentira (`probak/ordezkoak/`) | `g++` de la cabecera de `probak/ino_proba.cpp` |
| Lógica del firmware (PC) | `g++` de la cabecera de cada `probak/*_proba.cpp` (`ordutegia`, `mezuak`, `zaintza`, `eguzkia`, `tenporizadorea`) |
| Lógica de la app | `node --test probak/logika.test.mjs probak/aurkezpena.test.mjs` |
| Red de la app y ESP32 simulado | `cd probak && npm install` (una vez), y desde la raíz: `node --test probak/sarea.test.mjs` |
| JARVIS (lógica, sin red ni clave) | `node --test probak/laburpena.test.mjs probak/jarvis.test.mjs probak/gemini.test.mjs probak/ahotsa.test.mjs` |
| JARVIS de punta a punta (Chromium, broker local, simulador y Gemini de mentira) | `sh probak/nabigatzailea.sh` (por grupos a la vez, unos 25 s) o `node --test probak/jarvis_e2e.mjs`; con capturas: variable `JARVIS_ARGAZKIAK=<carpeta>` |
| Repaso de uso: 13 situaciones de un día normal a tamaño de iPhone | `ERABILERA_KARPETA=<carpeta> node --test probak/erabilera.mjs`. No aprueba ni suspende: lee `uso.txt` y mira las capturas |
| JARVIS con Gemini real (a mano; gasta cupo gratis) | `node probak/jarvis_gemini_benetan.mjs gemini-jarvis-clave.txt "pregunta"` (la clave en un archivo; no se imprime) |
| Actualización de la app (service worker, a mano) | `node probak/sw_proba.mjs` |
| Probar la app sin placa ni EMQX | `node probak/broker_lokala.mjs` y `python -m http.server 8000 --bind 127.0.0.1`. Abre `http://127.0.0.1:8000/probak/esp32_simulatua.html` (contraseña `proba-esp32`) y `http://127.0.0.1:8000/docs/index.html?broker=ws://127.0.0.1:8083` (usuario `txabola-familia`, contraseña `proba-familia`; contraseñas de prueba) |

## Documentos

- `PLAN.md`: el diseño de la fase 1 y el contrato MQTT.
- `PLAN-fase2.md` y `PLAN-fase2-tareas.md`: días, horas de luz, temporizador y aviso de «sin señal».
- `TRASPASO.md`: dónde está el proyecto, qué se ha comprobado y cómo, y lo que falta.
- `HISTORIA.md`: los traspasos anteriores enteros, con las pruebas en la placa y los avisos descartados. Solo para consultar.
- `PLAN-jarvis.md`: el plan del asistente IA de la app.
- `IDEAS-futuras.md`: proyectos e ideas para después (lluvia, DS3231, gallinero, puerta de las ovejas, botones, wifi), con el orden propuesto y la lista de la compra.
