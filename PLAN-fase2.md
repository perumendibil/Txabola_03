# Plan · Txabola_03 · fase 2: días, sol, temporizador y aviso de «sin señal»

**Fecha:** 2026-12-18 · **Tamaño:** proyecto · **Parte de:** `PLAN.md` (todo lo que no se dice aquí sigue igual).

## Para qué

- **Horario por días:** que una franja valga solo algunos días de la semana (por ejemplo, de lunes a viernes de 07:00 a 09:00, y el fin de semana de 09:00 a 11:00).
- **Luz del gallinero según el sol:** las gallinas ponen según las horas de luz del día, que cambian cada semana. Con un horario fijo hay que retocarlo a mano. Se dice «15 h de luz» y el ESP32 enciende por la mañana solo lo que falte.
- **Temporizador:** «encender durante 2 h» o «apagar durante 1 h», y que vuelva solo a lo de antes.
- **Aviso de «sin señal»:** hoy, si en la cuadra se van la luz y el internet a la vez, nadie se entera. Un corte de luz también apaga el energizador: el ganado puede salir.

## Objetivos, lo que no se hace y lo que sería un fracaso

- **Objetivos:** los cuatro de arriba, cumplidos por el ESP32 aunque no haya internet (salvo el aviso de «sin señal», que es justo para cuando no lo hay).
- **No se hace ahora** (anotado como idea futura en `TRASPASO.md`): sensor de tensión de la valla, reloj DS3231, fechas concretas (festivos), actualización por wifi.
- **Sería un fracaso aunque funcione:**
  - que el pastor vuelva a dar corriente tras un «apagar durante X» sin que el ESP32 haya intentado avisar (con internet, el aviso tiene que llegar);
  - que un horario guardado de la fase 1 se pierda al actualizar el firmware;
  - que la app pinte un estado que el ESP32 no ha confirmado.

## Decisiones del usuario (2026-12-18)

1. **Luz del gallinero:** por **horas de luz totales**, no con franjas pegadas al sol.
2. **Días:** **cada franja con sus días**.
3. **Temporizador:** **«encender durante X» y también «apagar durante X»** (el usuario aceptó el riesgo de que la valla vuelva a dar corriente sola). Protecciones:
   - aviso en la app al elegirlo;
   - aviso al móvil **5 min antes** de volver a dar corriente;
   - aviso al móvil **cuando vuelve a dar corriente**.
4. **Sin señal:** aviso al móvil a los **30 min** sin señal.
5. **El aviso previo solo informa:** el pastor vuelve a la hora prevista aunque el aviso no pueda llegar (sin internet, ntfy caído o un temporizador de menos de 5 min).
6. **Sin avisos cuando el horario enciende el pastor:** solo tras un temporizador. El horario es fijo y conocido.

## Enfoques

| Enfoque | Qué supone | Decisión |
|---|---|---|
| **A. Todo lo calcula el ESP32** (días, sol, temporizador) | Más lógica en el firmware, probada en el PC como la de la fase 1 | **Elegido:** los horarios siguen cumpliéndose sin internet, que es la idea del proyecto |
| B. La app calcula las horas del sol y manda franjas fijas cada pocos días | Firmware más simple | Descartado: depende de que alguien abra la app; sin móvil, el horario se queda viejo |
| C. Un servidor hace los cálculos | — | Descartado: el proyecto no tiene servidor y no lo quiere |

## Diseño

### 1 · Aviso de «sin señal» (independiente; va primero)

- Servicio gratuito **healthchecks.io**: un «check» con periodo de 5 min y gracia de 25 min. Si pasan 30 min sin latido, avisa. El usuario crea la cuenta.
  - **Sin comprobar:** que healthchecks.io avise directamente a ntfy. Si no puede, el aviso va por correo, o por un webhook a ntfy si lo permite.
- El ESP32 hace un GET HTTPS a la URL secreta del check **cada 5 min, solo si MQTT está conectado**. El latido significa «se puede controlar desde la app», no solo «hay internet».
- La URL va en `src/sekretuak.h` (`LATIDO_URL`). Con `BETETZEKO`, no se llama.
- **Cuenta como operación lenta:** nunca en la misma vuelta que `konektatzen_saiatu` ni que un aviso de ntfy. Los tiempos son los de ntfy (`NTFY_MAX_MS`), y el watchdog se alimenta después.
- Un latido que falla no se reintenta: el siguiente sale a los 5 min.

### 2 · Contrato MQTT, versión 2

**Las órdenes** (siguen siendo texto, nunca retenidas):

| Orden | Texto | Ejemplo |
|---|---|---|
| Estado | `<0\|1> <hora_movil_s>` (igual que antes) | `1 1797500000` |
| Temporizador | `<0\|1> <hora_movil_s> <duración_s>`: ese estado durante esos segundos (60 a 86 400) | `0 1797500000 3600` |
| Horario, modo franjas | `<0\|1> <hora_movil_s> HH:MM-HH:MM[/ddddddd] ...`, 0 a 4 franjas. `ddddddd` = 7 cifras `0`/`1` de lunes a domingo; sin `/`, todos los días | `1 1797500000 07:00-09:00/1111100 09:00-11:00/0000011` |
| Horario, modo horas de luz | `<0\|1> <hora_movil_s> A<HH:MM>`: horas de luz totales al día (01:00 a 20:00) | `1 1797500000 A15:00` |

- Una orden de horario de la fase 1 sigue siendo válida: sin `/` vale para todos los días.
- **Tamaño:** 4 franjas con días ocupan 92 bytes. `AGINDU_MAX_BYTE` pasa de 64 a **128**, y la cola de 4 órdenes, de 256 a 512 bytes.
- **Errores nuevos** en `erantzuna`: ninguno. Días mal escritos dan `eduki_okerra`; horas de luz fuera de rango, `ordutegi_okerra`.

**`egoera`** pasa a `"bertsioa":2`. La app de la fase 1, si algún móvil la tuviera guardada, diría «hay que actualizar» en vez de leer mal. Cada relé añade o cambia:

```json
"ordutegia":{"gaituta":true,"mota":"franjak",
             "tarteak":[{"piztu":"07:00","itzali":"09:00","egunak":"1111100"}]},
"gaur":[{"piztu":"07:00","itzali":"09:00"}],
"tenporizadorea":{"amaiera_s":1797503600,"piztuta":false,"ondoren":true}
```

- `mota`: `"franjak"` o `"argia"`. En modo `argia` no hay `tarteak` y sí `"argi_orduak":"15:00"`.
- `gaur`: las ventanas de hoy (hora local) que el ESP32 ha calculado y va a cumplir. En modo franjas, las franjas cuyo día es hoy; en modo argia, la ventana de la mañana. Puede estar vacía. **La app dibuja la regla con `gaur`:** el ESP32 es quien sabe la hora del sol.
- `tenporizadorea`: `null` si no hay. Si hay: cuándo acaba, el estado que impone y el estado al que volverá (`ondoren`, calculado como se explica en el punto 4).
- Eventos nuevos en `erregistroa`: `tenporizadorea_hasi` y `tenporizadorea_amaitu`, con `xehetasuna` = índice del relé e `iraupena_s` = la duración.
- `abisatu_berriz_piztean` de cada relé va también en `egoera` (la app lo necesita para su aviso).
- La orden de temporizador usa el mismo tema que la de estado (`txabola/agindua/<id>/egoera`): se distingue por el tercer número.
- **Tamaño del mensaje:** el peor caso de `egoera` crece (unos 260 bytes más por relé con 8 relés). Hay que **medirlo** en la prueba de `mezuak`, como en la fase 1, y subir `MEZU_MAX_BYTE` si hace falta, con un 10 % de margen. RAM sobra.

### 3 · Días y sol (en `src/logika/`)

- **Día de la semana** de una fecha local: cálculo por días desde 1970, sin tablas.
- `ordutegia_ebaluatu` sigue igual («manda el último cambio», en UTC). Lo que cambia:
  - mira los cambios de **los 8 últimos días**, no solo de hoy y de ayer: con días de la semana, tras un corte de varios días el último cambio puede ser de hace una semana;
  - una franja solo aporta cambios en los días marcados, **contados por el día en que empieza.** «L 22:00–06:00» se enciende el lunes y se apaga el martes a las 06:00, aunque el martes no esté marcado.
- **Validación con días:** dos franjas solo chocan si alguna vez se solapan de verdad. Por ejemplo, «L-V 07:00–09:00» y «S-D 08:00–10:00» no chocan. Una franja que cruza la medianoche choca con las del día siguiente si sus días se tocan. Sin días en común, se permite. Las mismas reglas en `logika.mjs` y en `mezuak`.
- **Hora del sol:** el algoritmo de la NOAA (versión simplificada, precisión de 1–2 min), con la latitud y la longitud de `sekretuak.h` (`KOKAPENA_LAT`, `KOKAPENA_LON`). Se redondean a 0,1°: unos 10 km, menos de 30 s de diferencia en el sol. Fuera del repositorio público.
- **Modo horas de luz:** cada día local, si `anochecer − horas_de_luz` es anterior al amanecer, la ventana es `[anochecer − horas_de_luz, amanecer]`. Si no, ese día no se enciende.
  - **Al amanecer hay siempre un cambio «apagar»**, haya ventana ese día o no (decisión mía): una orden manual de «encender» dura como mucho hasta el amanecer siguiente. Si no, en verano, sin ventanas durante semanas, la luz podría quedarse encendida hasta el otoño. Para encender un rato está el temporizador.
  - El encendido nunca antes de las 00:00 de ese día: no se enciende toda la noche.
  - Se cuentan como cambios para `ordutegia_ebaluatu` igual que una franja: «manda el último cambio» vale igual.

### 4 · Temporizador

- Una orden de temporizador pone el estado pedido y guarda en la NVS: cuándo acaba, el estado que impone y el estado que había antes.
- **Mientras dura**, el horario no actúa. Una orden manual o un temporizador nuevo lo cancelan o lo sustituyen.
- **Al acabar,** el relé vuelve a «como estaría sin el temporizador» (decisión mía, tras la revisión previa):
  - se restauran el estado de antes y el «último cambio» de antes, los dos guardados al empezar;
  - después, `ordutegia_ebaluatu` actúa como siempre: si el horario tuvo un cambio durante el temporizador, se aplica ahora; si no, se queda el estado de antes.
  - Así, una orden manual de antes del temporizador se respeta. Ejemplo: horario 07:00–21:00, «encender» a mano a las 22:00 y «apagar durante 1 h» a las 23:00. A las 00:00 vuelve a encenderse, no se queda apagado hasta las 07:00.
  - Si un temporizador sustituye a otro, se conserva el estado de antes del primero.
- **Si se va la luz**, sigue al volver, porque está en la NVS. Si acabó durante el corte, se aplica el final en cuanto haya hora.
  - Sin hora, el relé se queda como esté. Para «apagar durante X» es la dirección segura: la valla sigue sin corriente hasta que haya hora.
- **Avisos al móvil**, solo para los relés marcados con `abisatu_berriz_piztean = true` en la tabla de `konfigurazioa.h` (hoy, el pastor). Así no hay ningún caso especial en el código.
  - **5 min antes** de que el final del temporizador vuelva a encender el relé: «Pastorea 5 min barru piztuko da».
  - **Al volver a encenderse**: «Pastorea berriz piztuta (tenporizadorea amaitu da)».
  - Estos dos van **los primeros de la cola** y se mandan **aunque se haya llegado al máximo de 20 al día** (se dice por el serie): son seguridad, no información.
  - **Solo informan:** el relé vuelve a su hora aunque el aviso no salga (decisión 5). Si el temporizador dura menos de 5 min, el aviso previo sale al empezar.
  - Al elegir «apagar durante X», la app muestra la hora exacta a la que volverá la corriente.

### 5 · NVS: `ReleGordea` versión 2

- Campos nuevos:
  - modo (franjas o argia);
  - horas de luz;
  - días de cada franja (1 byte cada una);
  - temporizador: fin (int64), estado impuesto, estado de antes, y si ya se mandó el aviso de 5 min (para no repetirlo tras un reinicio).
- **Migración v1 → v2:** franjas con todos los días, modo franjas y sin temporizador. Es la primera migración real, como pide `PLAN.md`: se deja la struct v1, su traducción y una prueba con un registro v1 en `probak/datuak/`.

### 6 · App y simulador

- **Editor:**
  - selector de modo, «Franjas» u «Horas de luz»;
  - en franjas, 7 botones de día por franja (`Al Ar Az Og Ol Lr Ig`, de lunes a domingo, en euskera);
  - en horas de luz, un campo «Argi orduak» y la ventana de hoy (de `gaur`).
  - La vista previa de la regla sigue funcionando: en modo franjas, la app calcula qué franjas tocan hoy; en modo luz muestra la última `gaur` del ESP32 con «Gorde gabe».
- **Temporizador:** bajo el interruptor, «Denbora batez» abre la elección: encender o apagar, y 30 min, 1 h, 2 h, 4 h u otra.
  - Si el relé está marcado con `abisatu_berriz_piztean` (el pastor) y se elige apagar, aviso claro antes de mandar: «Denbora amaitzean, hesiak berriz korrontea izango du. Ez ukitu haria.» (texto a revisar por el usuario).
  - Mientras dura, la tarjeta dice hasta cuándo («Itzalita 18:30 arte; gero piztuko da») y la regla marca ese tramo.
- `probak/esp32_simulatua.*` sigue el contrato v2: días, temporizador con su final, y horas de luz con unas horas de sol fijas de prueba.

## Cómo se prueba

| Qué | Con qué | Casos que no pueden faltar |
|---|---|---|
| Días | g++ en el PC | «L-V 07:00–09:00» un sábado → EZER_EZ; una franja de lunes que cruza la medianoche se apaga el martes; validación: L-V con S-D a la misma hora → válido, L con L solapadas → no |
| Sol | g++ en el PC | Amanecer y anochecer de un lugar de referencia en los dos solsticios y un equinoccio, ±2 min frente a la calculadora de la NOAA (los valores se apuntan con su fuente); el día del cambio de hora; 15 h en junio → sin ventana; en diciembre → ventana que empieza antes del amanecer |
| Temporizador | g++ en el PC | «apagar 1 h» con horario que diría encendido → al acabar, encendido; sin horario → el estado de antes; corte de luz que se traga el final → al volver la hora, se aplica una vez; orden manual a mitad → cancela; aviso de 5 min, uno solo aunque haya un reinicio |
| NVS v2 | g++ en el PC | Registro v1 de `probak/datuak/` → MIGRATUTA con su estado y sus franjas (todos los días); v2 → ONDO; tamaño cortado → ILEGIBLEA |
| Mensajes | g++ y `node --test` | El `egoera` v2 de `probak/datuak/` sale byte a byte y la app lo lee; orden de 4 franjas con días (92 bytes) → ONDO; 129 bytes → EDUKI_OKERRA; orden de la fase 1 sin `/` → ONDO con todos los días; peor caso medido |
| Latido | En la placa | Desconectar el router 35 min → llega el aviso; con `BETETZEKO`, ninguna llamada |
| App | Navegador contra el broker local y el simulador | Editor de días y de horas de luz, temporizador con su aviso, regla con `gaur` y con el tramo del temporizador |

## Orden

1. Latido (pequeño, independiente).
2. Firmware lógico: días, sol, temporizador, contrato v2, NVS v2. Los dos primeros a la vez: no dependen el uno del otro.
3. `.ino` y `releak`/`biltegia`/`sarea` donde toque. Compilar y medir.
4. App (`logika.mjs`, `interfazea.js`) y simulador. Codex al final de cada fase.

## Lo que queda al constructor

- Nombres concretos de funciones y campos en euskera, la forma exacta de la struct v2 y su tamaño en bytes.
- Elegir la versión del algoritmo de la NOAA y la fuente de los valores de referencia de las pruebas.
- El aspecto del selector de días y del temporizador. Lo hace `web-premium` con el estilo actual.
