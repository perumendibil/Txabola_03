# Plan · JARVIS de la cuadra (asistente en la app)

**Fecha:** 2026-12-21 (actualizado el mismo día con las respuestas del usuario) · **Tamaño:** proyecto · **Firmware:** no se toca

> Este archivo va en la raíz y no en `docs/`, porque `docs/` se publica en GitHub Pages.

## Qué hace, en tres frases

Encima de «Azken gertaerak», una tarjeta **en euskera** resume las últimas 24 h y lo que necesita atención, o dice «Dena ondo». Un chat **en castellano** (escrito y, si el iPhone lo deja, por voz) responde preguntas sobre la cuadra. Puede **proponer** tres cosas: encender o apagar un relé, poner un temporizador o cambiar un horario. La app enseña la pregunta («Me has pedido encender el Pastorea. ¿Lo hago?») y la orden solo sale si se toca «Sí» en la pantalla, por el mismo camino que usan los interruptores y el editor de horarios.

## Qué significa «funciona»

1. Al abrir la app, la tarjeta aparece en menos de 5 s. Si no hay IA (sin internet, sin clave o sin cupo), se ve el resumen hecho con las reglas, con los eventos repetidos agrupados.
2. **Ninguna orden se publica sin tocar «Sí».** Lo comprueban pruebas automáticas con una IA de mentira que pide cosas raras:
   - un relé que no existe;
   - una duración fuera de rango;
   - un horario inválido;
   - varias acciones a la vez;
   - una acción con el gailua fuera de línea;
   - un «sí» dicho por voz.
3. El JARVIS no puede hacer nada que no permitan el interruptor o el editor en ese momento: la misma función decide en los dos casos.
4. Todo cabe en el cupo gratuito: el resumen solo se pide a la IA cuando el registro cambia, y como mucho una vez cada 10 min.

## Módulos

| # | Módulo (archivo) | Qué hace, en una frase | Depende de | ¿Toca el mundo? |
|---|---|---|---|---|
| 1 | **Puertas de órdenes**: `logika.mjs` (2 funciones de permiso) + `releAldatu` y `ordutegiaBidali` en `interfazea.js` | Dos funciones sin DOM dicen si ahora se puede mandar una orden de relé o de horario. Las dos únicas funciones que publican las usan y devuelven si han enviado | — | Sí: la orden sale por MQTT (`argitaratu`), como hasta ahora |
| 2 | `docs/laburpena.mjs` | Reglas: decide qué necesita atención, agrupa los repetidos y escribe el resumen en euskera sin IA | `aurkezpena.mjs` (horas) | No |
| 3 | `docs/jarvis.mjs` | Prepara lo que se envía a Gemini y lee su respuesta. Convierte la acción propuesta en una pregunta en castellano o en un «no puedo» | 1, 2, `aurkezpena.mjs` | No |
| 4 | `docs/gemini.mjs` | Llama a la API de Gemini y guarda en el móvil la clave y el último resumen | — | Sí: red y localStorage |
| 5 | `docs/ahotsa.mjs` | Pulsar para hablar (micrófono → texto) y leer la respuesta en voz alta | — | Sí: micrófono y altavoz |
| 6 | `docs/jarvis-pantaila.js` + `index.html` + `itxura.css` | Tarjeta, chat, botón de voz, campo de la clave y diálogo «¿Lo hago?». Lo hace `web-premium` | 2–5 y `interfazea.js` | Sí: pantalla |

```
ESP32 ─MQTT─> interfazea.js (app) ──ikuspegia()──> jarvis-pantaila.js
                                                    ├─ laburpena.mjs ──> tarjeta, en euskera (con o sin IA)
                                                    ├─ jarvis.mjs  <──>  gemini.mjs ──> Gemini
                                                    ├─ ahotsa.mjs (voz → texto del chat)
                                                    └─ diálogo «¿Lo hago?» ─toque «Sí»─┬─> releAldatu()     ─> releAldaketaBaimenduta()     ─> argitaratu()
                                                                                       └─> ordutegiaBidali() ─> ordutegiAldaketaBaimenduta() ─> argitaratu()
editor de horarios ─> ordutegiaGorde(t) ─> ordutegiaBidali()          interruptores ─> releAldatu()
```

**Las dos puertas.** En `interfazea.js`, solo dos funciones publican órdenes:

- `releAldatu` manda las de relé y los temporizadores;
- `ordutegiaBidali` manda las de horario.

Las dos piden permiso antes de enviar. Ningún archivo del JARVIS importa `sarea.mjs` ni `argitaratu`, y una prueba lo comprueba leyendo el texto de los archivos.

## Interfaces

Esto no se cambia sin volver a este plan. Los nombres de código van en euskera; la tarjeta, en euskera; el chat y el diálogo, en castellano.

### 1 · Puertas de órdenes (`logika.mjs` + `interfazea.js`)

```
ikuspegia = { egoera | null, freskoa: boolean, linean: boolean, zainak: [...] }   (lo que ya calcula la app)

releAldaketaBaimenduta(ikuspegia, releId: string, piztu: boolean, iraupena_s: number) -> { ok: true } | { ok: false, arrazoia }
    arrazoia: 'ezezaguna'      sin egoera, egoera vieja o gailua fuera de línea
              'rele_ezezaguna' el id no está en egoera.releak
              'ordurik_ez'     el ESP32 no tiene hora y no es «encender sin temporizador» (H1; mezuak.cpp:515-517)
              'zain'           ya hay una orden de estado de ese relé esperando confirmación
              'iraupena'       iraupena_s no es 0 ni un entero entre TENPORIZADORE_MIN_S y _MAX_S (60..86400 s)
    Son las comprobaciones que hoy hace releAldatu (líneas 208-213), sacadas a una función sin DOM.
    De paso se arregla un fallo: con egoera null, releAldatu lee app.egoera.ordua_s y salta un error.

ordutegiAldaketaBaimenduta(ikuspegia, releId: string) -> { ok: true } | { ok: false, arrazoia }
    arrazoia: 'ezezaguna' | 'rele_ezezaguna' | 'zain' (horario de ese relé pendiente) |
              'ordurik_ez' (sin hora, el firmware rechaza TODO horario: mezuak.cpp:517, prueba mezuak_proba.cpp:369)
    Comparte con la anterior una función privada para las tres primeras comprobaciones.

ordutegiBera(egoerakoa, eskatua) -> boolean       ya existe en logika.mjs (privada); solo se exporta

releAldatu(releId, piztu, iraupena_s = 0) -> Promise<boolean>
    Igual que hoy, pero devuelve true si el broker ha aceptado la orden y false si no.
    El motivo sale, como hoy, en la tarjeta del relé.

ordutegiaBidali(releId, ordutegia) -> Promise<boolean>        NUEVA: la parte sin DOM de ordutegiaGorde (líneas 237-277)
    1. Normaliza: en modo argia, { gaituta, mota:"argia", tarteak:[], argi_orduak }; en franjak, ordena las franjas
       por la hora de encendido, como hoy.
    2. ordutegiaBalidatu(…, min(egoera.tarte_max, AGINDU_TARTE_MAX)).
    3. ordutegiAldaketaBaimenduta. Ahora también exige datos frescos: el editor queda un poco más estricto que hoy.
    4. ordutegiAgindua, apunta en zainak y argitaratu.
    Si algo falla, escribe el motivo en app.editoreMezuak[releId], como hoy, y devuelve false.
    ordutegiaGorde(t) se queda en el editor: construye el horario a partir del borrador, enseña los errores
    junto a su franja (validando el borrador sin ordenar, como hoy) y llama a ordutegiaBidali.
```

### 2 · `laburpena.mjs` (reglas; sin red ni DOM; textos en euskera)

```
gertaerakLaburtu(gertaerak: Gertaera[] | null, ikuspegia, orain_ms: number) -> Laburpena
    Laburpena = { maila: 'ondo' | 'adi' | 'ezezaguna', puntuak: Puntua[], noiztik_s: number | null,
                  osoa: boolean, testua: string }
    Puntua    = { mota, releId?, kopurua, lehena_s | null, azkena_s | null, adi: boolean, testua }
    - Ventana: LABURPEN_LEIHOA_S = 86400 (últimas 24 h, decidido por el usuario).
      Un evento sin hora cuenta si en el anillo va detrás del último evento con hora anterior a la ventana.
    - Agrupa por tipo de evento, y por relé en los de relé: «Wifia 14 aldiz eten da, 02:00etatik 04:00etara».
    - osoa = false si el anillo está lleno (ERREGISTRO_LUZERA = 30, igual que konfigurazioa.h) y su evento más viejo
      es posterior al inicio de la ventana. Entonces testua lo dice: «03:12tik aurrerako datuak bakarrik daude».
    - gertaerak = null (el registro aún no ha llegado): maila 'ezezaguna' y «Gailuaren erregistroaren zain».
    - Si nada necesita atención: maila 'ondo' y el texto empieza por «Dena ondo».
    - Las horas, en Europe/Madrid (TXABOLA_ORDUA de aurkezpena.mjs).
    - Los textos de ejemplo son orientativos: que los revise alguien que escriba bien euskera.
    No da errores: un evento de tipo desconocido sale como información, con su nombre.
```

Reglas de atención (constantes con nombre arriba del archivo):

| Atención (`adi`) | Solo información |
|---|---|
| Gailua fuera de línea, o datos viejos (según `ikuspegia`) | `ordua_lortua`, `tenporizadorea_hasi` y `tenporizadorea_amaitu` |
| El ESP32 no tiene hora | Reinicio por `softwarea` (2) o por estar mucho tiempo sin red (6) |
| Pastorea apagado ahora sin temporizador (`ADI_ITZALITA_RELEAK = ["pastor"]`): el usuario lo quiere **siempre encendido** | Menos de `WIFI_ETEN_ADI_KOPURUA` (3) caídas de wifi o MQTT |
| Reinicio por vuelta de la corriente (1), fallo grave (3), watchdog (4) o tensión baja (5) | |
| Error de memoria (`biltegi_errorea`, en un evento o en egoera) y `lehenetsia` (un relé volvió a su estado por defecto) | |
| `WIFI_ETEN_ADI_KOPURUA` (3) o más caídas de wifi o MQTT | |

### 3 · `jarvis.mjs` (sin red ni DOM)

```
testuinguruaSortu(ikuspegia, gertaerak, laburpena, orain_ms) -> object
    Lo ÚNICO que se envía a Gemini:
      - hora actual;
      - gailua: en línea, datos frescos, con hora o sin ella;
      - relés: id, nombre, encendido, temporizador, horario completo (modo, franjas, días, argi_orduak) y tarte_max;
      - eventos de la ventana: hora, mota, xehetasuna;
      - laburpena.puntuak.
    No recibe la sesión ni la clave, así que no puede enviarlas.

laburpenEskaera(testuingurua) -> gorputza
    Cuerpo de generateContent, con esquema { testua }. Instrucciones: «en euskera, breve, solo lo que dicen los
    puntos; no añadas alarmas».

txatEskaera(testuingurua, historia, galdera: string) -> gorputza
    Esquema { testua, ekintzak: [{ rele_id, piztu?, iraupena_s?, ordutegia? }] },
      con ordutegia = { gaituta, mota: 'franjak'|'argia', tarteak?: [{ piztu, itzali, egunak }], argi_orduak? }.
    Instrucciones:
      - responde en castellano y breve;
      - no digas nunca que has hecho algo;
      - las acciones van en ekintzak;
      - un horario se propone ENTERO, como debe quedar, no solo lo que cambia.
    historia: los últimos HISTORIA_MAX_TXANDA (6) turnos, solo en memoria.
    galdera con más de GALDERA_MAX_KARAKTERE (500) → RangeError, antes de llamar.

erantzunaIrakurri(apiJson: unknown) -> { ok: true, testua, ekintzak: unknown[] } | { ok: false, errorea }
    errorea: 'blokeatuta'      finishReason distinto de STOP
             'erantzun_okerra' sin candidates, el texto no es JSON, o faltan campos o tienen otro tipo
    No confía en el esquema: lo vuelve a comprobar todo.

ekintzaProposatu(ekintzak: unknown[], ikuspegia) -> { mota: 'ezer' }
    | { mota: 'galdera', ekintza: { releId, piztu, iraupena_s } | { releId, ordutegia }, galdera: string }
    | { mota: 'ezin', testua: string }
    - 0 acciones → 'ezer'. Más de 1 → 'ezin': «Pídemelo de una en una».
    - rele_id tiene que ser un id de egoera.releak.
    - Cada acción lleva piztu o lleva ordutegia, nunca las dos ni ninguna.
    - Relé: piztu tiene que ser un boolean de verdad (no "true"); iraupena_s, ausente, 0 o un entero entre 60 y 86400.
      Después, releAldaketaBaimenduta.
      Pedir el estado que el relé ya tiene, sin temporizador → 'ezin': «El Pastorea ya está encendido».
    - Horario: ordutegiaBalidatu y ordutegiAgindua de logika.mjs, sin repetir reglas. Formatos:
        franjas «HH:MM-HH:MM[/ddddddd]», como mucho AGINDU_TARTE_MAX (4);
        luz «AHH:MM», de 01:00 a 20:00 horas de luz.
      Los dos modos valen para cualquier relé (editor y firmware). Después, ordutegiAldaketaBaimenduta.
      Si el horario es igual al actual (ordutegiBera) → 'ezin': «Ese horario ya está puesto».
    - Si algo falla → 'ezin', con el motivo en palabras.
    - La galdera la escribe el código, con el nombre que da egoera:
        «Me has pedido encender el Pastorea. ¿Lo hago?»
        «…apagar el Pastorea durante 10 min; después volverá a estar encendido. ¿Lo hago?»
        «Me has pedido cambiar el horario de Oilo argia.
         Ahora: 07:00–09:00 (lun–vie).
         Nuevo: 07:00–09:00 (lun–vie), 18:00–21:30 (todos los días). ¿Lo hago?»
        Modo luz: «Nuevo: modo luz, 15:00 h de luz al día (el gailua calcula las horas con el sol)».
        Desactivado: «Nuevo: desactivado (07:00–09:00 no se cumplirá)».
      Si el relé está en ADI_ITZALITA_RELEAK y el horario nuevo está activado, la galdera añade:
        «Ojo: con este horario el Pastorea se apagará fuera de esas horas» (ver la pregunta abierta).

ordutegiTestua(ordutegia) -> string                    la línea «Ahora:» o «Nuevo:», en castellano
    Usa egunakTestua de aurkezpena.mjs con un segundo argumento opcional nuevo:
      { laburdurak: ["lun","mar","mié","jue","vie","sáb","dom"], guztiak: "todos los días" }.
    Sin ese argumento, egunakTestua sigue dando euskera para la app: misma regla de rangos, sin copiarla.

laburpenGakoa(gertaerak, orain_ms) -> string     cambia si cambia el registro o la ventana
GEMINI_ERROREAK: { gakorik_ez, gako_okerra, kupoa, eredua, sarea, denbora, zerbitzaria, blokeatuta, erantzun_okerra }
    → frase en castellano, para el chat, que dice qué mirar
LABURPEN_ERROREAK: { gakorik_ez: "gakorik ez", kupoa: "kupoa agortuta", besteak: "IA ez dago eskuragarri" }
    → para la línea pequeña de la tarjeta, en euskera
```

### 4 · `gemini.mjs` (red y localStorage; fino)

```
GEMINI_EREDUA = "<lo fija C1>"   GEMINI_MUGA_MS = 10000   GEMINI_URL = …/v1beta/models/<eredua>:generateContent

geminiDeitu(gakoa, gorputza, { fetchFn = fetch, muga_ms } = {}) -> Promise<{ ok: true, json } | { ok: false, errorea }>
    POST con la clave en la cabecera x-goog-api-key, nunca en la URL; sin cookies; corta a los muga_ms.
    errorea: 'gakorik_ez'
             'gako_okerra'  400 por clave mala, o 403
             'kupoa'        429
             'eredua'       404
             'zerbitzaria'  5xx
             'sarea'        no hay red
             'denbora'      se ha cortado por tiempo
    No lanza excepciones por fallos de red. No escribe la clave en la consola ni en los mensajes de error.

gakoaGorde(gakoa) / gakoaKargatu() -> string | null / gakoaAhaztu()        clave «txabola.gemini»
    gakoaGorde lanza RangeError si la clave está vacía o tiene espacios.

laburpenaGorde({ gakoa, testua, sortua_ms }) / laburpenaKargatu() -> objeto | null      «txabola.jarvis.laburpena»
```

### 5 · `ahotsa.mjs` (micrófono y altavoz; fino; castellano)

```
ahotsaBadago() -> boolean                     existe webkitSpeechRecognition o SpeechRecognition
entzun({ testua(t: string), errorea(kodea: string) }) -> { gelditu() }
    es-ES, una sola frase, sin resultados a medias. Códigos: 'not-allowed', 'no-speech', 'network'…
esan(testua) -> void
    speechSynthesis con una voz es-*. Si no hay voz, no hace nada: el texto ya está en pantalla.
```

### 6 · `jarvis-pantaila.js` (contrato con `interfazea.js` y con `web-premium`)

```
jarvisHasi({ ikuspegia: () => ({ egoera, erregistroa, freskoa, linean, zainak }), releAldatu, ordutegiaBidali })
    -> { eguneratu() }
    interfazea.js lo llama una vez al arrancar y llama a eguneratu() desde marraztu().
    JARVIS solo lee lo que devuelve ikuspegia() y no lo modifica.
```

Qué hace (el diseño visual es de `web-premium`, con el estilo de `itxura.css`):

- **Tarjeta (euskera).**
  - Al abrir, pinta en el acto el resumen de las reglas.
  - Pide el resumen a la IA solo si se cumplen tres cosas: hay clave, el registro ha cambiado (`laburpenGakoa`) y han pasado al menos `LABURPEN_TARTE_MIN_S` (600 s) desde la última llamada. Cuando llega, cambia el texto.
  - El color (atención o normal) lo pone siempre `laburpena.maila`, nunca la IA.
  - Si la IA falla, queda el resumen de reglas con una línea pequeña: «Arauen laburpena (<LABURPEN_ERROREAK>)».
- **Chat (castellano).**
  - Solo en memoria. Todo se pinta con `textContent`.
  - Si hay una acción propuesta, se enseña solo la pregunta del código y no el texto de la IA. Así la IA no puede decir «ya lo he apagado».
  - Una línea fija: «JARVIS no hace nada sin que toques «Sí»».
- **Voz (castellano).**
  - El botón solo se ve si `ahotsaBadago()`.
  - El texto reconocido entra en el chat como si se hubiera escrito.
  - La respuesta se lee en voz alta solo si la pregunta se hizo por voz.
  - Si el reconocimiento no funciona, queda el micrófono del teclado del iPhone, que sirve en cualquier campo de texto.
- **Diálogo `<dialog>` (castellano), igual para relés y para horarios.**
  - Uno cada vez. El horario de antes y el de después se ven completos, en líneas separadas.
  - Al abrirse, el foco va a «No» y el micrófono se para.
  - Al tocar «Sí»:
    1. Solo cuenta un toque real (`event.isTrusted`).
    2. Si han pasado más de `BAIEZTAPEN_MUGA_MS` (60 000 ms), la pregunta ha caducado.
    3. Se vuelve a pedir permiso (`releAldaketaBaimenduta` u `ordutegiAldaketaBaimenduta`) con el estado de ese momento.
    4. `await releAldatu(...)` o `await ordutegiaBidali(...)`.
  - En el chat:
    - si se ha enviado: «Orden enviada; la tarjeta de Oilo argia dirá cuando el gailua la confirme»;
    - si no: «No se ha enviado: …».
  - El diálogo se cierra solo si, mientras está abierto:
    - el relé cambia de estado;
    - su horario cambia, por ejemplo desde el editor o desde otro móvil;
    - o el gailua se queda fuera de línea.
- **Clave.** Un campo para pegarla, con «Guardar» y «Olvidar». Nunca se vuelve a enseñar entera.
- **Cambios en archivos que ya existen.**
  - `index.html`: en `connect-src` se añade `https://generativelanguage.googleapis.com`.
  - `sw.js`: los 4 archivos nuevos van en `FITXATEGIAK` y se sube `BERTSIOA`. `sw.js` ya deja pasar sin tocarlas las peticiones a otros dominios.

## Cómo se prueba cada módulo

Las pruebas automáticas nunca gastan cupo real. Gemini se sustituye por un `fetch` de mentira (`probak/gemini_gezurra.mjs`, con respuestas por escenario) en Node, y por `page.route` en Playwright.

| Módulo | Con qué | Casos, con su resultado esperado |
|---|---|---|
| 1 Puertas | `probak/logika.test.mjs` (y las pruebas actuales siguen pasando; el editor, en la de punta a punta) | **Relé.** Normal: datos frescos, en línea, encender → ok. Bordes: iraupena_s 60 y 86400 → ok; 59, 86401, 90.5 y "600" → 'iraupena'; sin hora y encender → ok; sin hora y apagar, o con temporizador → 'ordurik_ez'. Errores: egoera null → 'ezezaguna', sin excepción; id que no existe → 'rele_ezezaguna'; orden pendiente → 'zain'. **Horario.** Normal → ok. Sin hora → 'ordurik_ez'. Horario pendiente → 'zain'. Datos viejos → 'ezezaguna' |
| 2 Reglas | `probak/laburpena.test.mjs` con `probak/datuak/erregistroa.json` y registros hechos a mano | Normal: 14 `wifi_etena` de 02:00 a 04:00 → un solo punto, con 14, 02:00 y 04:00, en atención. Bordes: registro vacío → «Dena ondo»; 30 eventos, todos dentro de la ventana → osoa false y «…tik aurrerako datuak bakarrik»; eventos sin hora tras un reinicio; 2 caídas, por debajo del umbral → información; tipo desconocido → información. Error: gertaerak null → 'ezezaguna' |
| 3 Jarvis | `probak/jarvis.test.mjs`, con IA de mentira | **Relé.** Normal: `[{rele_id:"pastor", piztu:true}]` → «Me has pedido encender el Pastorea. ¿Lo hago?». Bordes: temporizador de 600 s → la frase lleva «durante 10 min»; el estado que ya tiene → 'ezin'; [] → 'ezer'. Errores, todos 'ezin' con su motivo: relé "valla", iraupena_s 30 o 100000, piztu "true", 2 acciones, gailua fuera de línea, datos viejos. **Horario.** Normal: oiloargi `07:00-09:00` lun–vie → galdera con «Ahora:» y «Nuevo:» completos. Pastor con horario activado → la galdera lleva el «Ojo». Bordes: modo luz 15:00 → «modo luz, 15:00 h». Errores, todos 'ezin': «7:00», franjas que se solapan o se tocan, 5 franjas, egunak «0000000», luz 00:30 o 20:30, luz con franjas, relé que no existe, sin hora, igual al actual, piztu y ordutegia en la misma acción. **Otros.** Respuesta que no es JSON, o bloqueada → errorea. `testuinguruaSortu` con una sesión metida en ikuspegia → la contraseña no aparece en el JSON enviado |
| 4 Gemini | `probak/gemini.test.mjs`, con fetch de mentira | Normal: 200 → ok y el json. Errores: 400, 403, 404, 429 y 500; un fetch que lanza; un fetch que no responde nunca → 'denbora' a los muga_ms. La clave va en la cabecera y no en la URL. Con la consola espiada, la clave no aparece nunca. Guardar una clave vacía → RangeError |
| 5 Voz | Playwright con un `webkitSpeechRecognition` de mentira y, después, el iPhone a mano (C3) | Normal: «enciende la luz» → mensaje en el chat. Borde: sin la API → no hay botón. Error: 'not-allowed' → aviso de que se puede usar el micrófono del teclado |
| 6 y todo junto | Playwright + broker local + `esp32_simulatua` + IA de mentira, con un suscriptor de prueba en `txabola/agindua/#` que cuenta las órdenes | **Relé.** La IA propone encender → diálogo y **0 órdenes**; «No» → 0; «Sí» → exactamente 1, `1 <s>`. **Horario.** La IA propone un horario → 0; «Sí» → exactamente 1 publicación en `txabola/agindua/oiloargi/ordutegia`, con el contenido de `ordutegiAgindua`, y la tarjeta enseña el horario cuando el simulador lo confirma. **Seguridad.** Un «sí» por voz con el diálogo abierto → 0. El simulador se desconecta con el diálogo abierto y se toca «Sí» → 0 y mensaje. El horario cambia desde el editor con el diálogo abierto → el diálogo se cierra. Pregunta caducada → 0. **Sin IA.** IA con 8 s de retraso → el resumen de reglas se ve en menos de 5 s. 429 → resumen de reglas y «kupoa agortuta». Sin clave → resumen de reglas. **Otros.** Ningún mensaje de consola contiene la clave. Prueba de texto: ningún archivo del JARVIS importa `sarea.mjs` ni `argitaratu` |

## Orden

0. **Comprobaciones tempranas** C1 y C2, desde el PC, antes de construir encima (ver «Lo que no se sabe todavía»).
1. **Módulo 1, las puertas.** Va primero porque es la seguridad y los demás lo usan. Incluye sacar `ordutegiaBidali` de `ordutegiaGorde` y comprobar que el editor sigue igual. Revisión de Codex.
2. **Módulos 2 y 4**, con C1 hecho. Revisión de Codex.
3. **Módulo 3**, que usa el 1 y el 2. Incluye el argumento nuevo de `egunakTestua`. Revisión de Codex.
4. **Módulos 6 y 5**, con `web-premium`. La prueba de punta a punta, en verde.
5. **`codigo-revisor` en modo seguridad** sobre los dos caminos de órdenes:
   - las dos funciones de permiso;
   - `releAldatu`, `ordutegiaBidali` y `ordutegiaGorde`;
   - `ekintzaProposatu`;
   - el diálogo de `jarvis-pantaila.js`.

   Es aparte de la revisión de Codex de cada módulo. La pide `ROBOTS.md` antes de usarlo con el energizador.
6. **Publicar y probar en el iPhone** (C3):
   1. relé y horario, primero con la **Oilo argia**;
   2. después, el Pastorea, con alguien delante de la valla;
   3. apuntarlo en `TRASPASO.md`.

Pueden ir a la vez: 1, 2 y 4. El 5 puede ir junto al 6.

## Decisiones, con su porqué

- **Dos puertas, cada una con su función de permiso sin DOM, que comparten las comprobaciones básicas.** Las usan a la vez la app (interruptor y editor) y el JARVIS, así que «el JARVIS no puede más que la app» se cumple por construcción. No se cambia `txartelaMarraztu`, que solo pinta.
- **La IA propone y el código decide.** La acción llega como datos y se valida entera con los validadores que ya hay. La pregunta y el «Sí» son del código. La IA propone el horario entero, no solo el cambio, para que la pregunta enseñe exactamente lo que se va a enviar. Descartado: dejar que la IA escriba la pregunta, porque podría decir una cosa y mandar otra.
- **Respuesta en JSON con esquema** (`responseSchema`) y no con *function calling*. Así hay una sola llamada por pregunta y no hay que devolverle el resultado al modelo. Si el modelo no acepta esquema (C1), se pide el JSON en las instrucciones y la validación es la misma.
- **Idiomas.** Decisión del usuario: la tarjeta en euskera, como el resto de la app; el chat, la voz y el diálogo en castellano. Si el euskera de la IA es flojo (C1), la tarjeta se queda solo con el texto de las reglas y no se escribe la llamada de resumen.
- **`fetch` directo a la API REST:** sin librería nueva ni nada en `vendor/`.
- **Ahorro de cupo.**
  - Una petición por pregunta.
  - El resumen, solo cuando el registro cambia y como mucho cada 10 min: con el wifi cayéndose, cada caída publica un registro nuevo.
  - Historial de 6 turnos.
- **Clave nueva en un proyecto de Google sin facturación,** restringida a la API de Gemini. Si se filtra, solo se gasta el cupo gratis y no dinero. Motivo: otra web comparte el origen `perumendibil.github.io`, y cualquier página de ese origen puede leer localStorage. Es el mismo riesgo que ya se aceptó con la sesión MQTT.
- **El resto de la familia** ve el resumen de reglas y no usa la IA. El JARVIS es solo del usuario, como se decidió.
- **Datos que salen a Google:**
  - qué se envía: estado, horarios y eventos de la cuadra, y lo que se escriba en el chat;
  - qué hace Google con ellos: para usuarios del EEE, Suiza y Reino Unido, las condiciones de uso de datos de los servicios de pago valen para todo, también para el cupo gratuito. Google no usa los prompts para mejorar sus productos (comprobado en https://aistudio.google.com/docs/terms el 2026-12-21);
  - límite: esos términos piden servicios de pago a las apps que usan otras personas del EEE, y aquí solo lo usa el usuario.

## Lo que no se sabe todavía

- **C1 · API desde el navegador y calidad del euskera.** Con la clave nueva:
  - `GET https://generativelanguage.googleapis.com/v1beta/models` da el nombre exacto de Flash-Lite y si acepta `responseSchema` y `systemInstruction`.
  - Un `fetch` desde `http://127.0.0.1:8000` con Playwright dice si CORS deja pasar la cabecera `x-goog-api-key`.
  - **Ojo:** `index.html` lleva `<meta name="referrer" content="no-referrer">`. Si la clave se restringe por web de origen, la llamada necesita `referrerPolicy: "origin"`; si no, la restricción será solo por API.
  - Un resumen de muestra con `probak/datuak/erregistroa.json`: el usuario juzga si el euskera es bueno. Si no lo es, la tarjeta se queda con las reglas.
  - Lo hace quien implemente; la clave la crea el usuario.
- **C2 · Cupo gratuito real de Flash-Lite.** Los blogs hablan de unas 15 peticiones/min y unas 500/día. Se mira en la página de límites de Google y en AI Studio. Si es mucho menor, se sube `LABURPEN_TARTE_MIN_S`.
- **C3 · Voz en el iPhone, con la app instalada.** Hay que ver tres cosas:
  - si `webkitSpeechRecognition` funciona en modo standalone en es-ES;
  - si pide permiso cada vez;
  - si `speechSynthesis` tiene voz en castellano.

  Solo se puede probar con la app publicada. Si falla, se oculta el botón y queda el dictado del teclado. No bloquea nada.

## Decididas por el usuario (2026-12-21)

1. **Horario en el Pastorea: se permite, con aviso.** La pregunta añade «Ojo: con este horario el Pastorea se apagará fuera de esas horas». No hay una regla aparte para el JARVIS.
2. **El editor pasa a ser más estricto:** con la puerta compartida, para guardar un horario exige también datos frescos (`FRESKO_MAX_S`). El usuario lo aceptó.

## Al cerrar

- **`TRASPASO.md`:**
  - una fila nueva en «Qué funciona» por cada módulo, con sus pruebas y sus números;
  - el resultado de C1–C3, con la nota sobre el euskera;
  - la revisión de seguridad;
  - la primera prueba con el pastor: qué se pidió, qué se publicó y qué hizo el relé.
- **`README.md`:**
  - cómo crear la clave (proyecto sin facturación, restricciones), dónde pegarla y cómo olvidarla;
  - cómo cambiar `GEMINI_EREDUA` si Google retira el modelo (error «modelo no encontrado»);
  - las pruebas nuevas;
  - en «Seguridad de la valla»: «El JARVIS no sustituye a desconectar el energizador a mano».
