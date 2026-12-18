// ordutegia.cpp — ikus ordutegia.h. Eguneko kalkuluak Howard Hinnantek argitaratutako algoritmoekin
// (days_from_civil / civil_from_days): datak egun-zenbaki bihurtzen dituzte, taularik eta libururik gabe.
#include "ordutegia.h"

namespace {

constexpr int64_t EGUNEKO_S = 86400;
constexpr int64_t CET_DESPLAZAMENDUA_S = 3600;
constexpr int64_t CEST_DESPLAZAMENDUA_S = 7200;
constexpr int64_t ORDU_ALDAKETA_UTC_S = 3600;     // EBren araua: aldaketa 01:00 UTC-tan
constexpr int32_t MARTXOA = 3;
constexpr int32_t URRIA = 10;
constexpr int64_t EPOCH_OSTEGUNA = 4;             // 1970-01-01 osteguna zen; igandea = 0
constexpr uint16_t MINUTU_EGUNEKO = 1440;

// C++-ren «/» zerora biribiltzen du; egun negatiboetarako beherantz behar da.
int64_t zatiketa_beherantz(int64_t a, int64_t b) {
    int64_t z = a / b;
    if ((a % b != 0) && ((a < 0) != (b < 0))) { z--; }
    return z;
}

int64_t egunak_dataren(int32_t urtea, int32_t hila, int32_t eguna) {
    int64_t y = urtea;
    if (hila <= 2) { y -= 1; }
    int64_t era = (y >= 0 ? y : y - 399) / 400;
    int64_t yoe = y - era * 400;
    int64_t doy = (153 * (hila > 2 ? hila - 3 : hila + 9) + 2) / 5 + eguna - 1;
    int64_t doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    return era * 146097 + doe - 719468;
}

struct Data { int32_t urtea, hila, eguna; };

Data data_egunetik(int64_t egunak) {
    int64_t z = egunak + 719468;
    int64_t era = (z >= 0 ? z : z - 146096) / 146097;
    int64_t doe = z - era * 146097;
    int64_t yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    int64_t doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    int64_t mp = (5 * doy + 2) / 153;
    int64_t eguna = doy - (153 * mp + 2) / 5 + 1;
    int64_t hila = mp < 10 ? mp + 3 : mp - 9;
    int64_t urtea = yoe + era * 400 + (hila <= 2 ? 1 : 0);
    return Data{static_cast<int32_t>(urtea), static_cast<int32_t>(hila), static_cast<int32_t>(eguna)};
}

// Hilabeteko azken igandearen aldaketa-instantea (01:00 UTC). Martxoak eta urriak 31 egun dituzte.
int64_t azken_igandeko_aldaketa_s(int32_t urtea, int32_t hila) {
    int64_t azken_eguna = egunak_dataren(urtea, hila, 31);
    int64_t asteko_eguna = ((azken_eguna + EPOCH_OSTEGUNA) % 7 + 7) % 7;   // 0 = igandea
    return (azken_eguna - asteko_eguna) * EGUNEKO_S + ORDU_ALDAKETA_UTC_S;
}

// Tarte bat, 0..1440 lerro zuzenean. Gauerdia zeharkatzen duena bitan banatzen da.
// Muga biak barne hartzen dira: bi tarteren ertzak ukitzen badira, gainjarri bezala kontatzen da.
struct Zatia { uint16_t hasiera, amaiera; };

uint8_t zatiak_atera(const Tartea& t, Zatia irteera[2]) {
    if (t.piztu_min < t.itzali_min) {
        irteera[0] = Zatia{t.piztu_min, t.itzali_min};
        return 1;
    }
    irteera[0] = Zatia{t.piztu_min, MINUTU_EGUNEKO};
    irteera[1] = Zatia{0, t.itzali_min};
    return 2;
}

bool gainjarten_dira(const Tartea& a, const Tartea& b) {
    Zatia za[2];
    Zatia zb[2];
    uint8_t na = zatiak_atera(a, za);
    uint8_t nb = zatiak_atera(b, zb);
    for (uint8_t i = 0; i < na; i++) {
        for (uint8_t j = 0; j < nb; j++) {
            if (za[i].hasiera <= zb[j].amaiera && zb[j].hasiera <= za[i].amaiera) { return true; }
        }
    }
    return false;
}

}  // namespace

bool udako_ordua_da(int64_t utc_s) {
    int32_t urtea = data_egunetik(zatiketa_beherantz(utc_s, EGUNEKO_S)).urtea;
    return utc_s >= azken_igandeko_aldaketa_s(urtea, MARTXOA) && utc_s < azken_igandeko_aldaketa_s(urtea, URRIA);
}

OrduLokala utc_lokalera(int64_t utc_s) {
    bool udakoa = udako_ordua_da(utc_s);
    int64_t lokala_s = utc_s + (udakoa ? CEST_DESPLAZAMENDUA_S : CET_DESPLAZAMENDUA_S);
    int64_t egunak = zatiketa_beherantz(lokala_s, EGUNEKO_S);
    int64_t segundoak_egunean = lokala_s - egunak * EGUNEKO_S;
    Data d = data_egunetik(egunak);
    OrduLokala o;
    o.urtea = d.urtea;
    o.hila_1_12 = d.hila;
    o.eguna_1_31 = d.eguna;
    o.ordua = static_cast<int32_t>(segundoak_egunean / 3600);
    o.minutua = static_cast<int32_t>((segundoak_egunean % 3600) / 60);
    o.segundoa = static_cast<int32_t>(segundoak_egunean % 60);
    o.udakoa = udakoa;
    return o;
}

int64_t lokala_utcra(int32_t urtea, int32_t hila_1_12, int32_t eguna_1_31, uint16_t min_egunean) {
    int64_t lokala_s = egunak_dataren(urtea, hila_1_12, eguna_1_31) * EGUNEKO_S + static_cast<int64_t>(min_egunean) * 60;
    int64_t udakoa_utc = lokala_s - CEST_DESPLAZAMENDUA_S;
    int64_t negukoa_utc = lokala_s - CET_DESPLAZAMENDUA_S;
    // Lehenengo CEST: urrian hau ordu errepikatuaren lehen pasaldia da.
    if (udako_ordua_da(udakoa_utc)) { return udakoa_utc; }
    if (!udako_ordua_da(negukoa_utc)) { return negukoa_utc; }
    // Bietan ez da zuzena: martxoko zuloa. Saltoaren instantea.
    return azken_igandeko_aldaketa_s(urtea, MARTXOA);
}

bool ordutegia_baliozkoa(const Ordutegia& o) {
    if (o.kopurua > ORDUTEGI_TARTE_MAX) { return false; }
    for (uint8_t i = 0; i < o.kopurua; i++) {
        const Tartea& t = o.tarteak[i];
        if (t.piztu_min >= MINUTU_EGUNEKO || t.itzali_min >= MINUTU_EGUNEKO || t.piztu_min == t.itzali_min) { return false; }
        for (uint8_t j = 0; j < i; j++) {
            if (gainjarten_dira(o.tarteak[j], t)) { return false; }
        }
    }
    return true;
}

Ekintza ordutegia_ebaluatu(const Ordutegia& o, int64_t orain_s, int64_t azken_aldaketa_s) {
    if (!o.gaituta || o.kopurua == 0 || o.kopurua > ORDUTEGI_TARTE_MAX || orain_s < 0) { return Ekintza::EZER_EZ; }

    OrduLokala gaur = utc_lokalera(orain_s);
    int64_t gaurko_egunak = egunak_dataren(gaur.urtea, gaur.hila_1_12, gaur.eguna_1_31);

    bool aurkitua = false;
    int64_t berriena_s = 0;
    Ekintza berriena = Ekintza::EZER_EZ;
    // Atzoko eta gaurko aldaketak: tarte bakoitzak egunean behin pizten eta behin itzaltzen du,
    // beraz azken aldaketa beti bi egun horietan dago (baita gauerdia zeharkatzen duten tarteena ere).
    for (int64_t egunak = gaurko_egunak - 1; egunak <= gaurko_egunak; egunak++) {
        Data d = data_egunetik(egunak);
        for (uint8_t i = 0; i < o.kopurua; i++) {
            const uint16_t minutuak[2] = {o.tarteak[i].piztu_min, o.tarteak[i].itzali_min};
            const Ekintza ekintzak[2] = {Ekintza::PIZTU, Ekintza::ITZALI};
            for (uint8_t k = 0; k < 2; k++) {
                int64_t t = lokala_utcra(d.urtea, d.hila, d.eguna, minutuak[k]);
                // >= : martxoko zuloan piztu eta itzali instante berean geratzen badira, itzalia gailentzen da.
                if (t <= orain_s && (!aurkitua || t >= berriena_s)) {
                    berriena_s = t;
                    berriena = ekintzak[k];
                    aurkitua = true;
                }
            }
        }
    }
    if (aurkitua && berriena_s > azken_aldaketa_s) { return berriena; }
    return Ekintza::EZER_EZ;
}
