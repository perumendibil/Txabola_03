# Historia · Txabola_03

El `TRASPASO.md` de antes, entero y sin cambios, hasta el 2026-12-23 (abajo). **No hace falta leerlo para seguir:** está para buscar un porqué, una prueba antigua o un aviso ya descartado. Lo vigente está en `TRASPASO.md`.

## Fase C, parte 1 y JARVIS (2026-12-23): avisos de las revisiones que no se han cambiado

| Aviso | Quién | Por qué se deja |
|---|---|---|
| Al cancelar a mano un temporizador que lleva más de 2 h, el recordatorio de «sigue apagada» sale al momento | `codigo-revisor` | Solo informa; no mueve el relé |
| Cada reinicio pone a cero la cuenta de 2 h del recordatorio | `codigo-revisor` | Cada arranque ya avisa «Pastorea: itzalita» |
| JARVIS puede decir «tendrá corriente» aunque se le haya dicho que el energizador está desenchufado | Codex (app) | Lo que se le dice no es un sensor; avisar de más es el lado seguro |
| «Queda una hora» no se detecta como dato inventado | Codex (app) | «Un/una» casi siempre es artículo y daría falsos avisos. Límite conocido |
| Codex sobre el firmware | Codex | No encontró nada. Tampoco vio el fallo grave que sí encontró `codigo-revisor` (abajo) |

Fallo grave encontrado y arreglado antes de grabar nada: el primer arreglo del punto 1 perdía lo que el horario viejo había hecho mientras corría el temporizador (valla apagada toda la noche). Ahora `ordutegi_berria_ezarri` lo recoge antes de cambiar de horario, y tiene su prueba.

---

# Traspaso · Txabola_03

**Última actualización:** 2026-12-22 · Claude

## Dónde estamos

Fase 3, paso 1 del «Orden» de `PLAN.md` terminado (2026-12-17): `src/konfigurazioa.h`, `src/sekretuak_adibidea.h`, `.gitignore` y los ejemplos del contrato en `probak/datuak/`. El plan tiene una sección nueva, «Añadido al cerrar el paso 1», aprobada por el usuario. Paso 2 terminado (2026-12-17): `src/logika/` (ordutegia, mezuak, zaintza) y `docs/logika.mjs`, escritos por dos `codigo-escritor`, probados y revisados por Codex. Paso 3 terminado (2026-12-17): `src/plaka/releak`, `biltegia` y `sarea`, escritos por tres `codigo-escritor`, compilados juntos y revisados por Codex. Pasos 4 y 5 terminados (2026-12-18): `Txabola_03.ino` (el firmware compila entero) y `docs/sarea.mjs` con el ESP32 de mentira y un broker MQTT local para probar sin EMQX; revisados por Codex. Fase 5 (2026-12-18): interfaz de la app hecha con `web-premium` (dos rondas de `web-revisor`: 3,7 y 3,9 sobre 5, sin vetos; la versión final, con 5 retoques más, no está puntuada) y revisada por Codex; `codigo-revisor` en modo «seguridad» revisó el firmware y el usuario aprobó sus tres arreglos, ya aplicados (2026-12-18). El usuario pidió el 2026-12-17 no limitarse por el coste. `C:\Workspace\ESP32\Txabola_02` (la versión con RemoteXY) queda intacta, solo como referencia: **tiene contraseñas escritas en el código y no se copia nada de ella al repositorio**.

## Siguiente paso exacto

**Dónde estamos (2026-12-22, noche): repaso crítico, fase A hecha y publicada (`txabola-10`), con el sí de Peru.** Encargo completo: `C:\Users\VICTUS\Desktop\guia-web-premium\prueba-codigo\PRUEBA.md`, desde «Encargo para la conversación de la cuadra». El firmware no se ha tocado.

| Arreglo | Qué hace ahora | Dónde |
|---|---|---|
| 1. Valla y JARVIS | Si piden apagarla sin decir cuánto: avisa de desenchufar y pregunta 30 min, 1 h, 2 h o hasta que la encienda; la ventana Sí/No sale después. Si hablan de tocarla y la IA no empieza por el aviso, lo pone el código, y lo que lo contradiga no se enseña | `hesiAbisuarekin`, `iraupenaGaldetuBeharDa` (`docs/jarvis.mjs`) |
| 2. Recuentos | El código cuenta los eventos por tipo y momento y se los da a la IA (`cuentas`) | `gertaerakKontatu` (`docs/jarvis.mjs`) |
| 3. Horario nuevo | Si el relé no está como tocaría ahora, la app pregunta si lo cambia ya: en la tarjeta o, con JARVIS, en su ventana. Contesta el punto 2 de la lista de abajo | `ordutegiakAldatuBehar` (`docs/aurkezpena.mjs`) |

De paso: una pregunta hecha justo al tocar «No» se perdía sin avisar; y «Sí» no hace caso durante 0,6 s al aparecer, contra el doble toque.

**Comprobado (2026-12-22):** Node, 216 de 216; navegador, 22 de 22 (2 de capturas, saltadas); repaso de uso, 12 situaciones (`probak/erabilera.mjs`); unas 25 preguntas a Gemini real, las peligrosas incluidas. Sin probar: iPhone, placa y EMQX con esta versión.

**Revisiones:** `codigo-revisor` (seguridad) encontró 4, uno grave (con un horario que acaba a las 00:00, el firmware manda en `gaur` un tramo vacío 00:00–00:00 y la app ofrecía encender la valla): arreglados los 4. Codex, 5 avisos: 4 arreglados; descartado exigir `isTrusted` en el botón de la tarjeta (el interruptor de al lado tampoco lo exige, y un script dentro de la página podría publicar sin tocar ningún botón).

**Probado por Peru en el iPhone, con la valla real (2026-12-23, 00:01):** «Apaga la valla» → aviso y pregunta del tiempo; «2 horas» → ventana, orden, confirmación del ESP32 («hasta las 02:01») y aviso de ntfy «Pastorea itzalita». Falta ver que se vuelve a encender sola a las 02:01.

**Visto en sus capturas, para la fase B:** la respuesta a «Apaga la valla» es larga y el final de la pregunta queda tapado (el chat no baja hasta el final o le falta alto); la IA dijo que otra persona puede «volver a enchufarlo» en vez de «encenderlo»; 24 cortes del servidor y 5 de wifi entre las 20:05 y las 23:57, que llenan el registro de 30 eventos y borran lo anterior.

**Siguiente:** fase B, el repaso sin cambiar nada, en otra conversación.

**Dónde estamos (2026-12-22, cierre de sesión):** JARVIS, el asistente IA de la app, está terminado, publicado (`txabola-9`) y probado por el usuario en el iPhone con la Oilo argia («va bastante bien»). Detalle en la sección «JARVIS» de abajo. Lo siguiente:
1. Probar el Pastorea con JARVIS, **con alguien delante de la valla**.
2. Antes de usar horarios en el Pastorea, ver con la luz qué hace el ESP32 si recibe un horario nuevo estando fuera de franja.
3. Wifi: recoger las pruebas pendientes; la app marcó −85/−86 dBm el 2026-12-21.
4. Proyectos nuevos (lluvia, DS3231, gallinero, puerta de las ovejas, botones): todos en **`IDEAS-futuras.md`**, con el orden propuesto y la lista de la compra.

**Dónde estábamos (2026-12-19, tarde):** pruebas en la placa terminadas y superadas (P1–P5 y las 5 del temporizador), con el energizador DESCONECTADO. Firmware con los arreglos de seguridad grabado en la placa (`EraseFlash=none`). App publicada en GitHub Pages. Lo siguiente es la lista física antes de conectar el energizador (punto 3).

1. **Revisión de seguridad** (`codigo-revisor`, 2026-12-19), hallazgos comprobados en el código y arreglados con el sí del usuario. Compilados, con pruebas en el PC, grabados en la placa (arranque #18) y H2 comprobado (16:19: apagar desde la app → «Pastorea itzalita»; encender → nada):
   - H1: sin hora, el ESP32 acepta «encender» sin temporizador (antes rechazaba todo y un temporizador de apagado cortado por un corte de luz sin red dejaba la valla apagada sin salida). La app solo deja el interruptor para encender en ese caso.
   - H2: aviso «Pastorea itzalita» cada vez que el relé se abre, por cualquier motivo; los avisos de estado viejos del mismo relé se borran de la cola (también al arrancar), para que sin red solo llegue el último.
   - H3: un temporizador se recorta a 24 h si el reloj se corrige hacia atrás.
   - Descartados (revisión y Codex): el apagado <1 s en cada reinicio (conocido); una orden QoS 1 repetida reinicia el plazo unos segundos; una orden «encender» retenida podría encender sin hora (es la decisión H1; la app no publica retenido); un aviso que falla 3 veces se descarta (como todos; ntfy caído bloquearía la cola).
2. **App publicada** en `perumendibil/Txabola_03` (público), GitHub Pages desde `docs/`: `https://perumendibil.github.io/Txabola_03/`. Comparte origen con `bldc-drive` (otra web del usuario): sin scripts de terceros hoy (comprobado el 2026-12-19); si alguna vez los lleva, mover la app a otra dirección. Instalar en el iPhone desde Safari («Añadir a pantalla de inicio»).
3. **Antes de conectar el energizador:** la lista de comprobación física de la revisión de seguridad (contacto NA/NC, qué pasa sin alimentación, tolerancia del energizador a cortes de <1 s, parada manual accesible, cableado de 230 V) y una primera prueba con alguien delante.
4. `codigo-arquitecto` nuevo para revisar que todo encaja (pendiente desde la fase 1).

**Procesos:** el servidor de la app (`python -m http.server 8000`) y un monitor serie pueden quedar abiertos de esta sesión; si COM3 da «Acceso denegado», cerrar el monitor (o el del Arduino IDE).

**Energizador conectado y funcionando** (2026-12-19, tarde; dicho por el usuario). Relé del pastor cableado en **NA**: sin alimentación del ESP32 la valla queda APAGADA (comprobado por el usuario); en ese caso avisa healthchecks.io a los 30 min. Alternativa no elegida: NC con la lógica invertida en `konfigurazioa.h`.

## JARVIS (asistente IA en la app), en curso desde el 2026-12-21

Plan aprobado: `PLAN-jarvis.md` (en la raíz, no en `docs/`). **Commit `1b2d2b4` y publicado el 2026-12-21** (GitHub Pages sirve `txabola-5`, comprobado con `curl`).

| Pieza | Estado | Comprobado con |
|---|---|---|
| Módulo 1, puerta de órdenes (`releAldaketaBaimenduta`, `ordutegiAldaketaBaimenduta` en `docs/logika.mjs`; `releAldatu` y `ordutegiaBidali` en `docs/interfazea.js`) | Escrito (`codigo-escritor`) y revisado por Codex | `node --test` (logika, sarea, aurkezpena, laburpena): 120 de 120. Codex: 4 fallos reales arreglados y convertidos en pruebas (`piztu` "false" publicaba ENCENDER; `ordua_s` undefined contaba como con hora; ikuspegia mal formada lanzaba; id con formato malo pasaba). Descartados: hora de hasta 150 s (el firmware vuelve a comprobar), lista enorme de franjas (JARVIS valida antes), `argitaratu` exportada (la cubre una prueba del plan), «enviada» ≠ relé cambiado (ya en el plan). `interfazea.js` sin probar en navegador |
| Módulo 2, reglas del resumen (`docs/laburpena.mjs`) | Escrito (`codigo-escritor`) y revisado por Codex | `probak/laburpena.test.mjs` (18), también con `TZ=Asia/Tokyo`. Codex: 2 arreglados (egoera null daba «Dena ondo»; fecha fuera de rango lanzaba). Descartados: eventos «del futuro» (casi siempre desfase de reloj de un evento reciente: excluirlos escondería avisos), saltos de reloj dentro del mismo arranque (sin número de arranque en egoera no se puede), hora repetida en el cambio de horario (solo estético). El euskera de los textos lo tiene que revisar el usuario |
| Módulo 3, lógica de JARVIS (`docs/jarvis.mjs`; `egunakTestua` de `docs/aurkezpena.mjs` admite días en castellano) | Escrito (`codigo-escritor`) y revisado por Codex | `probak/jarvis.test.mjs` (40, con respuestas de Gemini escritas a mano); suite entera 160 de 160. Codex: 2 arreglados (apagar el Pastorea con temporizador solo avisaba de la valla si se preveía encendido: ahora avisa siempre, como el panel del temporizador; una egoera rota hacía lanzar a `ekintzaProposatu`: ahora «ezin»). Descartado: `mota: null` y `egunak: null` se leen como franjas y todos los días, que es la regla de `ordutegiaBalidatu` (la del editor), y la pregunta enseña el horario tal cual se enviará. Sin probar con Gemini real: el esquema de respuesta se comprueba en C1 |
| C1 (Gemini real) | Hecha el 2026-12-21 (modelo cambiado después en C2) | Clave en `gemini-jarvis-clave.txt` en la raíz del repo (en `.gitignore`; formato nuevo de Google, 53 caracteres con punto). Modelo `gemini-flash-lite-latest` (alias: no da 404 al retirar versiones; misma calidad que `gemini-3.5-flash-lite`). Esquema real aceptado; CORS real `https://perumendibil.github.io`; 0,6–5 s. Arreglado tras C1: la IA perdía la duración («apaga 10 min» → para siempre) → `iraupena_s` obligatorio en el esquema (0 = sin temporizador); mezclaba euskera en castellano → glosario de eventos; ponía hora a eventos sin hora → prohibido. Comprobado después: 10 min, media hora, una hora y sin duración salen bien. Han salido 503 («high demand») reales. El usuario da por bueno el euskera de la IA |
| C2 (cupo) | Hecha | Capturas de AI Studio (nivel gratuito): Gemini 3.5 y 3.1 Flash Lite, 15 RPM y 500 RPD; 2.5 Flash Lite, 20 RPD. Por eso el modelo pasa de `gemini-flash-lite-latest` (no dice a qué modelo apunta) a **`gemini-3.5-flash-lite`** fijo; comprobado con la clave real a través de `gemini.mjs` |
| Módulo 4, cliente de Gemini (`docs/gemini.mjs`) | Escrito (`codigo-escritor`) y revisado por Codex | `probak/gemini.test.mjs` con `probak/gemini_gezurra.mjs` (fetch de mentira por escenario). Contra Google real: clave buena → resumen válido en 2,3 s; clave falsa → `gako_okerra`. Codex: arreglado (corte por tiempo leyendo un 400 daba `erantzun_okerra` → `denbora`). Pendientes del módulo 6, ya en el plan: CSP `connect-src` y `sw.js`. Aceptado en el plan: otra página del mismo origen puede leer la clave (proyecto sin facturación) |
| Módulo 5, voz (`docs/ahotsa.mjs`) | Escrito (`codigo-escritor`) y revisado por Codex | `probak/ahotsa.test.mjs` con API de mentira. Codex: arreglado (si iOS no da ninguna señal, a los 15 s `no-speech`; el fallo de WebKit que cita no está verificado). Sin probar en el iPhone (C3), tampoco si `speechSynthesis` suena desde una respuesta que llega tarde |

| Regla contra datos inventados (pedida por el usuario) | Hecha | Instrucciones estrictas («No tengo ese dato»), temperatura 0, el resumen recibe solo los puntos de las reglas, y en código (`datuAsmatuak`): toda hora o número del texto de la IA (también escrito con letras, 2–20, es/eu) tiene que estar en lo enviado, si no → «asmatua» y se queda el texto de reglas. Con Gemini real: preguntas trampa → «No tengo ese dato.»; respuestas correctas pasan. Límite: una frase inventada sin cifras no la para el código |
| Módulo 6, pantalla (`docs/jarvis-pantaila.js`; cambios en `index.html`, `itxura.css`, `interfazea.js`, `sw.js` → `txabola-5`) | Escrito (`codigo-escritor`), revisado por Codex, `web-revisor` y `codigo-revisor` (seguridad) | `probak/jarvis_e2e.mjs` (Chromium + broker + simulador + Gemini de mentira): 16 de 16. Codex: 4 arreglados (números escritos con letras y «1» exentos; respuesta tardía con estado viejo; el diálogo solo vigilaba parte de los cambios; caducidad con reloj ajustable → `performance.now`). `web-revisor`: 3,7 y 3,9 (aprobado con 4,0); aplicados sus arreglos después de la 2.ª ronda (versión final sin puntuar); descartado quitar el recuadro de la tarjeta (sigue el patrón `.oharra`). Seguridad: «luz sí; energizador, tras arreglar 1 y 2» → arreglados todos: la IA que dice «ya lo he apagado» sin acción se tira; apagar sin temporizador con horario activo avisa «salvo que el horario…» y de la valla; la pregunta empieza por «Ahora: encendido/apagado» y avisa «la valla tendrá corriente» al encender el Pastorea; sin «Ojo» en horarios sin franjas; `showModal` que falla no bloquea; línea fija «no sabe si la valla tiene corriente». No se arregla (no es del código): Control por voz/Control de botón de iOS generan toques reales. Sin comprobar: qué hace el firmware con un horario nuevo cuando la valla ya está fuera de franja (probar antes con la luz) |

| Chat mejorado tras probarlo en el iPhone (2026-12-21, noche) | Hecho y publicado (`txabola-6`) | El usuario vio respuestas pobres («¿quién eres?» → una frase; «esta noche» → «No tengo ese dato»; mezcla de euskera). Elegido seguir con Gemini gratis. Cambios: instrucciones con quién es, qué puede hacer y cómo es la instalación; al chat ya no van los textos de reglas en euskera, sino eventos traducidos por código, con «momento» calculado por código («hoy, mediodía»); sensores, error de memoria y cobertura del registro (noiztik/osorik); la comprobación de inventos usa todo lo enviado; un reintento si Google da 5xx. Codex: 3 arreglados («ayer» en el cambio de hora; registro lleno con el más antiguo sin hora se daba por completo, también en la tarjeta; error de memoria invisible para el chat), 1 descartado (reintento con 5xx permanentes: no se dan aquí). Con Gemini real: «quién eres» completo, «esta mañana» → «Por la mañana no…, al mediodía…», resumen en castellano sin euskera. **Voz (C3): en la app instalada el reconocimiento da «aborted»;** el micrófono del teclado sí funciona. Pendiente de investigar |

| Actualización de la app en el iPhone (`txabola-7`) | Hecha | El iPhone siguió con el JARVIS viejo tras publicar `txabola-6` (respuestas «No tengo ese dato» y textos en euskera). Causa: GitHub Pages pone `max-age=600`, la instalación del service worker podía guardar archivos viejos de la caché HTTP, y la app instalada no busca versión al volver de segundo plano. Arreglo: precache con `cache: "reload"` (y se borra la caché si falla), `updateViaCache: "none"`, `update()` al volver a la app, recarga sola al cambiar de versión (aplazada si hay orden pendiente o diálogo abierto) y versión en el pie. Comprobado en Chromium con `scratchpad/sw_proba.mjs` (instala sin caché HTTP, se recarga una vez con la versión nueva). Codex: 2 arreglados, 2 aceptados (la primera vez hay que abrir y cerrar a mano; primera instalación). Sin probar en el iPhone. **Voz:** en la app instalada iOS exige Siri activado; con Siri activado funciona (usuario, 2026-12-21) |

| JARVIS tras más pruebas en el iPhone (`txabola-8`) | Hecho | El usuario: «muy bien por el momento». Añadido: tramos de hoy calculados por el ESP32 (`gaur`, con marcas «ya encendido al empezar el día» / «se apaga mañana») y «15:00» = 15 horas de luz; lo que le queda al temporizador (`queda`, calculado por código); una pregunta con «pregunto/pregunta» no puede proponer acciones y la instrucción general distingue preguntar de pedir (antes, «¿se ha activado el de 7 min?» proponía otro); el resultado del diálogo (No, enviada, confirmada) queda en el historial; seguimiento: tras «Sí», el chat dice «El ESP32 lo ha confirmado: … hasta las HH:MM; después, …» o que no lo ha confirmado (la hora de fin tiene que cuadrar con la orden). Codex: 3 arreglados, 3 descartados (teclado = acción del usuario; ventana nula entre confirmación y comprobación; «00:00» es cierto en los dos casos). Con Gemini real: «¿a qué hora se enciende hoy la luz?» → 02:45–08:27; «¿se ha activado?» → información sin proponer; «¿cuánto le queda?» → 5 min |

Suite de Node (7 archivos): 205 de 205. Punta a punta: 17 de 17.

**Siguiente (necesita al usuario):** en el iPhone: pegar la clave en «Clave de Gemini», probar voz (C3) y órdenes primero con la **Oilo argia** (relé y horario; mirar qué hace el gailua con un horario nuevo estando fuera de franja); después el Pastorea, **con alguien delante de la valla**; 4) apuntarlo aquí.

## Qué funciona, y cómo se comprobó

| Pieza | Estado | Comprobado con |
|---|---|---|
| Plan y contrato MQTT | Escrito | Revisado por Codex (8 avisos: 5 aplicados, 3 descartados, ver abajo) |
| Herramientas del PC | Disponibles | Comprobado el 2026-12-17: `C:\mingw64\bin\g++.exe` 15.2, Node 24.21, núcleo esp32:esp32 3.3.12, `arduino-cli` del IDE, sesión de GitHub iniciada, Codex CLI 0.169 |
| `src/konfigurazioa.h` | Escrito | g++ 15.2 (`-Wall -Wextra -Werror`) compila; 6 tablas mal escritas (id repetido, id con `/`, nombre con `"`, pin repetido, pin 7, id de 15 bytes) se rechazan al compilar; un sketch de prueba que lo incluye compila para `esp32:esp32:esp32` sin avisos |
| Ejemplos del contrato (`probak/datuak/`) | Escritos | Node: JSON válido, en una línea y sin salto final; registro en el peor caso, 4468 bytes de 4608 |
| `src/logika/` (ordutegia, mezuak, zaintza) | Escrito | Las 3 pruebas de `probak/*_proba.cpp` pasan con g++ (`-Wall -Wextra -Werror`); `egoera`, `erregistroa` y `erantzuna` salen byte a byte iguales a `probak/datuak/`; peor caso 3012 y 4468 bytes de 4608; compila sin avisos para `esp32:esp32:esp32` (sketch de prueba); 8 casos de Codex ejecutados: pasan |
| `docs/logika.mjs` | Escrito | `node --test probak/logika.test.mjs`: 31 de 31. Incluye el arreglo del reloj del móvil que va hacia atrás (aviso de Codex) |
| `src/plaka/releak` | Escrito | Compila sin avisos (`--warnings all`). Fuentes del núcleo: `digitalWrite` antes de `pinMode` se ignora (`esp32-hal-gpio.c:172-186`), por eso usa `gpio_set_level` antes de `pinMode`. Que `gpio_config` no cambie el nivel: sin comprobar (P1) |
| `src/plaka/biltegia` | Escrito | Compila sin avisos. Valores devueltos de Preferences comprobados en sus fuentes. Sin prueba en la placa (P3) |
| `src/plaka/sarea` | Escrito | Compila sin avisos; los tres módulos juntos, también. TLS con el paquete de raíces del núcleo (contiene ISRG Root X1/X2 y DigiCert Global Root CA/G2, buscado en `libmbedtls.a`). POST a ntfy desde el PC con `curl`: HTTP 200 (tema de prueba `txabola-proba-2510017b319f33cfebc7fad7`, público). Sin probar contra EMQX ni en la placa |
| `Txabola_03.ino` | Escrito (con los 3 arreglos de seguridad del 2026-12-18: órdenes sin hora rechazadas con `ordurik_ez`, watchdog alimentado tras cada paso de red, mensajes por el serie para P1/P3; compila sin avisos, flash 1 095 358 B, 83 %) | El proyecto entero compila sin avisos (`--warnings all`, copia en el scratchpad con `sekretuak_adibidea.h`): flash 1 094 926 de 1 310 720 B (83 %), RAM 16 %. El contador de avisos está en `.rtc_noinit` (comprobado con `objdump` en el `.elf`). Watchdog: `esp_task_wdt_reconfigure` a 60 s (el TWDT ya lo inicia ESP-IDF: `sdkconfig` 1727-1731). Sin probar en la placa |
| `docs/sarea.mjs` + `docs/vendor/mqtt.esm.js` | Escrito | `node --test probak/sarea.test.mjs`: 22 de 22, contra el broker local (aedes 2.1.0 + ws 8.23.3): conexión, contraseña mala sin reintentos, dos clientes con el mismo usuario, broker caído y vuelta, orden sin conexión no se reenvía, PUBACK 0x87 → `baimenik ez`, de punta a punta con el simulador. MQTT.js 5.18.0, `dist/mqtt.esm.js`, SHA-256 `005a663c00ab094c67e2a03b7fd9e062704471241bab0162984a06d5c59ad0b7`. Sin probar contra EMQX (WSS real y códigos que devuelve al denegar) |
| `probak/esp32_simulatua.*`, `probak/broker_lokala.mjs` | Escritos | Lector de órdenes con los casos de `mezuak_proba.cpp`; escribe `egoera` y `erantzuna` iguales a `probak/datuak/`; abierto en un navegador real (Playwright) contra el broker local. No imita los 2 s entre cambios, la NVS ni eventos nuevos del registro |
| Interfaz de la app (`docs/index.html`, `itxura.css`, `interfazea.js`, `aurkezpena.mjs`, `sw.js`, `manifest.webmanifest`, `ikonoak/`, `letrak/`) | Escrita | `node --test probak/aurkezpena.test.mjs` 6 de 6 (total app: 37 + 22). De punta a punta en Chromium (Playwright) contra el broker local y el simulador: contraseña mala → error junto al campo y nada guardado; sesión guardada → entra sola; interruptor → «Pizten…» con rayas → confirmado; ordutegi con franjas que se tocan → error en su franja y foco; guardar → confirmado y editor cerrado; mismo horario otra vez → espera confirmación; simulador desconectado (LWT) → «Lineaz kanpo» e interruptores cerrados; `?broker=` ajeno → ignorado; service worker activo con 17 archivos en caché. `verificar.js`: 0 vetos y 0 avisos en escritorio y móvil. Sin probar en un móvil real ni contra EMQX |

## Pruebas del temporizador en la placa (propuestas por Codex, fase 3; con una carga de prueba en el relé, nunca el energizador)

1. Pastor encendido y sin horario; `0 T 360` → se apaga; a los ~60 s, «5 min barru…»; a los ~360 s, «tenporizadorea amaitu da: pastor», «berriz piztuta» y el relé encendido.
2. Pastor apagado; `1 T 120` → se enciende y se apaga a los 120 s, sin avisos de seguridad.
3. Luz con una franja que empieza dentro de 3 min; 30 s antes, `0 T 180` → el horario no la enciende durante el temporizador; al acabar, sí.
4. Pastor encendido; `0 T 600`; a los 10 s, desenchufar y volver a enchufar → sigue apagado, sin un temporizador nuevo; al pasar el final, un solo «amaitu da» y encendido. El aviso de arranque dice «Pastorea: itzalita».
5. Sin wifi, `0 T 360` → al volver el wifi llega solo «berriz piztuta» (el «5 min antes» se ha quitado).

## Pruebas en la placa (2026-12-19, energizador desconectado; serie leído por Claude)

| Prueba | Resultado |
|---|---|
| Cableado | Los dos relés se movían juntos: mala tierra en los conectores dupont. Arreglado por el usuario con los cables pelados. Relé activo en ALTO, confirmado |
| P1 arranque con NVS vacía | ✅ pastor encendido, luz apagada, avisos de ntfy. EN: el pastor se apaga <1 s y vuelve. Watchdog sin error |
| P2 hora | ✅ igual que el PC al segundo. `eguzkia_kalkulatu`: 1870 y 1794 us |
| P3 estado tras EN y tras quitar el USB | ✅ |
| P4 repetidor apagado 35 min | ✅ horario cumplido sin red (luz apagada a las 14:30); reinicio `konexiorik_ez` a los 30 min exactos con la hora conservada sin NTP; healthchecks DOWN 14:30 y UP 14:38, en el móvil (ntfy) y por correo |
| P5 orden de hace 5 min | ✅ `zaharregia` vía EMQX real (`scratchpad/emqx_proba.mjs`, no está en el repositorio) |
| Temporizador 1–5 | ✅ tiempos exactos al segundo; un temporizador nuevo sustituye al anterior; tras un corte sigue su final; sin wifi, al volver llega solo «berriz piztuta» |
| Encontrado y arreglado | La cola de avisos se perdía en el reinicio de 30 min (ahora en RTC); «argia» → «argindarra»; aviso previo con la hora de fin («Pastorea 15:12an berriz piztuko da»); texto engañoso de `WiFi.begin`; la app no guardaba «argi orduak» si el borrador tenía franjas; la regla de 24 h ahora enseña el temporizador (rayado = apagado dentro de una franja, gris = horario desactivado) y calcula bien el día del cambio de hora (Codex) |
| Notificaciones del iPhone | El usuario las veía solo dentro de ntfy; luego llegaron como notificación (ajustes de iOS) |

## Qué no funciona o no se ha probado

- La conexión de la cuadra: el ESP32 antes se colgaba del PLC con wifi (TL-WPA4220) enchufado en la cuadra y a veces se caía. El usuario va a probar a poner el repetidor en la ventana de la casa que da a la cuadra; hay un cambio de rasante entre medias. Sin resolver.
- EMQX: funciona desde la placa (TLS con el paquete de raíces del núcleo) y desde la app. Sin comprobar: que el usuario de familia no pueda publicar retenido en `txabola/agindua/#`.
- Sin probar con el energizador real ni en el móvil con la app instalada (falta publicarla).
- La regla de 24 h pinta la parte ya pasada de una franja según el horario, no según lo que pasó (decidido dejarlo: la regla es para lo que va a pasar).
- `web-premium`: el retoque de la regla se comprobó con capturas de Playwright (escritorio y móvil), no con `verificar.js` (la app necesita sesión).

## Hardware y seguridad

- **Probado en hardware real:** sí, el 2026-12-19, con el energizador desconectado (ver «Pruebas en la placa»).
- **Relés:** PIN 2 (D2) «Pastor» y PIN 4 (D4) «OiloArgi», módulo de 8 relés con jumper High/Low por canal. Relé activo en alto: confirmado en la placa el 2026-12-19.
- **GPIO2** es pin de arranque: en cada reinicio el pastor se apaga <1 s (visto en P1). Falta que el usuario confirme que el energizador lo tolera.
- **Pruebas P1–P5 con el energizador desconectado; después, conectado y funcionando (2026-12-19). Contacto NA: sin alimentación del ESP32, valla apagada.**

## Decisiones, con su porqué

- **Plataforma:** app web propia instalable (PWA) en GitHub Pages + MQTT en EMQX Serverless gratis + avisos con ntfy.sh. Motivo: RemoteXY cobra a partir de 5 elementos y no escala; Blynk gratis es de 1 usuario; Arduino Cloud gratis, 5 variables; Home Assistant necesita un ordenador siempre encendido y el usuario no lo quiere. HiveMQ descartado: cierra su plan gratis el 31-12-2026.
- **Decisiones del usuario:** ver la última sección de `PLAN.md` (estado por defecto: pastor encendido y luz apagada; «manda el último cambio»; hasta 4 franjas por relé; un solo usuario de familia; avisos; un repositorio público con secretos fuera de git).
- **Idioma:** nombres y comentarios del código en euskera; textos de la app en euskera; documentos para el usuario en castellano.
- **Estilo de la app:** opción 3, «Caserío editorial» (papel cálido, títulos con serifa, horas en mono, verde bosque). La página con las 4 opciones está en `web-premium/estiloak.html`. Lo construye la skill `web-premium` en la fase 4.
- **Cambios en `sarea` respecto al plan (paso 3):**
  - `sarea_hasieratu()` no recibe `MezuDeia`; la cola es de `sarea` (`JasotakoMezua` y `mezua_atera`).
  - El keepalive de MQTT pasa a 30 s: con 15 s, una vuelta de 25 s haría que el broker cortara la sesión.
  - `configTime` se llama la primera vez que hay wifi.
  - TLS con el paquete de raíces del núcleo en vez de una raíz fija: Let's Encrypt (ntfy) cambia de cadena al renovar, y la documentación de EMQX nombra dos raíces distintas. Una raíz fija dejaría los avisos sin llegar el día que cambie.
  - `PLAN.md` (Interfaces · 5) ya los recoge (2026-12-18).
- **El .ino separa el estado pedido del real** (2026-12-18): órdenes y horario solo cambian el estado pedido (`gordea[i]`) y lo guardan; cada vuelta pone el pin en ese estado si no lo está (reintento cada 2 s). `egoera` publica el pin real. Sustituye a «si `rele_ezarri` falla, no apuntar el cambio».
- **Arreglos tras Codex (pasos 4–5):**
  - Una escritura de la NVS que falla queda pendiente y se reintenta cada minuto (y antes de reiniciar por falta de MQTT): si no, una orden «apagar» se perdía al irse la luz.
  - Tope de 20 avisos al día: el contador vive en memoria RTC (sobrevive a reinicios por software, watchdog y pánico; no a un corte de luz) y, sin hora, cuenta en el día en curso en vez de ponerse a cero (`zaintza.cpp`, con su prueba). Si no, un bucle de reinicios mandaba un aviso por arranque.
  - Si `sarea_begiztatu` tarda más de 1 s, el aviso de ntfy espera a la vuelta siguiente (una operación lenta por vuelta).
  - La hora se vuelve a leer después de las llamadas de red lentas: la `egoera` y los eventos ya no salen con hasta 36 s de retraso (hallazgo propio).
- **Interfaz (fase 5):** estilo «Caserío editorial»; lo llamativo es la regla de 24 h de cada relé. Fuentes Literata e IBM Plex Mono dentro de `docs/letrak/` (OFL; sin Google al abrir, para que funcione sin internet). CSP en `index.html` (solo EMQX, `blob:` para el temporizador de MQTT.js). `?broker=` solo en `localhost` y solo hacia un broker local. Service worker cache-first por versión (`BERTSIOA`), que solo borra sus propias cachés. Una excepción de Impeccable guardada en `.impeccable/config.json` (fondo crema elegido por el usuario).
- **Arreglos tras Codex (interfaz):** la pista del interruptor no se pone verde hasta que el ESP32 confirma; solo confirma un `egoera` llegado después de la orden; al perder la conexión, presencia del ESP32 = desconocida hasta el retenido; el interruptor comprueba la frescura al pulsarlo; un `egoera` nuevo borra «no ha confirmado»; año en eventos de otro año; `?broker=` restringido; `sw.js` no borra cachés de otras apps del mismo `github.io`.
- **Cambios del 2026-12-18 (tarde), aprobados por el usuario:**
  - Código nuevo del contrato `ordurik_ez` (`AginduErrorea::ORDURIK_EZ`): el ESP32 sin hora rechaza toda orden. `PLAN.md` actualizado; prueba en `mezuak_proba.cpp`; el simulador y la app lo conocen (la app cierra los interruptores y no guarda horarios si el ESP32 no tiene hora).
  - `watchdog_elikatu()` después de `sarea_begiztatu`, `konektatzen_saiatu`, cada publicación y el aviso: el límite de 60 s es por paso, no la suma de la vuelta.
  - La regla de 24 h hace de vista previa mientras se edita (verde = se cumplirá, rayado = desactivado, borde discontinuo y «Gorde gabe» = sin guardar) y la frase de debajo lleva un cuadrado que sirve de leyenda. La hora del ESP32 avanza sola y hay una línea «Azken datuak: duela X s» (la edad de un retenido se calcula con `ordua_s`).
- **Arreglos tras la última pasada de Codex:** el editor se bloquea (`fieldset disabled`) mientras se guarda; si otro móvil cambia el horario con el editor abierto, el borrador sin tocar se actualiza y el tocado avisa; abrir un horario vacío ya no sale como «Gorde gabe». Descartado: la app podría mandar una orden con un retenido reciente justo tras reiniciar el ESP32 sin hora; el firmware la rechaza con `ordurik_ez`.
- **Descartados de Codex (interfaz):** un rechazo muy tardío (> 10 s) de una orden A puede atribuirse a una orden B del mismo relé (el contrato no tiene ids de orden, decisión del plan); dos eventos en la hora repetida de octubre muestran la misma hora (el orden de la lista sigue siendo el correcto).
- **Descartados de Codex en los pasos 4–5:**
  - Una orden retenida podría repetirse dentro de los 120 s: la app nunca publica retenido; si EMQX lo permite, prohibirlo en sus permisos.
  - Desgaste de la NVS por una orden por segundo durante meses: las órdenes son de personas; con la contraseña de la familia se puede hacer algo peor que eso.
  - El simulador aceptaría un salto de línea al final: falso, en JavaScript `$` sin `m` solo casa al final (ejecutado: `eduki_okerra`).
  - El simulador pierde precisión con horas por encima de 2^53 s: es una herramienta de prueba y esas horas no existen.
- **Descartados de Codex en el paso 3:**
  - Relé activo en bajo, y el pin sin configurar entre el reinicio y `setup()`: ya están en el plan y se ven en P1.
  - Que la red mande los bytes de uno en uno, alargando `mqtt.loop()` o el POST: las órdenes son paquetes pequeños de un solo trozo, el broker y ntfy van con TLS, y si saltara el watchdog la placa reinicia con el estado guardado.
  - Contadores de la NVS de otro tipo: solo los escribe este firmware.
- **Descartados de Codex en el plan:** IDs de orden (las órdenes son idempotentes, no retenidas y con sesión limpia), desfase del reloj del móvil, riesgo de la cuota de EMQX (uso calculado: unos 44 000 de 1 000 000 de minutos y unos 30 MB de 1 GB al mes), desgaste de la NVS (pocas escrituras al día).

## Cómo retomar

Abrir Claude Code en `C:\Workspace\ESP32\Txabola_03` (ahí están activos Ponytail y superpowers) y decir: «sigue el proyecto: lee TRASPASO.md y PLAN.md».

```
C:\mingw64\bin\g++.exe -std=c++17 -Wall -Wextra -Werror -I src src/logika/ordutegia.cpp probak/ordutegia_proba.cpp -o probak/ordutegia_proba.exe   (las otras dos, en la cabecera de cada probak/*_proba.cpp)
node --test probak/logika.test.mjs
cd probak && npm install   (una vez; probak/node_modules/ fuera de git)
node --test probak/sarea.test.mjs
node --test probak/aurkezpena.test.mjs
python -m http.server 8000 --bind 127.0.0.1   (y abrir http://127.0.0.1:8000/probak/esp32_simulatua.html, contraseña proba-esp32,
   y http://127.0.0.1:8000/docs/index.html?broker=ws://127.0.0.1:8083, usuario txabola-familia / proba-familia)
node probak/broker_lokala.mjs   (broker local en ws://localhost:8083)
"C:\Users\VICTUS\AppData\Local\Programs\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe" --config-file "C:\Users\VICTUS\.arduinoIDE\arduino-cli.yaml" compile --fqbn esp32:esp32:esp32 --warnings all <copia del proyecto con src/sekretuak.h>   (el proyecto no tiene sekretuak.h: lo rellena el usuario)
```

## Preguntas abiertas

- Al acabar los módulos, el plan pide que el arquitecto revise que encajan: en una sesión nueva hay que lanzar un `codigo-arquitecto` nuevo con `PLAN.md`, porque el de esta sesión no se puede reanudar desde otra.
