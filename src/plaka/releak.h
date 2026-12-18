// releak.h — erreleen pinetarako atari bakarra. Beste inork ez du errele-pinik ukitzen.
#pragma once

#include <Arduino.h>

// setup()-en lehenengo gauza. Pin guztiak APAGATUTA utzi eta gero irteera bihurtzen ditu;
// pinak ez du inoiz «piztuta» mailarik ematen, ez une batez ere.
void releak_hasieratu();

// Errelea pizten/itzaltzen du. false (eta mezua serietik) indizea ez badago edo
// errele horrek RELE_TARTE_MIN_MS baino gutxiago daramanean azken aldaketatik.
// Egoera bera eskatzen bada: true, pina ukitu gabe. Abiarazi ondoren lehen aldaketa ez da blokeatzen.
bool rele_ezarri(uint8_t indizea, bool piztu, uint32_t orain_ms);

// Modulu honek jarri duen egoera (ez digitalRead). false indizea ez badago.
bool rele_piztuta(uint8_t indizea);
