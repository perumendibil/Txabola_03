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

// 0 = astelehena ... 6 = igandea. 1970-01-01 osteguna zen (3).
uint8_t asteko_eguna_egunetik(int64_t egunak) {
    return static_cast<uint8_t>(((egunak + 3) % 7 + 7) % 7);
}

// Hilabeteko azken igandearen aldaketa-instantea (01:00 UTC). Martxoak eta urriak 31 egun dituzte.
int64_t azken_igandeko_aldaketa_s(int32_t urtea, int32_t hila) {
    int64_t azken_eguna = egunak_dataren(urtea, hila, 31);
    int64_t asteko_eguna = ((azken_eguna + EPOCH_OSTEGUNA) % 7 + 7) % 7;   // 0 = igandea
    return (azken_eguna - asteko_eguna) * EGUNEKO_S + ORDU_ALDAKETA_UTC_S;
}

// Astea 10 080 minutuko zirkulu bat da. Tarte bat (egun bat + minutuak) tarte itxi bat da zirkuluan:
// [hasiera, amaiera], amaiera > hasiera; gauerdia zeharkatzen badu, amaiera hurrengo egunean dago.
// Muga biak barne hartzen dira: bi tarteren ertzak ukitzen badira, gainjarri bezala kontatzen da.
constexpr int32_t MINUTU_ASTEKO = 7 * MINUTU_EGUNEKO;
struct AstekoTartea { int32_t hasiera, amaiera; };

AstekoTartea astekoa(const Tartea& t, uint8_t eguna) {
    int32_t hasiera = eguna * MINUTU_EGUNEKO + t.piztu_min;
    int32_t luzera = (t.piztu_min < t.itzali_min) ? t.itzali_min - t.piztu_min
                                                  : MINUTU_EGUNEKO - t.piztu_min + t.itzali_min;
    return AstekoTartea{hasiera, hasiera + luzera};
}

bool gainjarten_dira(const Tartea& a, const Tartea& b) {
    for (uint8_t da = 0; da < 7; da++) {
        if (!(a.egunak & (1u << da))) { continue; }
        AstekoTartea x = astekoa(a, da);
        for (uint8_t db = 0; db < 7; db++) {
            if (!(b.egunak & (1u << db))) { continue; }
            AstekoTartea y = astekoa(b, db);
            // Amaiera 10 080 pasa daiteke: zirkuluaren buelta bat gora/behera mugitzen da ere begiratzeko.
            for (int32_t buelta = -1; buelta <= 1; buelta++) {
                int32_t mugitu = buelta * MINUTU_ASTEKO;
                if (x.hasiera <= y.amaiera + mugitu && y.hasiera + mugitu <= x.amaiera) { return true; }
            }
        }
    }
    return false;
}

constexpr uint16_t ARGI_MIN_MIN = 60;     // ordu 1
constexpr uint16_t ARGI_MAX_MIN = 1200;   // 20 ordu

// ARGIA moduko data baten aldaketak. piztu_s soilik dago irteera baino lehenago bada.
struct ArgiAldaketak { bool baliozkoa; bool piztu_dago; int64_t piztu_s; int64_t itzali_s; };

ArgiAldaketak argi_aldaketak(const Ordutegia& o, const Data& d, const Kokapena& k) {
    ArgiAldaketak a = {};
    EguzkiOrduak e = eguzkia_kalkulatu(d.urtea, d.hila, d.eguna, k);
    if (!e.baliozkoa) { return a; }
    a.baliozkoa = true;
    a.itzali_s = e.irteera_s;
    // Gauerdia baino lehen ez: leihoa «gaurkoa» da, atzoko gauean hasitakoa ez da kontatzen.
    const int64_t gauerdia_s = lokala_utcra(d.urtea, d.hila, d.eguna, 0);
    const int64_t hasiera_s = e.sarrera_s - static_cast<int64_t>(o.argi_orduak_min) * 60;
    a.piztu_s = hasiera_s > gauerdia_s ? hasiera_s : gauerdia_s;
    a.piztu_dago = a.piztu_s < a.itzali_s;
    return a;
}

}  // namespace

uint8_t asteko_eguna(int32_t urtea, int32_t hila_1_12, int32_t eguna_1_31) {
    return asteko_eguna_egunetik(egunak_dataren(urtea, hila_1_12, eguna_1_31));
}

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
    if (o.mota == OrdutegiMota::ARGIA) {
        return o.kopurua == 0 && o.argi_orduak_min >= ARGI_MIN_MIN && o.argi_orduak_min <= ARGI_MAX_MIN;
    }
    if (o.kopurua > ORDUTEGI_TARTE_MAX) { return false; }
    for (uint8_t i = 0; i < o.kopurua; i++) {
        const Tartea& t = o.tarteak[i];
        if (t.piztu_min >= MINUTU_EGUNEKO || t.itzali_min >= MINUTU_EGUNEKO || t.piztu_min == t.itzali_min
            || t.egunak == 0 || (t.egunak & ~EGUN_GUZTIAK) != 0) { return false; }
        for (uint8_t j = 0; j < i; j++) {
            if (gainjarten_dira(o.tarteak[j], t)) { return false; }
        }
    }
    return true;
}

Ekintza ordutegia_ebaluatu(const Ordutegia& o, int64_t orain_s, int64_t azken_aldaketa_s, const Kokapena& k) {
    const bool argia = (o.mota == OrdutegiMota::ARGIA);
    if (!o.gaituta || orain_s < 0) { return Ekintza::EZER_EZ; }
    if (!argia && (o.kopurua == 0 || o.kopurua > ORDUTEGI_TARTE_MAX)) { return Ekintza::EZER_EZ; }

    OrduLokala gaur = utc_lokalera(orain_s);
    int64_t gaurko_egunak = egunak_dataren(gaur.urtea, gaur.hila_1_12, gaur.eguna_1_31);

    bool aurkitua = false;
    int64_t berriena_s = 0;
    int64_t berriena_lokala = 0;
    Ekintza berriena = Ekintza::EZER_EZ;
    // Martxoko zuloan (02:00-03:00 ez da existitzen) aldaketa guztiak jauziaren instante UTC berera doaz. Berdinketan,
    // ordu lokalean beranduago dagoenak agintzen du: hori da jauziaren ondoren (03:00) egongo litzatekeen egoera.
    // Zerrendako ordenak ez du eraginik (Codex, 2. fasea). Tarte bera zuloan osorik: itzalia beranduago → itzalita.
    auto kontuan_hartu = [&](int64_t t, int64_t lokala, Ekintza ekintza) {
        if (t > orain_s) { return; }
        if (!aurkitua || t > berriena_s || (t == berriena_s && lokala >= berriena_lokala)) {
            berriena_s = t;
            berriena_lokala = lokala;
            berriena = ekintza;
            aurkitua = true;
        }
    };
    // Azken 8 data lokalak (gaur eta 7 atzera): astean behin bakarrik pizten duen tarte baten azken aldaketa
    // 7 egun atzera egon daiteke (eta 6 eguneko mozketaren ondoren ere kontuan hartu behar da).
    for (int64_t egunak = gaurko_egunak - 7; egunak <= gaurko_egunak; egunak++) {
        if (argia) {
            const ArgiAldaketak a = argi_aldaketak(o, data_egunetik(egunak), k);
            if (!a.baliozkoa) { continue; }
            // ARGIA: eguzkiaren orduak ez dira zuloan erortzen; ordena lokala = UTC ordena
            if (a.piztu_dago) { kontuan_hartu(a.piztu_s, a.piztu_s, Ekintza::PIZTU); }
            kontuan_hartu(a.itzali_s, a.itzali_s, Ekintza::ITZALI);
            continue;
        }
        const uint8_t eguna_astean = asteko_eguna_egunetik(egunak);
        for (uint8_t i = 0; i < o.kopurua; i++) {
            const Tartea& tarte = o.tarteak[i];
            if (!(tarte.egunak & (1u << eguna_astean))) { continue; }
            // Piztea data honetan; itzaltzea data honetan, edo hurrengoan gauerdia zeharkatzen badu.
            const int64_t itzali_egunak = (tarte.piztu_min < tarte.itzali_min) ? egunak : egunak + 1;
            const int64_t aldaketa_egunak[2] = {egunak, itzali_egunak};
            const uint16_t minutuak[2] = {tarte.piztu_min, tarte.itzali_min};
            const Ekintza ekintzak[2] = {Ekintza::PIZTU, Ekintza::ITZALI};
            for (uint8_t j = 0; j < 2; j++) {
                Data d = data_egunetik(aldaketa_egunak[j]);
                kontuan_hartu(lokala_utcra(d.urtea, d.hila, d.eguna, minutuak[j]),
                              aldaketa_egunak[j] * 1440 + minutuak[j], ekintzak[j]);
            }
        }
    }
    if (aurkitua && berriena_s > azken_aldaketa_s) { return berriena; }
    return Ekintza::EZER_EZ;
}

uint8_t gaurko_leihoak(const Ordutegia& o, int64_t orain_s, const Kokapena& k, Tartea* irteera, uint8_t max) {
    if (!o.gaituta || orain_s < 0 || max == 0) { return 0; }
    const OrduLokala gaur = utc_lokalera(orain_s);
    const int64_t gaurko_egunak = egunak_dataren(gaur.urtea, gaur.hila_1_12, gaur.eguna_1_31);
    uint8_t n = 0;

    if (o.mota == OrdutegiMota::ARGIA) {
        const ArgiAldaketak a = argi_aldaketak(o, Data{gaur.urtea, gaur.hila_1_12, gaur.eguna_1_31}, k);
        if (a.piztu_dago) {
            // Minutu lokalak, aldaketa-egunean ere zuzenak: UTC-tik ordu lokalera pasatzen da.
            const OrduLokala p = utc_lokalera(a.piztu_s), i = utc_lokalera(a.itzali_s);
            irteera[n++] = Tartea{static_cast<uint16_t>(p.ordua * 60 + p.minutua), static_cast<uint16_t>(i.ordua * 60 + i.minutua)};
        }
        return n;
    }

    // Atzoko tarteak, gauerdia zeharkatzen dutenak: gaurko buztana bakarrik.
    const uint8_t atzo_astean = asteko_eguna_egunetik(gaurko_egunak - 1);
    for (uint8_t i = 0; i < o.kopurua && n < max; i++) {
        const Tartea& t = o.tarteak[i];
        if ((t.egunak & (1u << atzo_astean)) && t.itzali_min < t.piztu_min) { irteera[n++] = Tartea{0, t.itzali_min}; }
    }
    const uint8_t gaur_astean = asteko_eguna_egunetik(gaurko_egunak);
    for (uint8_t i = 0; i < o.kopurua && n < max; i++) {
        if (o.tarteak[i].egunak & (1u << gaur_astean)) { irteera[n++] = o.tarteak[i]; }
    }
    return n;
}
