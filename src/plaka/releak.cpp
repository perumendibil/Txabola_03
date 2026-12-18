// releak.cpp — ikus releak.h.
#include "releak.h"

#include "driver/gpio.h"

#include "../konfigurazioa.h"

// «Itzalita» maila: errele aktiboa goian bada LOW, bestela HIGH (ikus RELE_AKTIBOA_GOIAN).
constexpr uint8_t MAILA_PIZTUTA = RELE_AKTIBOA_GOIAN ? HIGH : LOW;
constexpr uint8_t MAILA_ITZALITA = RELE_AKTIBOA_GOIAN ? LOW : HIGH;

static bool piztuta[RELE_KOPURUA];
static uint32_t azken_aldaketa_ms[RELE_KOPURUA];
// Abiarazi ondoren lehen aldaketa ez da blokeatzen: setup()-ek egoera berrezartzen du hasieratu eta berehala.
static bool aldatua_jada[RELE_KOPURUA];

void releak_hasieratu() {
    for (uint8_t i = 0; i < RELE_KOPURUA; i++) {
        uint8_t pina = RELEAK[i].pina;
        // Nukleoko esp32-hal-gpio.c (3.3.12): __digitalWrite (172. lerroa) ez du ezer egiten pinMode-k pina
        // GPIO gisa erregistratu ez badu (peripheral manager, «IO %u is not set as GPIO»). Beraz, hasierako maila
        // ESP-IDF-ren gpio_set_level-ekin jartzen da lehenengo: irteera-erregistroa idazten du moduari begiratu gabe.
        // __pinMode (109-170) gpio_config deitzen du; honek irteera-erregistroa ukitzen ez duela uste dugu
        // (ESP-IDF-ren iturririk ez dago instalatuta: EGIAZTATU GABE, P1 proban plakan begiratzen da).
        // Azkenean digitalWrite berriz, bermatzeko (orain pina GPIO gisa erregistratuta dago).
        gpio_set_level(static_cast<gpio_num_t>(pina), MAILA_ITZALITA);
        pinMode(pina, OUTPUT);
        digitalWrite(pina, MAILA_ITZALITA);
        piztuta[i] = false;
        azken_aldaketa_ms[i] = 0;
        aldatua_jada[i] = false;
    }
}

bool rele_ezarri(uint8_t indizea, bool piztu, uint32_t orain_ms) {
    if (indizea >= RELE_KOPURUA) {
        Serial.printf("[releak] %u errelea ez da existitzen (RELE_KOPURUA = %u); konfigurazioa.h begiratu.\n",
                      indizea, RELE_KOPURUA);
        return false;
    }
    if (piztu == piztuta[indizea]) { return true; }
    // Kenketa zeinurik gabe: millis() buelta ematean ere balio du.
    if (aldatua_jada[indizea] && (orain_ms - azken_aldaketa_ms[indizea]) < RELE_TARTE_MIN_MS) {
        Serial.printf("[releak] %s errelea ez da aldatu: azken aldaketatik %u ms baino ez dira (gutxienez %u ms). "
                      "Aginduak sarregi badatoz, begiratu nork bidaltzen dituen.\n",
                      RELEAK[indizea].id, static_cast<unsigned>(orain_ms - azken_aldaketa_ms[indizea]),
                      static_cast<unsigned>(RELE_TARTE_MIN_MS));
        return false;
    }
    digitalWrite(RELEAK[indizea].pina, piztu ? MAILA_PIZTUTA : MAILA_ITZALITA);
    piztuta[indizea] = piztu;
    azken_aldaketa_ms[indizea] = orain_ms;
    aldatua_jada[indizea] = true;
    return true;
}

bool rele_piztuta(uint8_t indizea) {
    return indizea < RELE_KOPURUA && piztuta[indizea];
}
