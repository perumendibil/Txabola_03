# Plan · Txabola_03

**Fecha:** 2026-12-17 · **Tamaño:** proyecto · **Sustituye a:** `Txabola_02` (RemoteXY), que queda como referencia y no se toca.

## Qué hace, en tres frases

Un ESP32 en la cuadra controla dos relés (PIN 2 «Pastor», el energizador de la valla, y PIN 4 «OiloArgi», la luz del gallinero), ejecuta sus horarios él solo aunque no haya internet y recuerda en su memoria (NVS) el estado, los horarios y un registro de eventos. Se comunica por MQTT con EMQX Serverless y manda avisos al móvil con ntfy.sh. Una app web instalable (PWA, en GitHub Pages, con los textos en euskera) deja a la familia ver el estado y cambiar relés y horarios.

## Qué significa «funciona»

1. Tras desenchufar el ESP32 10 s, cada relé vuelve al estado que tenía, y el registro de la app muestra el arranque con su motivo.
2. Con el router apagado, un horario se ejecuta en su minuto (si el ESP32 tenía hora válida); sin hora válida no se ejecuta ninguno.
3. El 29-03 y el 25-10 la hora local cambia sola (pruebas de `ordutegia` en el PC y P2 en la placa).
4. En la app un relé aparece encendido solo cuando el ESP32 lo confirma; una orden sin confirmar a los 10 s muestra «sin confirmación».
5. Las pruebas del PC pasan: `g++` (firmware) y `node --test` (app).

## Módulos

Un solo repositorio público: la carpeta `Txabola_03/` es a la vez el sketch de Arduino y el repositorio. Arduino solo compila la raíz y `src/`; GitHub Pages publica solo `docs/`. Los secretos van en `src/sekretuak.h`, fuera de git.

| # | Módulo (archivo) | Qué hace, en una frase | Depende de | ¿Toca el mundo? |
|---|---|---|---|---|
| 1 | `src/konfigurazioa.h` (+ `src/sekretuak.h`, fuera de git) | Pines, tabla de relés (con su estado por defecto) y sensores, máximos y tamaños de búfer, tiempos, temas MQTT; los secretos, aparte | — | No |
| 2 | `src/logika/` (`ordutegia`, `mezuak`, `zaintza`) | Las reglas: hora local y horarios, formato de los mensajes y de lo guardado, cuándo reintentar, reiniciar o avisar, registro en RAM | 1 | No (C++ puro, sin `Arduino.h`) |
| 3 | `src/plaka/releak` | La única puerta a los pines de los relés | 1 | Pin |
| 4 | `src/plaka/biltegia` | Lee y escribe la NVS (estado de relés, horarios, registro, contador de arranques) | 1, 2 | Flash |
| 5 | `src/plaka/sarea` | Wifi, hora NTP, MQTT con TLS y POST a ntfy | 1 | Red |
| 6 | `Txabola_03.ino` | Arranca en estado seguro y une todo en el bucle | 1–5 | — |
| 7 | `docs/logika.mjs` | La lógica de la app: leer y validar mensajes, horarios, órdenes pendientes | — | No |
| 8 | `docs/sarea.mjs` | Cliente MQTT por WebSocket seguro y sesión guardada en el móvil | 7 | Red, `localStorage` |
| — | `docs/index.html`, `interfazea.js`, `manifest.webmanifest`, `sw.js` | Lo visual, con el estilo «Caserío editorial». **Lo hace `web-premium`**; aquí solo los datos mínimos | 7, 8 | Pantalla |

```
relés ← releak ← [Txabola_03.ino: bucle] → sarea → EMQX ⇄ docs/sarea.mjs → docs/logika.mjs → pantalla
                   ↑ logika/   ↕ biltegia (NVS)       ↘ ntfy.sh → móvil
```

## El contrato MQTT (lo comparten firmware y app)

Prefijo `txabola/` (constante en los dos lados). Las órdenes **nunca** van retenidas.

| Tema | Quién publica | Retenido | Contenido |
|---|---|---|---|
| `txabola/egoera` | ESP32, al cambiar algo y cada 60 s | Sí | JSON: descripción y estado de todo (abajo) |
| `txabola/konektatuta` | ESP32 `"1"` al conectar; el broker `"0"` (último deseo, LWT) | Sí | `"1"` / `"0"` |
| `txabola/erregistroa` | ESP32, al conectar y con cada evento nuevo | Sí | JSON: los 30 últimos eventos |
| `txabola/erantzuna` | ESP32, si rechaza una orden | No | JSON: tema de la orden y motivo |
| `txabola/agindua/<rele_id>/egoera` | App | **No** | `"<0\|1> <hora_movil_s>"`, p. ej. `1 1797500000` |
| `txabola/agindua/<rele_id>/ordutegia` | App | **No** | `"<0\|1> <hora_movil_s> [HH:MM-HH:MM ...]"`: activado, hora del móvil y de 0 a 4 franjas. P. ej. `1 1797500000 07:00-09:00 18:00-21:30` |

Una orden ocupa como mucho 60 bytes (4 franjas); el firmware acepta hasta `AGINDU_MAX_BYTE = 64` y rechaza lo que pase de ahí sin leerlo. El ESP32 se suscribe a `txabola/agindua/#` con QoS 1 (PubSubClient solo publica con QoS 0, pero se puede suscribir con QoS 1).

`egoera` (una línea, sin espacios; los nombres los pone el firmware, la app dibuja una tarjeta por elemento):

```json
{"bertsioa":1,"ordua_s":1797500000,"ntp_s":1797496400,"piztuta_s":86400,"eten_laburrak":2,"biltegi_errorea":false,"tarte_max":4,
 "releak":[{"id":"pastor","izena":"Pastorea","piztuta":true,
            "ordutegia":{"gaituta":true,"tarteak":[{"piztu":"07:00","itzali":"09:00"},{"piztu":"18:00","itzali":"21:30"}]}}],
 "sentsoreak":[{"id":"wifi","izena":"Wifi seinalea","balioa":-78,"unitatea":"dBm"}]}
```

`ordua_s` es la hora UTC del ESP32 y `ntp_s` la de su última sincronización NTP correcta. **En C++ «sin hora» es `-1`; en el JSON es `null`.** El firmware convierte `-1` en `null` al escribir y la app solo acepta un número o `null`. `tarte_max` le dice a la app cuántas franjas admite el firmware, para que no lo tenga escrito por su cuenta. La señal wifi (RSSI) es el primer «sensor»: así la tarjeta genérica de sensor queda probada desde el primer día. En `erregistroa`, cada evento lleva `ordua_s`, `abiaraztea`, `piztuta_s`, `mota` (texto), `xehetasuna` (número) e `iraupena_s`. Los dos ejemplos (`egoera` y `erregistroa`) se guardan en `probak/datuak/` y **los usan las pruebas de los dos lados**: el firmware tiene que escribir exactamente ese texto y la app tiene que leerlo. Así el contrato no se desajusta.

**Tamaño del búfer MQTT.** PubSubClient trae 256 bytes, que no bastan. En un paquete caben la cabecera (5 bytes como mucho), la longitud del tema (2), el tema y el contenido. Caso peor, con los máximos de `konfigurazioa.h` (`RELE_MAX = 8` con 4 franjas cada uno, `SENTSORE_MAX = 8`, id ≤ 12 bytes, nombre ≤ 24, unidad ≤ 8):
- `egoera` ≈ 190 de cabecera + 8 × 255 por relé + 8 × 98 por sensor ≈ **3 000 bytes**;
- `erregistroa` ≈ 30 eventos × 139 + 30 ≈ **4 200 bytes** (el mayor).

Por eso `MEZU_MAX_BYTE = 4608` (4,5 KiB, un 10 % sobre el caso peor), `GAI_MAX_BYTE = 48` (el tema más largo, `txabola/agindua/<id de 12>/ordutegia`, ocupa 38) y `MQTT_BUFFER_BYTE = MEZU_MAX_BYTE + GAI_MAX_BYTE + 7 = 4663`. Se reserva una vez, en `setup()`, con `setBufferSize()`, y se mira lo que devuelve. 4,6 KB de los unos 320 KB de RAM del ESP32 no pesan, así que no hace falta partir el registro.

### Añadido al cerrar el paso 1 (2026-12-17)

**Códigos del contrato.** `mota` y `xehetasuna` de cada evento de `erregistroa`:

| `mota` | `xehetasuna` |
|---|---|
| `abiaraztea` | Motivo: 0 `ezezaguna`, 1 `argia` (vuelve la corriente), 2 `softwarea`, 3 `panikoa`, 4 `watchdog`, 5 `tentsio_baxua`, 6 `konexiorik_ez` (reinicio por no tener MQTT) |
| `wifi_etena` | Código de desconexión del wifi |
| `mqtt_etena` | Estado de PubSubClient al empezar el corte: -4 el servidor no contestó, -3 se cerró la conexión |
| `ordua_lortua` | 0 |
| `lehenetsia` | Índice del relé en `RELEAK` |
| `biltegi_errorea` | 0 |
| `tenporizadorea_hasi`, `tenporizadorea_amaitu` | Índice del relé |
| `eskuz_piztu`, `eskuz_itzali` | Índice del relé. Orden de la app o de JARVIS que cambia algo; una orden repetida no se apunta (2026-12-23) |
| `ordutegiak_piztu`, `ordutegiak_itzali` | Índice del relé. Lo ha cambiado el horario (2026-12-23) |

**Cortes agrupados (2026-12-23):** cada evento lleva también `kopurua`. En `wifi_etena` y `mqtt_etena`, los cortes con el mismo motivo que empiezan en menos de 3 h (`ETEN_TALDE_S`) van en un solo evento: `kopurua` = cuántos, `iraupena_s` = la suma y `ordua_s` = el final del primero. En los demás es 1. Un registro sin `kopurua` (firmware anterior) se lee como 1.

- `erregistroa` = `{"bertsioa":1,"gertaerak":[…]}`, del evento más viejo al más nuevo.
- `erantzuna` = `{"bertsioa":1,"gaia":"<tema de la orden>","errorea":"<código>"}`, con código `gai_ezezaguna`, `rele_ezezaguna`, `eduki_okerra`, `ordutegi_okerra`, `zaharregia` u `ordurik_ez` (el ESP32 no tiene hora; añadido el 2026-12-18).
- `egoera`, `erregistroa` y `erantzuna` llevan `"bertsioa":1` (`JSON_BERTSIOA`).

**Ejemplos del contrato** en `probak/datuak/` (en una línea, sin salto de línea al final): `egoera.json`, `erregistroa.json`, `erantzuna.json` y `agindua_ordutegia.txt` (una orden de horario de 4 franjas, 60 bytes).

**Dónde va cada cosa:**
- `ReleDeskribapena` y `SentsoreDeskribapena` se declaran en `konfigurazioa.h`, no en `mezuak.h`: si no, los dos archivos se incluirían el uno al otro. `logika/` incluye `konfigurazioa.h`; `konfigurazioa.h` no incluye nada del proyecto.
- Todos los valores ajustables (tiempos, máximos, búferes, temas) están en `konfigurazioa.h` y los módulos los leen de ahí. Solo se quedan en su módulo `ORDUTEGI_TARTE_MAX`, `ALDAKETA_EZEZAGUNA` y `RELE_GORDEA_BERTSIOA`.
- `RELE_AKTIBOA_GOIAN` (en `konfigurazioa.h`, hoy `true`): `releak` lo usa para saber qué nivel es «apagado». Con un relé activo en bajo, poner LOW al arrancar lo encendería.
- `konfigurazioa.h` comprueba su tabla al compilar (`static_assert`): ids con a-z, 0-9 y `_`, de 12 bytes como mucho y sin repetir; nombres sin `"` ni `\`; pines sin repetir y fuera de GPIO6–11 y ≥ 34.
- Las pruebas del PC van en `probak/`, nunca en `src/`: Arduino compila todo lo que hay en `src/`, y el `main()` de una prueba rompería el sketch.

Usuarios del broker, solo dos: `txabola-esp32` (publica `egoera`, `konektatuta`, `erregistroa` y `erantzuna`; se suscribe a `agindua/#`) y un único usuario de familia con permiso «mandar» (lee `txabola/#` y publica en `txabola/agindua/#`). Todo lo demás, denegado. Cada móvil conecta con un identificador de cliente aleatorio: con el mismo usuario y el mismo identificador, el broker echaría al primero.

## Interfaces

**Esto es lo que no se cambia sin volver a este plan.** Tiempos con `_ms`/`_s`, señal en `_dBm`. Los instantes son **segundos UTC** (`int64_t`); la hora local solo se calcula para comparar con los horarios.

### 2 · `src/logika/ordutegia.h`

```
ALDAKETA_EZEZAGUNA = INT64_MIN
ORDUTEGI_TARTE_MAX = 4
struct Tartea    { uint16_t piztu_min; uint16_t itzali_min; }        // minuto del día local, 0..1439
struct Ordutegia { bool gaituta; uint8_t kopurua; Tartea tarteak[ORDUTEGI_TARTE_MAX]; }   // kopurua 0..4
enum class Ekintza { EZER_EZ, PIZTU, ITZALI }
struct OrduLokala { int32_t urtea, hila_1_12, eguna_1_31, ordua, minutua, segundoa; bool udakoa; }

bool udako_ordua_da(int64_t utc_s)
    Regla de la UE: CEST desde el último domingo de marzo a las 01:00 UTC hasta el último domingo de octubre a las 01:00 UTC.
OrduLokala utc_lokalera(int64_t utc_s)
int64_t lokala_utcra(int32_t urtea, int32_t hila_1_12, int32_t eguna_1_31, uint16_t min_egunean)
    Hora repetida de octubre (02:00–03:00) → el instante de la PRIMERA pasada (CEST).
    Hueco de marzo (02:00–03:00 no existe) → el instante del salto (01:00 UTC = 03:00 CEST).
bool ordutegia_baliozkoa(const Ordutegia& o)
    false si: kopurua > 4; algún minuto ≥ 1440; en una franja encender == apagar; o dos franjas
    se solapan o se tocan (una apaga a las 12:00 y otra enciende a las 12:00: que se junten en una).
Ekintza ordutegia_ebaluatu(const Ordutegia& o, int64_t orain_s, int64_t azken_aldaketa_s)
    Toma los cambios de todas las franjas en la fecha local de hoy y de ayer, pasa cada uno a UTC con lokala_utcra
    y se queda con el más reciente que sea ≤ orain_s. Si es posterior a azken_aldaketa_s, lo devuelve; si no, EZER_EZ.
    Desactivado, 0 franjas u orain_s = -1 → EZER_EZ.
```

**Por qué el horario se compara en UTC:** en la hora que se repite en octubre, el reloj local vuelve atrás. Si se comparan horas locales, una orden manual en la segunda pasada parece más antigua que un cambio del horario de la primera, y el horario la pisaría. En UTC el tiempo siempre avanza. Así, un cambio de horario dentro de la hora repetida se ejecuta una sola vez, en la primera pasada. La regla del cambio de hora está en el código y se prueba en el PC; ya no depende de la cadena `TZ` (la que fallaba en `Txabola_02`). Si la UE quita el cambio de hora, se cambia solo `udako_ordua_da`.

**Franjas que cruzan la medianoche:** si encender es mayor que apagar (`22:00-06:00`), la franja empieza un día y acaba al siguiente. Está permitida; como las franjas no se pueden solapar, solo una puede cruzar la medianoche. `00:00` es un minuto válido (`18:00-00:00` apaga a medianoche).

**La regla que lo une todo: «manda el último cambio».** Cada relé guarda en la NVS el instante UTC de su último cambio. Una orden de la app o guardar un horario apunta «ahora»; el horario actúa cuando su siguiente cambio es más reciente. Con una sola regla se cubren: la orden manual dura hasta el siguiente cambio del horario; un cambio que pasó durante un corte se aplica al volver la hora; y la hora que no existe en marzo no se pierde. Si un cambio se hizo sin hora válida, se apunta `ALDAKETA_EZEZAGUNA` y el bucle lo convierte en «ahora» al llegar la hora.

### 2 · `src/logika/mezuak.h`

```
ReleDeskribapena y SentsoreDeskribapena: declarados en konfigurazioa.h (ver «Añadido al cerrar el paso 1»).
struct EgoeraDatuak { tablas de relés y sensores con su número; piztuta[]; ordutegiak[]; float balioak[];
                      int64_t ordua_s; int64_t ntp_s (los dos -1 = desconocido); uint32_t piztuta_s;
                      uint16_t eten_laburrak; bool biltegi_errorea; }

size_t egoera_json_idatzi(char* bufferra, size_t tamaina_byte, const EgoeraDatuak& d)
size_t erregistroa_json_idatzi(char* bufferra, size_t tamaina_byte, const Erregistroa& e)
size_t erantzuna_json_idatzi(char* bufferra, size_t tamaina_byte, const char* gaia, AginduErrorea e)
    Devuelven los bytes escritos; 0 si no cabe (no se publica nada y se dice por el puerto serie).
    -1 se escribe null. Un valor de sensor de más de 10 caracteres se escribe null y se dice por el serie.
enum class AginduErrorea { ONDO, GAI_EZEZAGUNA, RELE_EZEZAGUNA, EDUKI_OKERRA, ORDUTEGI_OKERRA, ZAHARREGIA, ORDURIK_EZ }
AginduErrorea agindua_irakurri(const char* gaia, const char* edukia, size_t luzera_byte,
                               const ReleDeskribapena* releak, uint8_t kopurua, int64_t orain_s, Agindua* irteera)
    El contenido NO acaba en '\0' (así lo da PubSubClient): se copia con su longitud.
    Más de AGINDU_MAX_BYTE = 64 → EDUKI_OKERRA. Más de 4 franjas o un horario que no pasa
    ordutegia_baliozkoa → ORDUTEGI_OKERRA.
    ZAHARREGIA si la hora del móvil difiere más de AGINDU_ZAHARTZE_MAX_S = 120 s de orain_s.
    ORDURIK_EZ si orain_s = -1 (sin hora no se sabe si la orden es vieja; decisión del usuario del 2026-12-18:
    tras un reinicio sin NTP, una orden vieja retenida o repetida podría apagar el pastor). Excepción (2026-12-19,
    revisión de seguridad H1, aprobada por el usuario): sin hora se acepta «encender» sin temporizador, para poder
    reactivar la valla si un temporizador de apagado quedó a medias tras un corte de luz sin red.

RELE_GORDEA_BERTSIOA = 1
struct ReleGordea { uint8_t bertsioa; bool piztuta; Ordutegia ordutegia; int64_t azken_aldaketa_s; }   // unos 32 bytes
enum class GordeEmaitza { ONDO, MIGRATUTA, ILEGIBLEA, BERTSIO_EZEZAGUNA }
GordeEmaitza rele_gordea_irakurri_bytetatik(const uint8_t* datuak, size_t luzera_byte, ReleGordea* irteera)
    Versión actual → ONDO. Versión antigua conocida → la traduce conservando estado y horarios → MIGRATUTA.
    Tamaño que no corresponde a su versión, o horario que no pasa ordutegia_baliozkoa → ILEGIBLEA.
    Versión que no conoce (más nueva o 0) → BERTSIO_EZEZAGUNA.
    Quien suba RELE_GORDEA_BERTSIOA deja la struct vieja, su traducción y una prueba con un registro viejo de probak/datuak/.
```

### 2 · `src/logika/zaintza.h`

```
KonexioErabakia konexioa_eguneratu(Konexioa* k, uint32_t orain_ms, bool wifi_ok, bool ordua_ok, bool mqtt_ok)
    → { bool saiatu; bool berrabiarazi; GertaeraMota amaitutako_etena; uint32_t etenaldia_s }
    saiatu: en cuanto vuelve el wifi y luego cada KONEXIO_SAIAKERA_TARTE_MS = 60 000.
    MQTT no se intenta hasta tener hora (por si el TLS la necesita para el certificado), salvo que
    pasen NTP_ITXARON_MAX_MS = 30 000 con wifi y sin hora: entonces se intenta igual, para que un NTP roto no deje sin MQTT.
    Un corte < ETEN_LABUR_MAX_S = 30 s solo suma a eten_laburrak (no se escribe en la NVS).
uint32_t berrabiarazteko_muga_ms(uint8_t segidako_berrabiarazteak)
    30 min × 2^n, máximo 4 h. El contador vive en la NVS y vuelve a 0 al conectar MQTT.
void erregistroa_gehitu(Erregistroa* e, const Gertaera& g)            // anillo de ERREGISTRO_LUZERA = 30; lleno → pisa el más viejo
uint8_t erregistroa_orduak_zuzendu(Erregistroa* e, uint32_t abiaraztea, int64_t orain_s, uint32_t piztuta_orain_s)
    Pone hora a los eventos de este arranque que no la tenían. Devuelve cuántos cambió.
bool abisua_onartu(AbisuKontua* a, int64_t orain_s)                   // máx. ABISU_MAX_EGUNEKO = 20
struct Gertaera { int64_t ordua_s (-1 = desconocida); uint32_t abiaraztea; uint32_t piztuta_s;
                  GertaeraMota mota; int16_t xehetasuna; uint32_t iraupena_s; }
GertaeraMota: ABIARAZTEA (xehetasuna = motivo: luz, software, pánico, watchdog, tensión baja, sin conexión),
              WIFI_ETENA (código de desconexión), MQTT_ETENA (estado de PubSubClient), ORDUA_LORTUA,
              LEHENETSIA (relé puesto en su estado por defecto; xehetasuna = índice del relé), BILTEGI_ERROREA
```

### 3 · `src/plaka/releak.h`

```
void releak_hasieratu()     Pone cada pin en LOW (apagado) y después lo hace salida. Lo primero de setup().
bool rele_ezarri(uint8_t indizea, bool piztu, uint32_t orain_ms)
    false (y mensaje serie) si el índice no existe o si el mismo relé cambió hace < RELE_TARTE_MIN_MS = 2000.
bool rele_piztuta(uint8_t indizea)
```

### 4 · `src/plaka/biltegia.h`

```
bool biltegia_hasieratu()
enum class IrakurketaEmaitza { ONDO, MIGRATUTA, HUTSIK, ILEGIBLEA }
IrakurketaEmaitza rele_gordea_irakurri(const char* rele_id, ReleGordea* irteera)
    HUTSIK: la clave no existe (primer arranque). Si existe, la traduce rele_gordea_irakurri_bytetatik;
    BERTSIO_EZEZAGUNA cuenta como ILEGIBLEA. MIGRATUTA: quien llama la vuelve a guardar con la versión actual.
bool rele_gordea_idatzi(const char* rele_id, const ReleGordea& r)      solo si cambió algo (desgaste de la flash)
bool erregistroa_irakurri(Erregistroa* irteera) / erregistroa_idatzi(const Erregistroa& e)
bool abiarazteak_irakurri(Abiarazteak* a) / abiarazteak_idatzi(const Abiarazteak& a)
    Abiarazteak = { número de arranque, reinicios seguidos por conexión, motivo del próximo reinicio }
```
Si la NVS falla, las funciones `bool` devuelven `false`; quien llama apunta `BILTEGI_ERROREA` y lo pone en `egoera`.

### 5 · `src/plaka/sarea.h`

```
void sarea_hasieratu()                wifi sin reconexión automática; NTP en UTC (configTime(0, 0, …), la primera vez que hay wifi):
                                      la hora local la calcula logika; apunta cada sincronización correcta con
                                      sntp_set_time_sync_notification_cb; setBufferSize(MQTT_BUFFER_BYTE), comprobando lo que devuelve
void sarea_begiztatu()                mqtt.loop(); la llamada de vuelta solo copia la orden a una cola de 4 huecos (AGINDU_ILARA_LUZERA)
bool mezua_atera(JasotakoMezua* m)    saca una orden de la cola; false = vacía.
                                      JasotakoMezua = { char gaia[GAI_MAX_BYTE+1]; char edukia[AGINDU_MAX_BYTE] (sin '\0'); size_t luzera_byte }
                                      (cambio del paso 3: la cola es de sarea en vez de una MezuDeia del .ino)
Keepalive MQTT 30 s (con 15 s, una vuelta lenta haría que el broker cortara). TLS con el paquete de raíces del núcleo
(useBuiltinCACertBundle), no una raíz fija: Let's Encrypt (ntfy) cambia de cadena al renovar.
void konektatzen_saiatu()             sin wifi → WiFi.begin; con wifi y sin MQTT → conecta (máx. 15 s), se suscribe a agindua/# con QoS 1
                                      y publica konektatuta=1
bool wifi_konektatuta() / mqtt_konektatuta()
bool argitaratu(const char* gaia, const char* edukia, bool atxikia)   false si no hay conexión o falla
bool abisua_bidali(const char* testua)   POST HTTPS a ntfy, máx. 10 s; false y código HTTP por el serie
int32_t rssi_dBm()
int64_t ordua_utc_s()                 -1 si la hora es anterior a 2026-01-01 (1767225600)
int64_t azken_ntp_s()                 instante UTC de la última sincronización NTP correcta; -1 si no hubo ninguna en este arranque
int32_t azken_wifi_eten_arrazoia() / azken_mqtt_egoera()
```

### 6 · `Txabola_03.ino` (sin funciones públicas; este es el orden)

`setup`: releak apagados → leer la NVS y restaurar cada relé, según lo que devuelva `rele_gordea_irakurri`:

| Resultado | Qué se hace |
|---|---|
| `ONDO` | Se restaura el estado y el horario |
| `MIGRATUTA` | Se restaura y se guarda con la versión actual |
| `HUTSIK` (primer arranque) | `lehenetsia_piztuta` de la tabla, sin horario, evento `LEHENETSIA` y aviso |
| `ILEGIBLEA` | Igual que `HUTSIK`, más `BILTEGI_ERROREA` |

Es la misma línea para todos los relés: no hay caso especial para el pastor. Después: evento de arranque con su motivo → red → watchdog del bucle a 60 s.

`loop`, **primero lo que no espera a nadie y después la red**, que puede bloquear hasta 15 s de MQTT + 10 s de ntfy:
1. Las órdenes de la cola.
2. Si hay hora, `ordutegia_ebaluatu` por relé y los relés.
3. La red: `sarea_begiztatu` (llena la cola para la vuelta siguiente), `konexioa_eguneratu` (reintentar, reiniciar, apuntar cortes), publicar `egoera` si cambió o pasaron 60 s, y los avisos pendientes (3 intentos, uno por minuto; después se descarta y se dice por el serie).

Avisos al móvil (`ntfy`): cada arranque con su motivo (incluye «ha vuelto la luz»), conexión recuperada tras ≥ 30 min, relé puesto en su estado por defecto y error de memoria; como mucho 20 al día.

### 7 · `docs/logika.mjs`

```
egoeraIrakurri(testua) / erregistroaIrakurri(testua) / erantzunaIrakurri(testua)
    → { ok: true, datuak } | { ok: false, errorea }    JSON roto, campos que faltan o `bertsioa` desconocida.
    ordua_s y ntp_s: número o null (null = el ESP32 no tiene hora / no ha sincronizado); otro tipo → error.
egoeraFreskoa(egoera, atxikia, jasoa_ms, orain_ms) → boolean
    Fresco si ordua_s tiene ≤ 150 s, o si llegó en directo (no retenido) hace ≤ 150 s.
releErakusteko(egoera, freskoa, gailuaKonektatuta, releId) → 'piztuta' | 'itzalita' | 'ezezaguna'
ordutegiaBalidatu({ gaituta, tarteak: [{ piztu: "HH:MM", itzali: "HH:MM" }, …] }, tarteMax)
    → { ok: true } | { ok: false, tartea, eremua, errorea }
    Las mismas reglas que ordutegia_baliozkoa. `tartea` es el índice de la franja mala (o -1 si es la lista).
    tarteMax sale de egoera.tarte_max.
releAgindua(releId, piztu, orain_ms) / ordutegiAgindua(releId, ordutegia, orain_ms)
    → { gaia, edukia, atxikia: false }   (el horario inválido devuelve { ok: false, tartea, eremua, errorea })
zainDaudenakEguneratu(zainak, egoera, orain_ms) → { zainak, baieztatuak, agortuak }   AGINDU_MUGA_MS = 10 000
saioaBalidatu({ erabiltzailea, pasahitza }) → { ok: true } | { ok: false, eremua, errorea }
```

### 8 · `docs/sarea.mjs`

```
konektatu(url, erabiltzailea, pasahitza, { mezua(gaia, testua, atxikia), konexioa(egoera, xehetasuna) }) → bezeroa
    MQTT 5 por WSS, identificador de cliente aleatorio; egoera: 'konektatzen' | 'konektatuta' | 'deskonektatuta' | 'baimenik_ez' | 'errorea'.
argitaratu(bezeroa, { gaia, edukia, atxikia }) → Promise   QoS 1; rechaza con Error('baimenik ez') o Error('konexiorik ez')
deskonektatu(bezeroa) · saioaGorde({ erabiltzailea, pasahitza }) · saioaKargatu() → objeto | null · saioaAhaztu()
```

**Pantallas mínimas** (textos en euskera; el aspecto lo decide `web-premium`): 1) entrar (usuario, contraseña, error junto al campo); 2) panel: conexión de la app, ESP32 en línea o no, hora del ESP32 y si es válida, cuándo sincronizó la hora por última vez (`ntp_s`), una tarjeta por relé (estado confirmado o «desconocido», botón, «esperando confirmación», horario con activar, la lista de franjas con encender y apagar, «+ gehitu tartea» hasta `tarte_max`, quitar franja y guardar; el error, junto a la franja mala) y una por sensor; 3) registro de eventos (con hora, o «hora desconocida: arranque N + X s»); 4) cerrar sesión.

## Cómo se prueba cada módulo

| Módulo | Con qué | Casos, con su resultado esperado |
|---|---|---|
| `logika/ordutegia` | `g++ -std=c++17 -Wall -Wextra -Werror`, en el PC | **Hora:** 1774745999 → 01:59:59 CET; 1774746000 → 03:00:00 CEST; 1792889999 → 02:59:59 CEST; 1792890000 → 02:00:00 CET; 29-02-2028 12:00 UTC → 13:00 local. `lokala_utcra(2026-10-25, 02:30)` → 1792888200 (primera pasada); `lokala_utcra(2026-03-29, 02:30)` → 1774746000 (el salto). **Horario:** 07:00–21:00, ahora 12:00, último cambio ayer 22:00 → PIZTU. Varias franjas: 07:00–09:00 y 18:00–21:30, ahora 12:00, último cambio 08:00 → ITZALI. Medianoche: 22:00–06:00, ahora 02:00, último cambio ayer 21:00 → PIZTU; ahora 07:00 → ITZALI. Manual: orden a las 12:05 → EZER_EZ hasta el siguiente cambio. Corte: apagado 20:50–21:10 → al volver, ITZALI. Marzo: cambio a 02:30 → se aplica a las 03:00 CEST. **Octubre:** cambio a 02:30 → una sola vez, a las 02:30 CEST; orden manual a las 02:40 CET (segunda pasada) → a las 02:50 CET sigue EZER_EZ; reinicio a las 02:45 CET con el cambio ya hecho → EZER_EZ; apagado de 02:20 CEST a 02:40 CET → al volver, el cambio una vez. Bordes: 00:00 y 23:59; 0 franjas → EZER_EZ. **Validación:** 4 franjas sin solaparse → válido; 22:00–06:00 sola → válido; 5 franjas → no válido; 07:00–10:00 con 09:00–12:00 (solapadas) → no; 07:00–12:00 con 12:00–14:00 (se tocan) → no; 22:00–06:00 con 05:00–07:00 → no; dos que cruzan la medianoche → no; encender == apagar → no |
| `logika/mezuak` | g++ en el PC | Normal: `egoera` igual al archivo de `probak/datuak/`; `ordua_s = -1` → `"ordua_s":null`. Orden `1 <ahora>` → ONDO. Horario con 4 franjas (60 bytes) → ONDO; con 0 franjas → ONDO. **Caso peor:** 8 relés × 4 franjas con id, nombre y unidad del largo máximo, y 30 eventos con todos los números al máximo → caben en `MEZU_MAX_BYTE` (la prueba imprime los bytes; medido con Node el 2026-12-17: el registro, 4468 bytes). La tabla real la comprueba `static_assert` al compilar. Bordes: búfer justo, un byte menos → 0; contenido de 64 bytes se lee, de 65 → EDUKI_OKERRA. Error: relé desconocido, `25:00`, `07:00-07:00`, 5 franjas → ORDUTEGI_OKERRA; franja sin guion → EDUKI_OKERRA; hora de hace 121 s → ZAHARREGIA. **NVS:** registro v1 correcto → ONDO; tamaño cortado → ILEGIBLEA; horario guardado con franjas solapadas → ILEGIBLEA; versión 9 → BERTSIO_EZEZAGUNA; cuando exista la v2, un registro v1 de `probak/datuak/` → MIGRATUTA con su estado y sus horarios |
| `logika/zaintza` | g++ en el PC | Corte de 29 s → solo `eten_laburrak`; de 31 s → evento. Reintento a los 60 000 ms, también cuando `millis()` da la vuelta. Wifi sin hora → MQTT no se intenta hasta los 30 000 ms; con hora → en seguida. Reinicio a 30, 60, 120, 240, 240 min. Anillo: 31 eventos → queda el 2.º como más viejo. Aviso 21 del día → rechazado; al día siguiente, aceptado |
| `plaka/*` y `.ino` | `arduino-cli compile --fqbn esp32:esp32:esp32` | Compila sin avisos. Lo demás, en la placa (abajo) |
| `docs/logika.mjs` | `node --test` | Normal: lee el ejemplo de `probak/datuak/`; `ordua_s: null` → válido y «sin hora»; `ordua_s: "x"` → error. Fresco a 150 s, viejo a 151 s. Retenido y viejo → `'ezezaguna'`. Orden confirmada a los 9 s, agotada a los 10 s. Horario: los mismos casos de validación que el firmware (4 válidas, 5.ª rechazada, solapadas, se tocan, 22:00–06:00 válida), más `7:00` y `24:00` → error con su franja y su campo. `ordutegiAgindua` con 4 franjas → el mismo texto que lee `mezuak`. Error: JSON roto, `bertsioa: 2` |
| `docs/sarea.mjs` | En el navegador, con el usuario de familia y `probak/esp32_simulatua.html` (un ESP32 de mentira que publica `egoera` cada 60 s y responde a las órdenes) | Conecta; contraseña mala → `'baimenik_ez'`; dos pestañas con el mismo usuario siguen conectadas las dos; modo avión → `'deskonektatuta'` y vuelve solo |

**En la placa** (lo hace el usuario; P1–P5 **con el energizador desconectado** del relé):
P1 primer arranque con la NVS vacía: el relé del pastor se cierra, el de la luz no, y llegan el evento `LEHENETSIA` y el aviso; después, pulsar EN: ¿hace clic el relé del pastor? (GPIO2, ver «Lo que no se sabe») · P2 hora: el puerto serie imprime la hora local calculada y `ntp_s`; tiene que coincidir con la del móvil · P3 cambiar los dos relés desde la app, desenchufar 10 s → vuelven como estaban · P4 router apagado: el horario se ejecuta; a los 30 min se reinicia y la hora sigue válida · P5 una orden con hora de hace 5 min → rechazada en `erantzuna`. Solo después, y con el estado guardado que se quiera, se conecta el energizador.

## Orden

1. `konfigurazioa.h` y los dos archivos de ejemplo de `probak/datuak/`. Todo depende del contrato.
2. A la vez: `logika/` del firmware y `docs/logika.mjs`. No dependen de nada más.
3. A la vez: `releak`, `biltegia`, `sarea`.
4. `Txabola_03.ino` y compilar.
5. `docs/sarea.mjs` y el ESP32 de mentira. Con esto `web-premium` hace la interfaz sin la placa (puede ir a la vez que 3 y 4).
6. Pruebas P1–P5 en la placa.

## Decisiones, con su porqué

- **Estado seguro al arrancar:** relés apagados antes de leer la NVS; después, «como estaban». Si no hay un valor válido, cada relé toma su estado por defecto de la tabla: es una orden permanente que el usuario deja escrita en `konfigurazioa.h`, no algo que el código decide. Por eso el pastor, por defecto encendido, pasa por «apagado» durante el arranque, menos de un segundo.
- **Efectos del estado por defecto:** borrar toda la flash al grabar (opción «Erase All Flash» del IDE), o volver a un firmware más viejo que no conoce la versión guardada, hace que la placa arranque con el pastor encendido, la luz apagada y **sin horarios**. Subir `RELE_GORDEA_BERTSIOA` no lo provoca: se migra. Hay que ponerlo en el README.
- **Límites:** `RELE_TARTE_MIN_MS` 2000 (un fallo de lógica no puede hacer castañetear el relé); `AGINDU_ZAHARTZE_MAX_S` 120 y órdenes no retenidas (una orden vieja o retenida no se ejecuta al reconectar; el ESP32 conecta con sesión limpia); watchdog 60 s (la espera más larga del bucle es 15 s de MQTT + 10 s de ntfy). Los relés y los horarios van antes que la red en el bucle: una conexión lenta retrasa la red, no un horario.
- **Reinicio a los 30 min sin MQTT, luego 60, 120 y 240 como máximo.** Con mala cobertura, la mayoría de los cortes duran minutos y reiniciar no los arregla; un ESP32 con el wifi o el TLS atascado sí se arregla reiniciando. Reiniciar es barato (estado en NVS, hora conservada) pero puede dar un clic en GPIO2 y llena el registro: por eso el tiempo se dobla si el router lleva horas caído.
- **Hora:** NTP en UTC, y la hora local la calcula `ordutegia` con la regla de la UE, probada en el PC. `egoera` lleva `ntp_s` para no fiarse solo de «la hora es posterior a 2026».
- **Un solo usuario de familia en el broker,** con permisos limitados a `txabola/`. La pega: no se sabe quién hizo cada cambio, y para quitar a alguien hay que cambiar la contraseña en todos los móviles.
- **GitHub Pages comparte el origen:** todas las páginas de la cuenta viven en `https://<usuario>.github.io`, así que cualquier otra página publicada ahí puede leer el `localStorage` de la app (usuario y contraseña). Por eso: o no se publica ninguna otra página en esa cuenta, o la app va en un dominio o subdominio propio.
- **El tema de ntfy es un secreto:** quien lo sepa lee los avisos. Tiene que ser largo y aleatorio (por ejemplo, 24 caracteres), y va en `sekretuak.h`.
- **PubSubClient 2.8** (Nick O'Leary) para MQTT: un solo hilo, se lee en una tarde. Su conexión bloquea hasta 15 s, pero la regla «manda el último cambio» recupera cualquier minuto perdido. Descartado: `esp-mqtt` (viene en el núcleo, pero va en otra tarea y obliga a colas entre tareas).
- **Sin ArduinoJson:** los mensajes son pocos y fijos. Se escriben con `snprintf` comprobando el tamaño y las órdenes son texto que lee `sscanf`, franja a franja. Una dependencia menos, y se prueba con los archivos de ejemplo.
- **App:** MQTT.js 5.x copiado en `docs/vendor/` (sin CDN al ejecutar; anotar la versión exacta en el README). Escribir un cliente MQTT a mano no compensa. La sesión se guarda en `localStorage`: quien tenga el móvil desbloqueado entra; «cerrar sesión» la borra.
- **Avisos que el ESP32 no puede dar:** «el ESP32 lleva 2 h sin conexión» necesitaría un servidor; la app lo muestra con `konektatuta = 0`.
- **Ideas para después, no en este plan:** un reloj DS3231 (unos 3 €) mantendría los horarios tras un corte de luz sin internet; un sensor de tensión de la valla confirmaría que el pastor funciona de verdad (hoy «confirmado» significa «el ESP32 ha puesto el pin»).
- `Txabola_02/RemoteXY_LIB.cpp` tiene la contraseña del wifi escrita en el código: no se copia nada de esa carpeta al repositorio público.

## Lo que no se sabe todavía

- **EMQX** (a confirmar al crear el despliegue, en su consola): dirección, puertos (lo habitual es 8883 para MQTT con TLS y 8084 con ruta `/mqtt` para WSS), certificado raíz para el ESP32, si el plan gratis permite reglas de acceso por usuario y qué hace al denegar una publicación.
- **Relé activo en alto:** deducido de `Txabola_02` (HIGH = encendido). Confirmarlo con el montaje.
- **GPIO2** es pin de arranque y lleva el LED de la placa: si en P1 el relé hace clic, decide el usuario si cambia el cable a otro pin.
- **No comprobado en el núcleo 3.3.12:** que la hora sobrevive a `ESP.restart()` (ESP-IDF lo documenta; si no, se guarda en `RTC_NOINIT_ATTR`), que `digitalWrite` antes de `pinMode` deja el pin en LOW, la API del watchdog del bucle, el aviso de sincronización de SNTP y si el TLS necesita hora válida para aceptar el certificado.
- Versiones exactas en el gestor: `arduino-cli lib search PubSubClient` (se espera 2.8) y la última MQTT.js 5.x.

## Decisiones del usuario (2026-12-17)

1. **Primer arranque o NVS ilegible:** el pastor arranca encendido y la luz apagada, con aviso al móvil y en la app. Es un valor por relé (`lehenetsia_piztuta`) en la tabla de `konfigurazioa.h`.
2. **«Manda el último cambio»:** aprobado; un cambio que pasó durante un corte se aplica al volver.
3. **Horarios:** hasta 4 franjas por relé, que no se solapen ni se toquen; una puede cruzar la medianoche. La app las muestra y edita desde el principio.
4. **Usuarios:** uno de familia con permiso «mandar», más el del ESP32.
5. **Avisos:** arranques con su motivo, conexión recuperada tras ≥ 30 min, estado por defecto y error de memoria; como mucho 20 al día.
6. **Repositorio:** uno solo, público, con la app en `docs/` y los secretos en `src/sekretuak.h`, fuera de git.
7. **App:** textos en euskera; estilo «Caserío editorial» (lo aplica `web-premium`).
8. **Revisión de Codex aplicada:** búfer MQTT medido, versiones de la NVS con migración, horarios comparados en UTC, relés antes que la red en el bucle y aviso del origen compartido de GitHub Pages.
