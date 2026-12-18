# Fase 2 · Plan de trabajo

> **Para quien lo ejecute:** se trabaja con la skill `codigo`: un `codigo-escritor` por tarea, como mucho 3 a la vez, y Codex al final de cada fase (regla del CLAUDE.md del usuario). Los pasos usan casillas (`- [ ]`).

**Objetivo:** horario por días, luz del gallinero por horas de luz, temporizador y aviso de «sin señal», según `PLAN-fase2.md`.

**Arquitectura:** toda la lógica nueva es C++ puro en `src/logika/` y se prueba con g++ en el PC. `src/plaka/` y el `.ino` solo la conectan. La app lee el contrato v2 en `docs/logika.mjs` y lo dibuja en `docs/interfazea.js`.

**Tecnología:** Arduino-ESP32 3.3.12, PubSubClient 2.8, g++ 15.2 (`-std=c++17 -Wall -Wextra -Werror`), Node 24 (`node --test`), MQTT.js 5.18.

**Diseño:** `PLAN-fase2.md` (aprobado el 2026-12-18). Se lee junto a este plan; `PLAN.md` sigue valiendo en todo lo que no cambia.

## Restricciones globales

- Nombres y comentarios del código en euskera; textos de la app en euskera; documentos para el usuario en castellano.
- Pruebas del PC solo en `probak/`. Includes relativos (`../konfigurazioa.h`).
- Ninguna dependencia nueva.
- Compilar con `arduino-cli … --warnings all` sin ningún aviso; la flash por debajo del 100 % (hoy, 83 %).
- `src/sekretuak.h` no se crea en el proyecto. Se compila en una copia en el scratchpad con `sekretuak_adibidea.h`.
- Valores fijos del diseño:
  - días = 7 bits, lunes en el bit 0;
  - temporizador de 60 a 86 400 s;
  - horas de luz de 01:00 a 20:00;
  - `AGINDU_MAX_BYTE = 128`;
  - `"bertsioa":2` en `egoera`;
  - latido cada 5 min;
  - aviso previo 5 min antes.
- Los dos avisos de seguridad del temporizador (5 min antes y al volver a encenderse) van al principio de la cola y no cuentan para el máximo de 20 al día. Solo informan: el relé vuelve a su hora aunque no salgan.

## Lo que más puede fallar (cada línea tiene su prueba en la tarea indicada)

1. **Un registro v1 guardado en una placa de la fase 1** tiene que pasar a v2 sin perder estado ni franjas (tarea 7).
2. **Una orden de horario de la fase 1, sin `/`**, tiene que valer para todos los días (tarea 6).
3. **El modo horas de luz el día del cambio de hora** (29-03 y 25-10) tiene que dar la ventana bien en hora local (tarea 4).
4. **Un temporizador que acaba mientras el ESP32 no tiene hora** no cambia nada hasta que haya hora, y luego actúa una sola vez (tarea 5).
5. **Una app guardada en el móvil (v1) que recibe `"bertsioa":2`** tiene que decir «eguneratu» y no leer mal (tarea 9).

---

## Fase 0 · Repositorio

### Tarea 0: `git init`

- [ ] Añadir `.claude/` a `.gitignore`.
- [ ] `git init`, comprobar con `git status` que no aparecen `src/sekretuak.h`, `probak/node_modules/` ni `*.exe`, y hacer el primer commit con todo el estado actual.

## Fase 1 · Latido

### Tarea 1: aviso de «sin señal» (healthchecks.io)

**Archivos:**
- Modificar: `src/konfigurazioa.h`, `src/sekretuak_adibidea.h`, `src/logika/zaintza.h/.cpp`, `src/plaka/sarea.h/.cpp`, `Txabola_03.ino`.
- Prueba: `probak/zaintza_proba.cpp`.

**Interfaces que produce:**
- `constexpr uint32_t LATIDO_TARTEA_MS = 300000;` (en `konfigurazioa.h`).
- `LATIDO_URL` (en `sekretuak_adibidea.h`, `"BETETZEKO"`).
- `bool latidoa_behar_da(uint32_t orain_ms, uint32_t azken_ms, bool behin_bidalia, bool mqtt_ok)` (en `zaintza`).
- `bool latidoa_bidali()` (en `sarea`): GET HTTPS a `LATIDO_URL` con los mismos tiempos que ntfy. `true` si responde 2xx; `false` sin red, con `BETETZEKO` o si falla.

- [ ] **Prueba primero:** en `zaintza_proba.cpp`, `latido_probak()`:
  - sin MQTT → `false`;
  - el primero con MQTT → `true`;
  - a 299 999 ms → `false`;
  - a 300 000 → `true`;
  - con `millis()` dando la vuelta: azken 4 294 900 000 y orain 200 000 (267 296 ms) → `false`; azken 4 294 800 000 (367 296 ms) → `true`. (Corregido el 2026-12-18: el escritor vio que el caso original daba menos de 300 000 ms.)
- [ ] Ejecutar: falla (no existe la función).
- [ ] Escribir `latidoa_behar_da` y ejecutar: pasa.
- [ ] `latidoa_bidali` en `sarea.cpp`, reutilizando el cliente TLS de ntfy (paquete de raíces del núcleo).
- [ ] En el `.ino`, dentro de `sarea_kudeatu`: si `latidoa_behar_da(...)` y no se ha hecho ya una operación lenta en la vuelta, llamar a `latidoa_bidali()`. Después:
  - marcar la operación lenta;
  - `watchdog_elikatu()`;
  - guardar `azken_ms` aunque falle (no se reintenta).
- [ ] Compilar la copia con `--warnings all`: 0 avisos. Ejecutar las 3 pruebas del PC.
- [ ] Codex (fase 1) sobre el diff; arreglar los avisos reales y hacer commit.

## Fase 2 · Lógica (C++ puro, se prueba en el PC)

### Tarea 2: días de la semana (`ordutegia`) — puede ir a la vez que la 3

**Archivos:** `src/logika/ordutegia.h/.cpp`, `probak/ordutegia_proba.cpp`.

**Interfaces que produce:**
- `constexpr uint8_t EGUN_GUZTIAK = 0x7F;`
- En `Tartea`, el campo `uint8_t egunak = EGUN_GUZTIAK;`. Con el valor por defecto, `Tartea{420, 540}` sigue valiendo todos los días y las pruebas de la fase 1 no cambian.
- `uint8_t asteko_eguna(int32_t urtea, int32_t hila_1_12, int32_t eguna_1_31)`: 0 = lunes … 6 = domingo.
- `ordutegia_ebaluatu` (misma firma):
  - mira los cambios de las 8 últimas fechas locales;
  - una franja aporta sus cambios solo en las fechas cuyo día de la semana está en `egunak`;
  - el apagado de una franja que cruza la medianoche cae en la fecha siguiente.
- `ordutegia_baliozkoa`:
  - `egunak == 0` → no válido;
  - dos franjas chocan solo si sus intervalos de la semana (un círculo de 10 080 minutos) se solapan o se tocan.

- [ ] **Pruebas primero:**
  - `asteko_eguna(2026,12,18)` = 4 (viernes) y `asteko_eguna(2028,2,29)` = 1;
  - «L-V 07:00–09:00» (`0x1F`) un sábado a las 08:00 → `EZER_EZ`;
  - «L 22:00–06:00» (`0x01`): el martes a las 05:00 → sigue encendida; a las 06:00 → `ITZALI`;
  - tras un corte de 6 días, una franja de solo lunes se aplica una vez;
  - validación:
    - `0x1F` con `0x60` a la misma hora → válido;
    - dos franjas del lunes solapadas → no;
    - «D 22:00–06:00» con «L 05:00–07:00» → no (chocan a través del fin de semana);
    - `egunak = 0` → no.
  - Todas las pruebas de la fase 1 siguen pasando.
- [ ] Ejecutar: fallan. Escribir el código. Ejecutar: pasan.

### Tarea 3: sol (`eguzkia`, archivo nuevo) — puede ir a la vez que la 2

**Archivos:** crear `src/logika/eguzkia.h/.cpp` y `probak/eguzkia_proba.cpp`.

**Interfaces que produce:**
- `struct Kokapena { double lat; double lon; };`
- `struct EguzkiOrduak { int64_t irteera_s; int64_t sarrera_s; bool baliozkoa; };` (en UTC).
- `EguzkiOrduak eguzkia_kalkulatu(int32_t urtea, int32_t hila_1_12, int32_t eguna_1_31, const Kokapena& k)`: algoritmo de la NOAA, cenit 90,833°.

- [ ] **Pruebas primero**, con valores de la calculadora de la NOAA (`gml.noaa.gov/grad/solcalc`) para lat 43,3 y lon −2,9. Se apuntan en la prueba con la URL y la fecha de consulta. Tolerancia ±120 s.
  - Fechas: 2026-06-21, 2026-12-21, 2026-03-20, 2026-03-29 y 2026-10-25.
- [ ] Ejecutar: fallan. Escribir el código. Ejecutar: pasan. Compilar para el ESP32 (`double` va por software: medir el tiempo en la tarea 8).

### Tarea 4: modo horas de luz (`ordutegia`) — después de la 2 y la 3

**Archivos:** `src/logika/ordutegia.h/.cpp`, `probak/ordutegia_proba.cpp`.

**Interfaces que produce:**
- `enum class OrdutegiMota : uint8_t { FRANJAK, ARGIA };`
- En `Ordutegia`: `OrdutegiMota mota = OrdutegiMota::FRANJAK; uint16_t argi_orduak_min = 0;`
- La firma cambia a `ordutegia_ebaluatu(const Ordutegia& o, int64_t orain_s, int64_t azken_aldaketa_s, const Kokapena& k)`.
- `uint8_t gaurko_leihoak(const Ordutegia& o, int64_t orain_s, const Kokapena& k, Tartea* irteera, uint8_t max)`: las ventanas de hoy en minutos locales, para `gaur`.
- Validación: `ARGIA` exige `argi_orduak_min` entre 60 y 1200 y `kopurua == 0`.

- [ ] **Pruebas primero** (15 h = 900 min):
  - 21-06 → ninguna ventana; a la salida del sol, `ITZALI`;
  - 21-12 → ventana desde la puesta del sol − 15 h hasta la salida;
  - 20 h el 21-12 → la ventana empieza a las 00:00, no antes;
  - una orden manual de «encender» a las 12:00 → a la salida del sol del día siguiente, `ITZALI`;
  - 29-03 y 25-10 → la ventana en hora local es la correcta (punto 3 de lo que más puede fallar).
- [ ] Ejecutar: fallan. Escribir el código. Ejecutar: pasan.
- [ ] Actualizar a la firma nueva las llamadas de las pruebas de la tarea 2 y de la fase 1 (con un `Kokapena` de prueba) y las del `.ino`; en el `.ino`, `Kokapena` sale de `KOKAPENA_LAT` y `KOKAPENA_LON` de `sekretuak.h`.

### Tarea 5: temporizador (`tenporizadorea`, archivo nuevo) — después de la 4

**Archivos:** crear `src/logika/tenporizadorea.h/.cpp` y `probak/tenporizadorea_proba.cpp`.

**Interfaces que produce:**
- `struct Tenporizadorea { bool aktiboa; int64_t amaiera_s; bool piztuta; bool aurreko_piztuta; int64_t aurreko_aldaketa_s; bool abisua_bidalita; };`
- `void tenporizadorea_hasi(Tenporizadorea* t, bool* piztuta, int64_t* azken_aldaketa_s, bool piztu, int64_t orain_s, uint32_t iraupena_s)`: si ya había uno activo, conserva el `aurreko_*` del primero.
- `enum class TenporizadoreEkintza { EZER_EZ, ABISATU_AURRETIK, AMAITU };`
- `TenporizadoreEkintza tenporizadorea_ebaluatu(Tenporizadorea* t, bool* piztuta, int64_t* azken_aldaketa_s, bool ondoren_piztuta, int64_t orain_s)`:
  - `orain_s == -1` → `EZER_EZ`;
  - `ABISATU_AURRETIK` una sola vez, si `ondoren_piztuta` y falta 300 s o menos;
  - `AMAITU` restaura `aurreko_*` y lo desactiva.
- `bool tenporizadorea_ondoren(const Tenporizadorea& t, const Ordutegia& o, const Kokapena& k)`: el estado tras el final = el de antes, y encima `ordutegia_ebaluatu` en `amaiera_s` con el último cambio de antes.
- `void tenporizadorea_utzi(Tenporizadorea* t)`: una orden manual lo cancela.

- [ ] **Pruebas primero:**
  - «apagar 1 h» con horario 07:00–21:00 a las 12:00 → al acabar, encendido;
  - el ejemplo de `PLAN-fase2.md`: encendido a mano a las 22:00 y «apagar 1 h» a las 23:00 → a las 00:00, encendido;
  - sin horario → el estado de antes;
  - un temporizador sobre otro → vuelve al estado de antes del primero;
  - el final sin hora (`-1`) → `EZER_EZ`, y en cuanto hay hora → `AMAITU` una vez (punto 4);
  - el aviso previo, uno solo, aunque se llame 100 veces o tras «reiniciar» copiando la struct;
  - un temporizador de 120 s → el aviso previo en la primera evaluación.
- [ ] Ejecutar: fallan. Escribir el código. Ejecutar: pasan.

### Tarea 6: contrato v2 (`mezuak`, `konfigurazioa`) — después de la 4 y la 5

**Archivos:** `src/konfigurazioa.h`, `src/logika/mezuak.h/.cpp`, `src/logika/zaintza.h` (dos `GertaeraMota` nuevos), `probak/mezuak_proba.cpp`, `probak/datuak/egoera.json` y `erregistroa.json`, y un ejemplo nuevo `probak/datuak/agindua_ordutegia_v2.txt`.

**Interfaces que produce:**
- `AGINDU_MAX_BYTE = 128`.
- `JSON_BERTSIOA = 2`.
- `ReleDeskribapena` gana `bool abisatu_berriz_piztean`. En `RELEAK`: pastor `true` y oiloargi `false`.
- `Agindua` gana `uint32_t iraupena_s` (0 = sin temporizador).
- `GertaeraMota::TENPORIZADOREA_HASI` y `TENPORIZADOREA_AMAITU`, con sus textos `tenporizadorea_hasi` y `tenporizadorea_amaitu`.
- `EgoeraDatuak` gana tablas por relé:
  - `Tartea gaur[RELE_MAX][ORDUTEGI_TARTE_MAX]` y `uint8_t gaur_kopurua[RELE_MAX]`;
  - `Tenporizadorea tenporizadoreak[RELE_MAX]` y `bool ondoren[RELE_MAX]`.
- Formato exacto: el de `PLAN-fase2.md`, punto 2.

- [ ] **Pruebas primero:**
  - orden de 4 franjas con días (92 bytes) → ONDO; 129 bytes → `EDUKI_OKERRA`;
  - `07:00-09:00` sin `/` → ONDO con `EGUN_GUZTIAK` (punto 2);
  - `/1111102` y `/111110` → `EDUKI_OKERRA`;
  - `A15:00` → ONDO; `A00:30` y `A21:00` → `ORDUTEGI_OKERRA`; `A15:00` mezclado con franjas → `EDUKI_OKERRA`;
  - temporizador `0 <t> 3600` → ONDO con `iraupena_s = 3600`; `59` y `86401` → `EDUKI_OKERRA`;
  - `egoera` igual byte a byte a `probak/datuak/egoera.json` (el nuevo, con `gaur` y `tenporizadorea`);
  - el peor caso medido e impreso: si pasa de `MEZU_MAX_BYTE`, subirlo con un 10 % de margen y comprobar el `static_assert` del búfer.
- [ ] Ejecutar: fallan. Escribir el código. Ejecutar: pasan.

### Tarea 7: NVS v2 (`mezuak`) — después de la 6

**Archivos:** `src/logika/mezuak.h/.cpp`, `probak/mezuak_proba.cpp`, crear `probak/datuak/rele_gordea_v1.hex` (los 28 bytes v1 en hexadecimal).

**Interfaces que produce:**
- `RELE_GORDEA_BERTSIOA = 2`.
- `ReleGordea` gana `Tenporizadorea tenporizadorea` (el `Ordutegia` ya trae `mota`, `argi_orduak_min` y los `egunak`).
- `RELE_GORDEA_BYTE`: el tamaño v2 que salga, campo a campo y en little-endian, como v1.
- `rele_gordea_irakurri_bytetatik` traduce v1 a v2 y devuelve `MIGRATUTA`.

- [ ] **Pruebas primero:**
  - el hexadecimal v1 → `MIGRATUTA` con su estado, sus franjas, `EGUN_GUZTIAK`, `FRANJAK` y sin temporizador (punto 1);
  - v2 de ida y vuelta → ONDO e igual;
  - v2 cortado → `ILEGIBLEA`;
  - versión 3 → `BERTSIO_EZEZAGUNA`.
- [ ] Ejecutar: fallan. Escribir el código. Ejecutar: pasan.
- [ ] Codex (fase 2) sobre el diff de las tareas 2 a 7; arreglar los avisos reales y hacer commit.

## Fase 3 · Firmware

### Tarea 8: `.ino` y `biltegia`

**Archivos:** `Txabola_03.ino`, `src/plaka/biltegia.cpp` (solo si el tamaño del blob lo pide), `src/sekretuak_adibidea.h` (`KOKAPENA_LAT` y `KOKAPENA_LON` = `BETETZEKO`, como `double` 0.0 con un comentario y un aviso por el serie si valen 0).

- [ ] En el bucle:
  - las órdenes de temporizador llaman a `tenporizadorea_hasi`; una orden manual de estado llama a `tenporizadorea_utzi`;
  - con hora, `tenporizadorea_ebaluatu` va antes que `ordutegia_ebaluatu`, y mientras el temporizador esté activo el horario no se evalúa;
  - `AMAITU` → evento `tenporizadorea_amaitu` y, si el relé tiene `abisatu_berriz_piztean` y queda encendido, el aviso «berriz piztuta»;
  - `ABISATU_AURRETIK` → el aviso de 5 min.
- [ ] La cola de avisos:
  - `abisua_gehitu_lehentasunez(...)`: al principio de la cola y sin `abisua_onartu`; con la cola llena, desplaza al último;
  - `gaur` y `tenporizadorea` en `egoera`.
- [ ] Mostrar por el serie cuánto tarda `eguzkia_kalkulatu` (un `micros()` alrededor de la primera llamada).
- [ ] Compilar la copia: 0 avisos; anotar la flash y la RAM. Ejecutar todas las pruebas del PC.
- [ ] Codex (fase 3) sobre el diff; arreglar los avisos reales y hacer commit.

## Fase 4 · App y simulador

### Tarea 9: `docs/logika.mjs` v2

**Archivos:** `docs/logika.mjs`, `probak/logika.test.mjs`.

**Interfaces que produce:**
- `JSON_BERTSIOA = 2`.
- `egoeraIrakurri` valida `mota`, `egunak` (7 caracteres `0`/`1`), `argi_orduak`, `gaur`, `tenporizadorea` (`null` u objeto) y `abisatu_berriz_piztean`.
- `ordutegiaBalidatu` con días: el círculo de la semana, igual que la tarea 2.
- `ordutegiAgindua` escribe `/ddddddd` solo si no son todos los días; en modo `argia` escribe `A<HH:MM>`.
- `releAgindua(releId, piztu, orain_ms, iraupena_s = 0)`.
- `zainDaudenakEguneratu` confirma un temporizador cuando `tenporizadorea.amaiera_s` coincide (±2 s).

- [ ] **Pruebas primero:**
  - `bertsioa: 1` → error «bertsio ezezaguna» (punto 5);
  - los casos de validación de la tarea 2;
  - el texto de `ordutegiAgindua` es igual a `probak/datuak/agindua_ordutegia_v2.txt`;
  - `releAgindua(..., 3600)` → `0 <s> 3600`.
- [ ] Ejecutar: fallan. Escribir el código. Ejecutar: pasan.

### Tarea 10: simulador v2 — a la vez que la 11

**Archivos:** `probak/esp32_simulatua.mjs/.html`, `probak/sarea.test.mjs`.

- [ ] El lector de órdenes v2 da los mismos resultados que `mezuak` (los casos de la tarea 6).
- [ ] Temporizador con su final real, días, y modo luz con unas horas de sol fijas de prueba (07:00 y 19:00).
- [ ] `egoera` v2 igual a `probak/datuak/egoera.json`.
- [ ] `node --test probak/sarea.test.mjs` pasa.

### Tarea 11: interfaz (`web-premium`, retoque grande sobre lo que hay) — a la vez que la 10

**Archivos:** `docs/interfazea.js`, `docs/aurkezpena.mjs`, `docs/index.html`, `docs/itxura.css`, `probak/aurkezpena.test.mjs`, `docs/sw.js` (`BERTSIOA` → `"txabola-2"`).

- [ ] Editor:
  - selector «Franjak / Argi orduak»;
  - 7 botones de día por franja (`Al Ar Az Og Ol Lr Ig`, `aria-pressed`);
  - un campo «Argi orduak» con la ventana de hoy (`gaur`).
  - Prueba en `aurkezpena.test.mjs`: qué franjas tocan hoy a partir de los días (para la vista previa).
- [ ] Temporizador:
  - «Denbora batez»: encender o apagar, y 30 min, 1 h, 2 h, 4 h u otra;
  - con `abisatu_berriz_piztean` y «apagar», el aviso antes de mandar, con la hora exacta a la que vuelve la corriente;
  - en la tarjeta: «Itzalita HH:MM arte; gero piztuko da»;
  - en la regla, el tramo del temporizador.
- [ ] La regla dibuja `gaur`.
- [ ] De punta a punta en el navegador contra el broker local y el simulador. `verificar.js`: 0 vetos. Una ronda de `web-revisor`.
- [ ] Codex (fase 4) sobre la lógica de `interfazea.js`, `aurkezpena.mjs` y `logika.mjs`; arreglar los avisos reales y hacer commit.
- [ ] Actualizar `TRASPASO.md` y el README: healthchecks (periodo 5 min y gracia 25 min), coordenadas en `sekretuak.h`, y lo pendiente de la fase 1.
