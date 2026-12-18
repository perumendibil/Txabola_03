// ordutegia.h — ordu lokala (Europa erdialdekoa, uda/negu ordua) eta erreleen ordutegiak.
// C++ hutsa: Arduino.h gabe, ordenagailuan probatzen da (probak/ordutegia_proba.cpp).
// Instanteak UTC segundotan doaz (int64_t); ordu lokala ordutegiekin konparatzeko bakarrik kalkulatzen da.
#pragma once

#include <stdint.h>

// Gordetako azken aldaketa ezezaguna denean (ordurik gabe egin zen): edozein ordutegi-aldaketa berriagoa da.
constexpr int64_t ALDAKETA_EZEZAGUNA = INT64_MIN;
constexpr uint8_t ORDUTEGI_TARTE_MAX = 4;

struct Tartea {
    uint16_t piztu_min;    // egun lokaleko minutua, 0..1439
    uint16_t itzali_min;   // piztu_min baino txikiagoa bada, tarteak gauerdia zeharkatzen du (22:00-06:00)
};

struct Ordutegia {
    bool gaituta;
    uint8_t kopurua;       // 0..ORDUTEGI_TARTE_MAX
    Tartea tarteak[ORDUTEGI_TARTE_MAX];
};

enum class Ekintza { EZER_EZ, PIZTU, ITZALI };

struct OrduLokala {
    int32_t urtea, hila_1_12, eguna_1_31, ordua, minutua, segundoa;
    bool udakoa;           // true = CEST (UTC+2), false = CET (UTC+1)
};

// EBren araua: CEST martxoko azken igandeko 01:00 UTC-tik urriko azken igandeko 01:00 UTC-ra arte.
// UE-k ordu-aldaketa kentzen badu, hau da aldatu behar den funtzio bakarra.
bool udako_ordua_da(int64_t utc_s);

OrduLokala utc_lokalera(int64_t utc_s);

// Ordu lokala → UTC. Urriko ordu errepikatua (02:00-03:00) → LEHEN pasaldiaren instantea (CEST).
// Martxoko zuloa (02:00-03:00 ez da existitzen) → saltoaren instantea (01:00 UTC = 03:00 CEST).
int64_t lokala_utcra(int32_t urtea, int32_t hila_1_12, int32_t eguna_1_31, uint16_t min_egunean);

// false: kopurua > 4, minutuak >= 1440, tarte batean piztu == itzali, edo bi tarte gainjartzen edo ukitzen dira.
bool ordutegia_baliozkoa(const Ordutegia& o);

// «Azken aldaketak agintzen du»: gaurko eta atzoko aldaketa guztietatik orain_s baino lehenagoko berriena hartzen du;
// azken_aldaketa_s baino berriagoa bada, haren ekintza itzultzen du. Bestela, EZER_EZ.
// Desgaituta, 0 tarte edo orain_s < 0 (ordurik ez) → EZER_EZ. UTC-n konparatzen da, ordu lokala atzera egiten baitu urrian.
Ekintza ordutegia_ebaluatu(const Ordutegia& o, int64_t orain_s, int64_t azken_aldaketa_s);
