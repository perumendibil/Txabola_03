// ordutegia.h — ordu lokala (Europa erdialdekoa, uda/negu ordua) eta erreleen ordutegiak.
// C++ hutsa: Arduino.h gabe, ordenagailuan probatzen da (probak/ordutegia_proba.cpp).
// Instanteak UTC segundotan doaz (int64_t); ordu lokala ordutegiekin konparatzeko bakarrik kalkulatzen da.
#pragma once

#include <stdint.h>

#include "eguzkia.h"

// Gordetako azken aldaketa ezezaguna denean (ordurik gabe egin zen): edozein ordutegi-aldaketa berriagoa da.
constexpr int64_t ALDAKETA_EZEZAGUNA = INT64_MIN;
constexpr uint8_t ORDUTEGI_TARTE_MAX = 4;

// Asteko egunak 7 bitetan: 0. bita = astelehena ... 6. bita = igandea. 0x7F = egun guztiak.
constexpr uint8_t EGUN_GUZTIAK = 0x7F;

struct Tartea {
    uint16_t piztu_min;    // egun lokaleko minutua, 0..1439
    uint16_t itzali_min;   // piztu_min baino txikiagoa bada, tarteak gauerdia zeharkatzen du (22:00-06:00)
    // Tarteak PIZTEKO egunak (gauerdia zeharkatzen badu, itzaltzea hurrengo egunean gertatzen da).
    // Balio lehenetsiarekin Tartea{420, 540} egun guztietarako da, fase 1ean bezala.
    uint8_t egunak = EGUN_GUZTIAK;
};

// FRANJAK: tarteak. ARGIA: oilategiko argia, [sarrera - argi_orduak_min, irteera] leihoa (eguzkia.h); tarterik ez.
enum class OrdutegiMota : uint8_t { FRANJAK, ARGIA };

struct Ordutegia {
    bool gaituta;
    uint8_t kopurua;       // 0..ORDUTEGI_TARTE_MAX
    Tartea tarteak[ORDUTEGI_TARTE_MAX];
    OrdutegiMota mota = OrdutegiMota::FRANJAK;
    uint16_t argi_orduak_min = 0;   // ARGIA moduan bakarrik: 60..1200 (argi-orduak minututan)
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

// Asteko eguna data lokal batetik: 0 = astelehena ... 6 = igandea.
uint8_t asteko_eguna(int32_t urtea, int32_t hila_1_12, int32_t eguna_1_31);

// ARGIA moduan: argi_orduak_min 60..1200 eta kopurua == 0, besterik ez.
// FRANJAK moduan false: kopurua > 4, minutuak >= 1440, tarte batean piztu == itzali, egunak == 0 (edo 7 bit baino gehiago),
// edo bi tarte gainjartzen edo ukitzen dira. Konparazioa astean egiten da (10 080 minutuko zirkulua):
// igandeko 22:00-06:00 tarteak astelehenaren 05:00-07:00 tartearekin talka egiten du.
bool ordutegia_baliozkoa(const Ordutegia& o);

// «Azken aldaketak agintzen du»: azken 8 data lokaletako (gaur eta 7 atzera) aldaketa guztietatik orain_s baino lehenagoko berriena hartzen du;
// azken_aldaketa_s baino berriagoa bada, haren ekintza itzultzen du. Bestela, EZER_EZ.
// FRANJAK: tarte batek bere egunetan bakarrik aldatzen du; k ez da erabiltzen.
// ARGIA: data bakoitzean, irteeran ITZALI beti (leihorik ez badago ere: eskuzko «piztu» bat ez da egun osoan geratzen), eta
//   PIZTU max(00:00 lokala, sarrera - argi_orduak_min)-n, irteera baino lehenago bada. eguzkia baliogabea → data horrek ez du aldaketarik.
// Desgaituta, FRANJAK 0 tartekin edo orain_s < 0 (ordurik ez) → EZER_EZ. UTC-n konparatzen da, ordu lokala atzera egiten baitu urrian.
Ekintza ordutegia_ebaluatu(const Ordutegia& o, int64_t orain_s, int64_t azken_aldaketa_s, const Kokapena& k);

// Gaurko (orain_s-ren data lokala) leihoak minutu lokaletan, ordutegia marrazteko. FRANJAK: gaur hasten diren tarteak (gauerdia
// zeharkatzen badute ere, bere horretan) eta atzo hasi eta gauerdia zeharkatzen dutenen buztana {0, itzali}. ARGIA: goizeko leihoa, badago.
// Itzultzen du idatzitako kopurua (<= max). Ordurik gabe (orain_s < 0) edo desgaituta → 0.
// Egunekin, tarte bakoitzak bi leiho eman ditzake gaur (atzoko buztana eta gaurko hasiera): GAUR_LEIHO_MAX = 2 × tarteak.
constexpr uint8_t GAUR_LEIHO_MAX = 2 * ORDUTEGI_TARTE_MAX;
uint8_t gaurko_leihoak(const Ordutegia& o, int64_t orain_s, const Kokapena& k, Tartea* irteera, uint8_t max);
