// eguzkia.h — eguzkiaren irteera- eta sarrera-orduak (NOAA algoritmoa).
// C++ hutsa: Arduino.h gabe, ordenagailuan probatzen da (probak/eguzkia_proba.cpp).
#pragma once

#include <stdint.h>

struct Kokapena {
    double lat;   // graduak, iparraldea positiboa
    double lon;   // graduak, ekialdea positiboa (mendebaldea negatiboa: Bilbo ≈ -2.9)
};

struct EguzkiOrduak {
    int64_t irteera_s;   // UTC segundotan (ordu-zonarik gabe)
    int64_t sarrera_s;   // UTC segundotan
    bool baliozkoa;      // false: eguzkia ez da ateratzen edo ez da sartzen egun horretan (poloetan)
};

// Data = egun LOKALAREN data (CET/CEST). Itzultzen du egun horretako irteera eta sarrera.
// NOAA «General Solar Position Calculations» orriko ekuazioak, zenitea 90,833°.
// Muga: data lokala eta UTC data bera direla suposatzen du (Euskal Herrian beti: irteera 04-08 UTC, sarrera 15-20 UTC).
EguzkiOrduak eguzkia_kalkulatu(int32_t urtea, int32_t hila_1_12, int32_t eguna_1_31, const Kokapena& k);
