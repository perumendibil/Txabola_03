# Traspaso · Txabola_03

**Última actualización:** 2026-12-18 · Claude

## Dónde estamos

Fase 3, paso 1 del «Orden» de `PLAN.md` terminado (2026-12-17): `src/konfigurazioa.h`, `src/sekretuak_adibidea.h`, `.gitignore` y los ejemplos del contrato en `probak/datuak/`. El plan tiene una sección nueva, «Añadido al cerrar el paso 1», aprobada por el usuario. Paso 2 terminado (2026-12-17): `src/logika/` (ordutegia, mezuak, zaintza) y `docs/logika.mjs`, escritos por dos `codigo-escritor`, probados y revisados por Codex. Paso 3 terminado (2026-12-17): `src/plaka/releak`, `biltegia` y `sarea`, escritos por tres `codigo-escritor`, compilados juntos y revisados por Codex. Pasos 4 y 5 terminados (2026-12-18): `Txabola_03.ino` (el firmware compila entero) y `docs/sarea.mjs` con el ESP32 de mentira y un broker MQTT local para probar sin EMQX; revisados por Codex. Fase 5 (2026-12-18): interfaz de la app hecha con `web-premium` (dos rondas de `web-revisor`: 3,7 y 3,9 sobre 5, sin vetos; la versión final, con 5 retoques más, no está puntuada) y revisada por Codex; `codigo-revisor` en modo «seguridad» revisó el firmware y el usuario aprobó sus tres arreglos, ya aplicados (2026-12-18). El usuario pidió el 2026-12-17 no limitarse por el coste. `C:\Workspace\ESP32\Txabola_02` (la versión con RemoteXY) queda intacta, solo como referencia: **tiene contraseñas escritas en el código y no se copia nada de ella al repositorio**.

## Siguiente paso exacto (2026-12-18, al cortar la sesión)

- **Fase 2 del proyecto TERMINADA (2026-12-18)**, las 4 fases de `PLAN-fase2-tareas.md`:
  - firmware: días, sol, horas de luz, temporizador, contrato v2, NVS v2 y aviso de «sin señal»;
  - app: `logika.mjs` v2, simulador v2 e interfaz (temporizador «Denbora batez» con el aviso del pastor, selector «Franjak / Argi orduak», botones de día, regla con las ventanas de hoy y el tramo del temporizador).
  - `README.md` escrito.
- **Comprobado:**
  - 5 pruebas C++ del PC; 56 de la app (`logika` y `aurkezpena`) y 30 de red y simulador (`sarea`);
  - compila sin avisos (flash 85 %, RAM 18 %);
  - `verificar.js`: 0 vetos y 0 avisos;
  - de punta a punta en Chromium contra el broker local y el simulador: temporizador del pastor con su aviso, horario con días, modo horas de luz y vista previa.
  - `web-revisor` (fase 4): 3,9 sobre 5, sin vetos. Se aplicaron 4 de sus 5 arreglos; la versión final no está puntuada.
- **Arreglos tras Codex (fase 4):**
  - un temporizador viejo ya no confirma uno nuevo (`aurreko_amaiera_s`);
  - horas, día de la semana y raya de «ahora» en la hora de la txabola (Europe/Madrid), no en la del móvil;
  - la hora del aviso «Kontuz» se calcula con el reloj del ESP32 (la diferencia se mide solo con estados en directo; con retenidos se usa el reloj del móvil);
  - en la vista previa del modo horas de luz no se dibuja una ventana que solo el ESP32 sabe calcular.
  - El ajuste del reloj, hecho después, no pasó por Codex (una sola pasada).
- **Siguiente paso:**
  1. El usuario: EMQX (cuenta, dos usuarios y permisos) y `src/sekretuak.h` (healthchecks.io ya está listo, ver abajo).
  2. Grabar y hacer P1–P5 y las pruebas del temporizador de más abajo, **con el energizador desconectado**.
  3. `codigo-arquitecto` nuevo para revisar que todo encaja, y publicar en GitHub (repositorio público, `docs/` en Pages; antes, `git push` lo autoriza el usuario).
- **Detalle menor pendiente:** el `erregistroa.json` de ejemplo trae `iraupena_s: 3600` en `tenporizadorea_amaitu`, pero el firmware y el simulador escriben 0 al acabar. Solo afecta al ejemplo.
- **Para el README:** compilar con «Core Debug Level: None»: con Debug o Verbose, `HTTPClient` imprime la URL de ntfy y la de healthchecks.io, que son secretas.
- **healthchecks.io configurado por el usuario (2026-12-18):** check «Txabola» con periodo de 5 min, gracia de 25 min y descripción en euskera; integración con ntfy en el tema secreto del usuario, con prioridad alta para «down». **Comprobado:** el aviso de prueba llegó al iPhone. Falta poner la URL de ping en `LATIDO_URL` y el mismo tema en `NTFY_GAIA` de `src/sekretuak.h`, mejor al final de la fase 2, cuando `sekretuak_adibidea.h` tenga todos los campos.
- **Descartado de Codex (fase 1):** un servidor que manda la cabecera byte a byte podría alargar la llamada más de 60 s. Es el mismo criterio que para ntfy: va por TLS a un servicio conocido, y el watchdog reinicia con el estado guardado.
- **Archivos tocados hoy:**
  - Firmware: `Txabola_03.ino`, `src/logika/mezuak.*`, `src/logika/zaintza.cpp`, `src/konfigurazioa.h`, `probak/*_proba.cpp`.
  - App: `docs/*` (interfaz nueva, `aurkezpena.mjs`, `sw.js`, `letrak/`, `ikonoak/`).
  - Pruebas: `probak/esp32_simulatua.*`, `probak/broker_lokala.mjs`, `probak/*.test.mjs`.
  - Documentos y configuración: `PLAN.md`, `PLAN-fase2.md`, `.gitignore`, `.impeccable/config.json`.
- **Procesos que dejé encendidos:** el broker local (8083) y `python -m http.server 8000`. Si se reinicia el PC, se pierden: los comandos para arrancarlos están en «Cómo retomar».

## Siguiente paso

1. **Aprobado por el usuario (2026-12-18), por diseñar:** aviso de «la txabola lleva X min sin señal» con un servicio de latido (healthchecks.io → ntfy), horario por días de la semana, luz del gallinero según el amanecer y el anochecer, y temporizador. Diseño en `PLAN-fase2.md`, con las respuestas del usuario y la revisión previa (2026-12-18); falta su aprobación y después el plan de trabajo.
2. README: cómo compilar y grabar, `src/sekretuak.h`, «Core Debug Level: None» (con Debug, `HTTPClient` imprime la URL con el tema de ntfy), **para trabajar en la valla, desconectar el energizador a mano**, subir `BERTSIOA` de `docs/sw.js` en cada publicación, versiones de MQTT.js y de las fuentes, cómo probar con el broker local.
3. `git init` (con `.claude/` en `.gitignore`), `codigo-arquitecto` nuevo para revisar que los módulos encajan, y pruebas P1–P5.
4. El usuario: crear la cuenta de EMQX Serverless (dirección, puerto WSS, los dos usuarios y sus permisos; si deja, prohibir publicar retenido en `txabola/agindua/#`), rellenar `src/sekretuak.h` y poner la URL en `BROKER_URL` de `docs/sarea.mjs`. Revisar los textos en euskera de la app (los escribió Claude).

**Ideas para el futuro (anotadas por el usuario el 2026-12-18):**
- Sensor de tensión de la valla: hoy «Piztuta» = el ESP32 cerró el relé, no que la valla pique. Hace falta un detector aislado de los pulsos de alta tensión (hardware, sin estudiar).
- Reloj DS3231 (unos 3 €): los horarios siguen tras un corte de luz aunque no haya internet.
- Sin decidir: actualización por wifi (OTA) y confirmar antes de apagar el pastor. Descartadas por ahora: usuarios separados y gráficas de historial.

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

## Qué no funciona o no se ha probado

- La conexión de la cuadra: el ESP32 antes se colgaba del PLC con wifi (TL-WPA4220) enchufado en la cuadra y a veces se caía. El usuario va a probar a poner el repetidor en la ventana de la casa que da a la cuadra; hay un cambio de rasante entre medias. Sin resolver.
- EMQX: la cuenta no está creada. Puertos, certificado raíz y permisos por usuario, sin confirmar.

## Hardware y seguridad

- **Probado en hardware real:** no.
- **Relés:** PIN 2 «Pastor» (energizador de la valla) y PIN 4 «OiloArgi» (luz del gallinero). Relé activo en alto: deducido de `Txabola_02`, sin confirmar con el montaje.
- **GPIO2** es pin de arranque: en la prueba P1 se mira si el relé del pastor hace clic al reiniciar. Si lo hace, el usuario decide si cambia el cable de pin.
- **Pruebas P1–P5 con el energizador desconectado.**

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
