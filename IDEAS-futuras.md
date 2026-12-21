# Ideas futuras · Txabola_03

**Última actualización:** 2026-12-22. Sale de la lluvia de ideas del 2026-12-20 y 21 con Claude Code y de las pruebas de JARVIS en el iPhone.

**Estado:** nada de esto está comprado ni montado. Los precios son aproximados y, si no se dice otra cosa, **sin comprobar**.

## Orden propuesto

1. **Reloj DS3231 y lluvia.** Casi todo es código.
2. **Gallinero:** reed, medir las pilas y la fuente.
3. **Puerta de las ovejas.** Es el más grande y lleva mecánica.
4. **Botones de la entrada.**

El wifi va aparte: antes de comprar nada hay que recoger pruebas (sección 8).

---

## 1. Lluvia: apagar el pastor cuando llueve (Open-Meteo, 0 €)

**Decisión del usuario:** usar la web del tiempo en vez de un sensor.

**Propuesta pendiente de que el usuario la confirme:**
1. Cada 15 min, el ESP32 pregunta a Open-Meteo (gratis y sin clave) si llueve.
2. Si llueve, apaga el pastor y llega un aviso al móvil.
3. Tras 1 h sin llover, vuelve a lo que diga el horario y avisa.
4. Si alguien lo enciende a mano mientras llueve, se queda encendido: manda el último cambio, como ahora.
5. Sin internet, no toca nada.
6. En la app, un interruptor para activar o desactivar la regla.

**Riesgo:** si se equivoca, las ovejas se quedan sin valla. Open-Meteo da la lluvia de la zona, no la del tejado, y sin wifi no sabe si llueve.

**Alternativas descartadas por ahora:**

| Opción | Precio | Pega |
|---|---|---|
| Placa YL-83 / FC-37 | 1,7–4 € | Se corroe a la intemperie y salta con el rocío |
| Sensor de riego (Rain Bird RSD-BEx, Hunter Mini-Clik) | 33–43 € | Caro, pero aguanta años fuera y no salta con cuatro gotas |

## 2. Reloj DS3231 (~2–3 €)

- **Para qué:** mantiene la hora, y con ella los horarios, tras un corte de luz sin internet. En la cuadra pasa.
- **Cómo se conecta:** 2 pines (I²C).
- **Trampa conocida:** el módulo barato (ZS-042) intenta cargar la pila. Con una CR2032 normal hay que quitarle una resistencia, 2 minutos con el soldador ([explicación](https://www.onetransistor.eu/2019/07/zs042-ds3231-battery-charging-circuit.html)).
- **Ya apuntado** como idea en `PLAN.md` y `PLAN-fase2.md`.

## 3. Puerta del gallinero

**Situación:** es una puerta genérica con temporizador y 3 pilas AA (4,5 V), que sube y baja con un cordel. El problema es que las pilas se acaban sin avisar.

**Sensor y avisos:**
- **Reed (~2 €)** arriba en el marco, lejos del barro: un aviso si de noche sigue abierta. Funciona a 1–2 cm, sin alimentación. Se prefiere a un láser, que lo cortan las telarañas, y a un fin de carrera, que hay que ajustar al milímetro.
- **Medir las pilas desde el ESP32** con 2 resistencias, para el aviso de «pilas bajas» días antes.
- **Opcional:** que un relé libre «pulse» su botón manual, para abrirla desde la app. Hay que soldar 2 cables dentro de la caja.

**Alimentación. Dos caminos:**

A) **Fuente de red con pilas de respaldo** (propuesta del 2026-12-20, 3–5 € y una tarde):
- unos 4,7 V de red, con las 3 AA detrás por un OR de diodos (Schottky o diodo ideal);
- con red, las pilas no trabajan; si se va la luz, toman el relevo y la puerta no pierde la hora;
- el ESP32 mide si hay red y cuánto tienen las pilas, y avisa de «va con pilas» y de «pilas bajas»;
- si se compra la fuente de 12 V de la puerta de las ovejas, un reductor saca de ella los 4,7 V: una sola fuente para todo;
- **sin comprobar:** si la puerta aguanta 4,7 V fijos. Tres pilas nuevas dan unos 4,8 V, así que debería, pero hay que medirlo.

B) **Pilas recargables cargadas desde la fuente de 5 V** (pregunta del usuario del 2026-12-21):

```
5 V → Schottky 1N5819 → 12 Ω 0,5 W → (+) de 3×NiMH ‖ puerta
```

- **Nunca** conectar las pilas directamente a 5 V.
- Carga lenta continua: ~37 mA con las pilas llenas y ~115 mA vacías.
- **Pilas del usuario:** Energizer NH15 de 2450 mAh y Varta Recharge Accu Value de 2100 mAh (etiqueta: carga de 16 h a 210 mA). Mezclar 2 Energizer y 1 Varta vale para este uso si antes se prueban.
- **Antes de montarlo:**
  - que las tres pilas estén igualadas;
  - que la puerta funcione con la tensión de las NiMH (3×1,2 V = 3,6 V nominales, frente a 4,5 V de las alcalinas);
  - medir la fuente: si da más de 5,2 V, poner 15 Ω.
- **Sin comprobar:** con qué tensión deja de funcionar la puerta, y la carga de NiMH por debajo de 0 °C (la hoja de datos admite 0–50 °C).

**Descartado:** el adaptador de «pilas falsas». Las pilas aguantan un corte de luz y el adaptador no.

## 4. Puerta de las ovejas (1×1 m, abre ~120°)

**Objetivo:** poder abrirla sin pasar junto al carnero, que está bravo. El horario es un extra.

**Opción elegida: C, ~35 € más la fuente.**
- Un actuador lineal de 12 V que **solo abre**, tirando de una cuerda.
- Para cerrar, afloja y la cierra el cierrapuertas de ahora, suavemente. Así no hay riesgo de aplastar un cordero con los ~100 kg del actuador.
- Va donde está ahora el pistón del cierrapuertas.
- Usa 2 de los relés libres para invertir el giro.

**Estimación sin comprobar:**
- Un actuador de 300 mm, como los de las puertas batientes, abre unos 90–110°. Llegar a 120° con montaje directo es justo, pero 100° basta para que pasen.
- **Antes del pedido:** 3 medidas con el metro para el montaje del actuador.

**Descartadas, porque solo cierran:**
- A: actuador de cierre centralizado de coche (~12 €);
- B: electroimán de puerta cortafuegos (~25–30 € y una fuente de 24 V), que además cierra la puerta si se va la luz.

## 5. Botones físicos en la entrada (~2 € cada uno)

Una caja con 2 botones luminosos:
- **«Atea»:** abre o cierra la puerta de las ovejas. Luz encendida = puerta abierta.
- **«Pastorea 30 min»:** apaga el pastor 30 min y vuelve a encenderse solo, con el temporizador que ya existe. Luz encendida = pastor encendido. Sirve para entrar al prado sin sacar el móvil.

## 6. Otras ideas de la lista inicial (sin decidir)

| Idea | Para qué | Coste |
|---|---|---|
| Medidor de tensión de la valla | Avisar si el pastor está «piztuta» pero la valla no da corriente (hierba, cable roto). Hoy «piztuta» solo significa que el ESP32 ha cerrado el relé | ~5 € |
| Luz con sensor de movimiento en la entrada | Se enciende al entrar de noche y avisa si hay movimiento a deshoras | ~2 € |
| Sonda de temperatura DS18B20 | Aviso de helada en el bebedero | ~2 € |
| Cámara (ESP32-CAM) | **No compensa:** de noche ve mucho peor que la cámara de caza | ~10 € |

## 7. Segundo ESP32

- **Uso propuesto:** placa de pruebas en casa y repuesto, no en la cuadra. Dos placas son dos sitios donde fallar.
- **La flash no es el límite.** Con el esquema de particiones «Minimal SPIFFS (1.9MB APP with OTA)», el firmware pasa del 83 % al 56 %.
  - El estado y los horarios están en el mismo sitio de la flash en los dos esquemas; está comprobado en los `.csv` del núcleo 3.3.12.
  - Probarlo antes en la segunda placa.
  - Grabar con «Erase All Flash» **desactivado**.
- **Puente de comunicación (ESP-NOW):** solo si el wifi sigue fallando y las pruebas lo justifican (sección 8).

## 8. Wifi de la cuadra (sigue fallando)

**Hechos:**
- La casa está a unos 7 m. A esa distancia el alcance casi seguro no es la causa: sin paredes llegarían unos −35 dBm (cálculo, no medida).
- La app marcó **−85/−86 dBm** el 2026-12-21, que es mala señal.
- El registro tenía 5 cortes de wifi y 5 del servidor (14:55–17:41), reinicios por «volvió la corriente» (14:22 y 15:32) y uno por «mucho tiempo sin conexión» (16:47).

**Sospechosos, sin comprobar:**
1. El repetidor o el PLC de la ventana y su enlace con el router.
2. Obstáculos o la posición de la caja.
3. El ahorro de energía del wifi del ESP32 (`WIFI_PS_MIN_MODEM`, que viene por defecto en el núcleo; el firmware no lo cambia). Probar a desactivarlo.
4. Interferencias del energizador.

**Pendiente del usuario:**
- ¿Qué hay en la ventana: el PLC TL-WPA4220 o un repetidor wifi?
- ¿Fallaba ya antes de conectar el energizador, el 2026-12-19?

**La toma de tierra del PLC no importa:** el TL-WPA4220 (AV600) manda la señal entre fase y neutro. Sí importan:
- no enchufarlo en una regleta;
- el ruido de la red, incluido el del energizador;
- que los dos PLC estén en la misma fase o en el mismo cuadro.

**Mejora pequeña en la app:** el firmware guarda el código del motivo de cada corte (`xehetasuna`), pero la app solo dice «Wifia eten da». Enseñarlo ayudaría a encontrar la causa.

**Si hace falta hardware**, de más a menos recomendable:

| Opción | Coste | Notas |
|---|---|---|
| Antena externa en la esquina del tejado | 20–35 € | Placa DevKitC con WROOM-32U o 32UE (conector U.FL), cable lo más corto posible y antena de exterior asomando 1–1,5 m por encima del tejado. Mismo firmware. No soldar un coaxial a la placa actual |
| Antena direccional en casa (TP-Link CPE210, 9 dBi) | ~37 € | Hay que llevarle cable de red |
| Puente ESP-NOW con la 2.ª placa | 0 € | Mucho código. Misma radio de 2,4 GHz: no salva obstáculos |
| Puente LoRa a 868 MHz | 15–40 € | Pasa mejor los obstáculos, pero solo puede emitir el 1 % del tiempo (límite legal): el estado de 3 KB cada minuto no cabe |

## 9. JARVIS (asistente IA de la app): pendiente y mejoras

**Pendiente de probar:**
- **El Pastorea con JARVIS, con alguien delante de la valla.**
- Qué hace el ESP32 si recibe un horario nuevo cuando ya está fuera de franja. Probarlo antes con la luz.

**Mejoras posibles:**
- **Más memoria de eventos.** El ESP32 solo guarda 30 (`ERREGISTRO_LUZERA`); un día con muchos cortes no deja ver la noche anterior. Ampliarlo es un cambio en el firmware y hay que mirar el espacio en NVS.
- **Si Flash-Lite se queda corto**, pasar solo el chat a Claude:
  - Haiku 5.5: ~0,001 USD por pregunta; Sonnet 5.5: ~0,016 USD. Son precios de la tabla del 2026-11-03, sin comprobar.
  - Hace falta una cuenta de API de Anthropic con saldo y una clave con límite de gasto. El plan Pro no incluye API.
  - El resumen de la tarjeta seguiría con Gemini gratis.
- **Si lo usa también la familia:** según los términos de Gemini, una app para otras personas del Espacio Económico Europeo debe usar el nivel de pago, unos 0,2 céntimos por pregunta. Es mi lectura, sin comprobar.

**Cosas que conviene saber:**
- **Voz:** en la app instalada en el iPhone, iOS exige tener Siri activado. Si no, da «aborted».
- **Euskera escrito por Claude, que el usuario tiene que revisar:**
  - los textos de reglas de `docs/laburpena.mjs`;
  - «IAk datuak asmatu ditu»;
  - «Erregistroaren hasierak ez du ordurik.».

## Lista de la compra (borrador, sin pedir)

- Reloj DS3231 (~2–3 €).
- Reed para el gallinero (~2 €) y 2 resistencias para medir las pilas.
- Para las recargables (camino B): Schottky 1N5819 y resistencia de 12 Ω 0,5 W (y otra de 15 Ω por si la fuente da más de 5,2 V).
- Actuador lineal de 12 V de ~300 mm, cuando estén las 3 medidas (~35 €).
- Fuente de 12 V y un reductor a ~4,7 V para el gallinero (camino A).
- 2 botones luminosos y una caja estanca.
- **Wifi:** nada hasta tener las pruebas de la sección 8.
