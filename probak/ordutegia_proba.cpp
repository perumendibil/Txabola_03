// ordutegia_proba.cpp — src/logika/ordutegia.cpp-ren proba, ordenagailuan (plakarik gabe).
//
// Konpilatu eta exekutatu (Txabola_03/ karpetatik):
//   C:\mingw64\bin\g++.exe -std=c++17 -Wall -Wextra -Werror -I src src/logika/ordutegia.cpp src/logika/eguzkia.cpp probak/ordutegia_proba.cpp -o probak/ordutegia_proba.exe
//   probak/ordutegia_proba.exe
//
// Instanteak UTC literal gisa daude (Python-ekin kalkulatuta), ez ordutegia.cpp-ren funtzioekin:
// bestela proba funtzioaren beraren akatsak onartuko lituzke.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

#include "logika/eguzkia.h"
#include "logika/ordutegia.h"

static void egiaztatu_(bool ondo, const char* testua, int lerroa) {
    if (!ondo) {
        printf("HUTSEGITEA, %d. lerroa: %s\n", lerroa, testua);
        exit(1);
    }
}
#define EGIAZTATU(adierazpena) egiaztatu_((adierazpena), #adierazpena, __LINE__)

// 2026-01-15 00:00 UTC (negua, ordu lokala = UTC+1)
constexpr int64_t NEGUA_EGUNA_S = 1768435200;
constexpr int64_t EGUNA_S = 86400;
constexpr Kokapena KOKAPENA = {43.3, -2.9};   // Bilbo ingurua, eguzkia_proba.cpp-ren berdina
constexpr int64_t URRIA_25_S = 1792886400;     // 2026-10-25 00:00 UTC
constexpr int64_t MARTXOA_29_S = 1774742400;   // 2026-03-29 00:00 UTC

// Neguko ordu lokala (HH:MM) 2026-01-15ean; egun_aldea = -1 → atzo.
static int64_t negua(int egun_aldea, int ordua, int minutua) {
    return NEGUA_EGUNA_S + egun_aldea * EGUNA_S + (ordua * 60 + minutua) * 60 - 3600;
}

static Ordutegia ordutegi_bat(bool gaituta, uint8_t kopurua, const Tartea* tarteak) {
    Ordutegia o = {};
    o.gaituta = gaituta;
    o.kopurua = kopurua;
    for (uint8_t i = 0; i < kopurua; i++) { o.tarteak[i] = tarteak[i]; }
    return o;
}

static Tartea t(int piztu_ordua, int piztu_min, int itzali_ordua, int itzali_min) {
    return Tartea{static_cast<uint16_t>(piztu_ordua * 60 + piztu_min), static_cast<uint16_t>(itzali_ordua * 60 + itzali_min)};
}

static void ordua_probak() {
    OrduLokala o = utc_lokalera(1774745999);
    EGIAZTATU(o.urtea == 2026 && o.hila_1_12 == 3 && o.eguna_1_31 == 29);
    EGIAZTATU(o.ordua == 1 && o.minutua == 59 && o.segundoa == 59 && !o.udakoa);

    o = utc_lokalera(1774746000);
    EGIAZTATU(o.ordua == 3 && o.minutua == 0 && o.segundoa == 0 && o.udakoa);

    o = utc_lokalera(1792889999);
    EGIAZTATU(o.urtea == 2026 && o.hila_1_12 == 10 && o.eguna_1_31 == 25);
    EGIAZTATU(o.ordua == 2 && o.minutua == 59 && o.segundoa == 59 && o.udakoa);

    o = utc_lokalera(1792890000);
    EGIAZTATU(o.ordua == 2 && o.minutua == 0 && o.segundoa == 0 && !o.udakoa);

    // Urte bisustua: 2028-02-29 12:00 UTC → 13:00 lokala
    o = utc_lokalera(1835438400);
    EGIAZTATU(o.urtea == 2028 && o.hila_1_12 == 2 && o.eguna_1_31 == 29 && o.ordua == 13 && o.minutua == 0 && !o.udakoa);

    // Beste urte bateko aldaketak (2027: martxoak 28, urriak 31)
    EGIAZTATU(!udako_ordua_da(1806195599) && udako_ordua_da(1806195600));
    EGIAZTATU(udako_ordua_da(1824944399) && !udako_ordua_da(1824944400));

    // Epoch aurreko instantea ez da eten behar (zatiketa beherantz)
    o = utc_lokalera(-1);
    EGIAZTATU(o.urtea == 1970 && o.hila_1_12 == 1 && o.eguna_1_31 == 1 && o.ordua == 0 && o.minutua == 59 && o.segundoa == 59);
}

static void lokala_utcra_probak() {
    EGIAZTATU(lokala_utcra(2026, 10, 25, 2 * 60 + 30) == 1792888200);   // lehen pasaldia (CEST)
    EGIAZTATU(lokala_utcra(2026, 3, 29, 2 * 60 + 30) == 1774746000);    // zuloa → saltoa
    EGIAZTATU(lokala_utcra(2026, 3, 29, 3 * 60) == 1774746000);         // 03:00 CEST = saltoa
    EGIAZTATU(lokala_utcra(2026, 3, 29, 1 * 60 + 59) == 1774745940);    // 01:59 CET
    EGIAZTATU(lokala_utcra(2026, 1, 15, 12 * 60) == negua(0, 12, 0));
    EGIAZTATU(lokala_utcra(2026, 10, 25, 3 * 60 + 30) == 1792895400);   // 03:30 CET (errepikapenaren ondoren)
}

static void ebaluazio_probak() {
    const Tartea egunekoa[] = {t(7, 0, 21, 0)};
    Ordutegia o = ordutegi_bat(true, 1, egunekoa);
    // 07:00-21:00, orain 12:00, azken aldaketa atzo 22:00
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 12, 0), negua(-1, 22, 0), KOKAPENA) == Ekintza::PIZTU);

    // Tarte bat baino gehiago: 07-09 eta 18-21:30, orain 12:00, azken aldaketa 08:00
    const Tartea bi[] = {t(7, 0, 9, 0), t(18, 0, 21, 30)};
    o = ordutegi_bat(true, 2, bi);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 12, 0), negua(0, 8, 0), KOKAPENA) == Ekintza::ITZALI);

    // Gauerdia: 22:00-06:00
    const Tartea gaua[] = {t(22, 0, 6, 0)};
    o = ordutegi_bat(true, 1, gaua);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 2, 0), negua(-1, 21, 0), KOKAPENA) == Ekintza::PIZTU);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 7, 0), negua(-1, 22, 0), KOKAPENA) == Ekintza::ITZALI);

    // Eskuzko agindua 12:05ean: hurrengo aldaketara arte EZER_EZ
    o = ordutegi_bat(true, 1, egunekoa);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 12, 5), negua(0, 12, 5), KOKAPENA) == Ekintza::EZER_EZ);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 20, 59), negua(0, 12, 5), KOKAPENA) == Ekintza::EZER_EZ);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 21, 0), negua(0, 12, 5), KOKAPENA) == Ekintza::ITZALI);

    // Mozketa: itzalita 20:50-21:10, itzultzean ITZALI (azken aldaketa 07:00)
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 21, 10), negua(0, 7, 0), KOKAPENA) == Ekintza::ITZALI);

    // Bordeak: 00:00 eta 23:59
    const Tartea gauerdia[] = {t(0, 0, 6, 0)};
    Ordutegia g = ordutegi_bat(true, 1, gauerdia);
    EGIAZTATU(ordutegia_ebaluatu(g, negua(0, 0, 0), negua(-1, 12, 0), KOKAPENA) == Ekintza::PIZTU);
    const Tartea berandu[] = {t(18, 0, 23, 59)};
    Ordutegia b = ordutegi_bat(true, 1, berandu);
    EGIAZTATU(ordutegia_ebaluatu(b, negua(0, 23, 59), negua(0, 18, 0), KOKAPENA) == Ekintza::ITZALI);

    // Ekintzarik ez: 0 tarte, desgaituta, ordurik ez
    EGIAZTATU(ordutegia_ebaluatu(ordutegi_bat(true, 0, nullptr), negua(0, 12, 0), 0, KOKAPENA) == Ekintza::EZER_EZ);
    EGIAZTATU(ordutegia_ebaluatu(ordutegi_bat(false, 1, egunekoa), negua(0, 12, 0), 0, KOKAPENA) == Ekintza::EZER_EZ);
    EGIAZTATU(ordutegia_ebaluatu(o, -1, 0, KOKAPENA) == Ekintza::EZER_EZ);
    // Azken aldaketa ezezaguna: edozein aldaketa berria da
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 12, 0), ALDAKETA_EZEZAGUNA, KOKAPENA) == Ekintza::PIZTU);

    // Martxoa: 02:30eko aldaketa 03:00 CESTan aplikatzen da (= 01:00 UTC)
    const Tartea martxoa[] = {t(2, 30, 5, 0)};
    Ordutegia m = ordutegi_bat(true, 1, martxoa);
    int64_t atzo_m = MARTXOA_29_S - EGUNA_S + 12 * 3600;
    EGIAZTATU(ordutegia_ebaluatu(m, 1774745999, atzo_m, KOKAPENA) == Ekintza::EZER_EZ);
    EGIAZTATU(ordutegia_ebaluatu(m, 1774746000, atzo_m, KOKAPENA) == Ekintza::PIZTU);

    // Urria: 02:30eko aldaketa behin bakarrik, 02:30 CESTan (= 00:30 UTC)
    const Tartea urria[] = {t(2, 30, 5, 0)};
    Ordutegia u = ordutegi_bat(true, 1, urria);
    int64_t atzo_u = URRIA_25_S - EGUNA_S + 12 * 3600;
    int64_t aldaketa_u = URRIA_25_S + 30 * 60;                        // 02:30 CEST
    EGIAZTATU(ordutegia_ebaluatu(u, aldaketa_u - 1, atzo_u, KOKAPENA) == Ekintza::EZER_EZ);
    EGIAZTATU(ordutegia_ebaluatu(u, aldaketa_u, atzo_u, KOKAPENA) == Ekintza::PIZTU);
    // Bigarren pasaldian (02:30 CET = 01:30 UTC), aldaketa eginda: ez da errepikatzen
    EGIAZTATU(ordutegia_ebaluatu(u, URRIA_25_S + 90 * 60, aldaketa_u, KOKAPENA) == Ekintza::EZER_EZ);
    // Eskuzko agindua 02:40 CETan (01:40 UTC); 02:50 CETan EZER_EZ
    EGIAZTATU(ordutegia_ebaluatu(u, URRIA_25_S + 110 * 60, URRIA_25_S + 100 * 60, KOKAPENA) == Ekintza::EZER_EZ);
    // Berrabiaraztea 02:45 CETan aldaketa eginda → EZER_EZ
    EGIAZTATU(ordutegia_ebaluatu(u, URRIA_25_S + 105 * 60, aldaketa_u, KOKAPENA) == Ekintza::EZER_EZ);
    // Itzalita 02:20 CESTtik 02:40 CETra: itzultzean aldaketa behin
    EGIAZTATU(ordutegia_ebaluatu(u, URRIA_25_S + 100 * 60, URRIA_25_S + 20 * 60, KOKAPENA) == Ekintza::PIZTU);
}

static void baliozkotasun_probak() {
    const Tartea lau[] = {t(1, 0, 2, 0), t(5, 0, 6, 0), t(9, 0, 10, 0), t(13, 0, 14, 0)};
    EGIAZTATU(ordutegia_baliozkoa(ordutegi_bat(true, 4, lau)));
    const Tartea gaua[] = {t(22, 0, 6, 0)};
    EGIAZTATU(ordutegia_baliozkoa(ordutegi_bat(true, 1, gaua)));
    EGIAZTATU(ordutegia_baliozkoa(ordutegi_bat(true, 0, nullptr)));
    const Tartea gauerdira[] = {t(18, 0, 0, 0)};                      // 00:00 minutu baliozkoa da
    EGIAZTATU(ordutegia_baliozkoa(ordutegi_bat(true, 1, gauerdira)));

    Ordutegia bost = ordutegi_bat(true, 4, lau);
    bost.kopurua = 5;
    EGIAZTATU(!ordutegia_baliozkoa(bost));

    const Tartea gainjarriak[] = {t(7, 0, 10, 0), t(9, 0, 12, 0)};
    EGIAZTATU(!ordutegia_baliozkoa(ordutegi_bat(true, 2, gainjarriak)));
    const Tartea ukitzen[] = {t(7, 0, 12, 0), t(12, 0, 14, 0)};
    EGIAZTATU(!ordutegia_baliozkoa(ordutegi_bat(true, 2, ukitzen)));
    const Tartea ukitzen_alderantziz[] = {t(12, 0, 14, 0), t(7, 0, 12, 0)};
    EGIAZTATU(!ordutegia_baliozkoa(ordutegi_bat(true, 2, ukitzen_alderantziz)));
    const Tartea gauerdian_ukitu[] = {t(18, 0, 0, 0), t(0, 0, 6, 0)};
    EGIAZTATU(!ordutegia_baliozkoa(ordutegi_bat(true, 2, gauerdian_ukitu)));
    const Tartea gauaGainjarria[] = {t(22, 0, 6, 0), t(5, 0, 7, 0)};
    EGIAZTATU(!ordutegia_baliozkoa(ordutegi_bat(true, 2, gauaGainjarria)));
    const Tartea bi_gau[] = {t(22, 0, 6, 0), t(20, 0, 3, 0)};
    EGIAZTATU(!ordutegia_baliozkoa(ordutegi_bat(true, 2, bi_gau)));
    const Tartea berdinak[] = {t(7, 0, 7, 0)};
    EGIAZTATU(!ordutegia_baliozkoa(ordutegi_bat(true, 1, berdinak)));
    const Tartea handiegia[] = {Tartea{1440, 60}};
    EGIAZTATU(!ordutegia_baliozkoa(ordutegi_bat(true, 1, handiegia)));
    // Minutu bateko tartea utziz gero ez dira ukitzen
    const Tartea tartearekin[] = {t(7, 0, 9, 0), t(9, 1, 10, 0)};
    EGIAZTATU(ordutegia_baliozkoa(ordutegi_bat(true, 2, tartearekin)));
}

// Tarte bat egun jakin batzuetarako (bit 0 = astelehena ... bit 6 = igandea).
static Tartea egunekin(Tartea tartea, uint8_t egunak) {
    tartea.egunak = egunak;
    return tartea;
}

// 2026-01-15 osteguna da (negua(0, ...)); beraz negua(-3) astelehena (urtarrilak 12), negua(-2) asteartea,
// negua(2) larunbata (17) eta negua(3) igandea (18).
static void egunen_probak() {
    EGIAZTATU(asteko_eguna(2026, 12, 18) == 4);     // ostirala
    EGIAZTATU(asteko_eguna(2028, 2, 29) == 1);      // asteartea
    EGIAZTATU(asteko_eguna(1970, 1, 1) == 3);       // osteguna
    EGIAZTATU(asteko_eguna(2026, 1, 12) == 0 && asteko_eguna(2026, 1, 18) == 6);

    // Balio lehenetsiarekin tarte batek egun guztietan balio du (fase 1eko portaera)
    EGIAZTATU((Tartea{420, 540}.egunak == EGUN_GUZTIAK));

    // A-O 07:00-09:00: larunbatean 08:00etan ez du ezer egiten (ostiraleko 09:00ko aldaketa eginda dago)
    const Tartea astegunak[] = {egunekin(t(7, 0, 9, 0), 0x1F)};
    Ordutegia o = ordutegi_bat(true, 1, astegunak);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(2, 8, 0), negua(1, 9, 0), KOKAPENA) == Ekintza::EZER_EZ);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(1, 8, 0), negua(0, 9, 0), KOKAPENA) == Ekintza::PIZTU);   // ostirala bai

    // A 22:00-06:00: asteartean 05:00etan piztuta jarraitzen du; 06:00etan ITZALI
    const Tartea astelehengaua[] = {egunekin(t(22, 0, 6, 0), 0x01)};
    o = ordutegi_bat(true, 1, astelehengaua);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(-2, 5, 0), negua(-3, 22, 0), KOKAPENA) == Ekintza::EZER_EZ);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(-2, 6, 0), negua(-3, 22, 0), KOKAPENA) == Ekintza::ITZALI);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(-2, 5, 0), negua(-4, 12, 0), KOKAPENA) == Ekintza::PIZTU);
    // Asteartean 22:00etan ez da berriz pizten (astelehena bakarrik)
    EGIAZTATU(ordutegia_ebaluatu(o, negua(-2, 22, 0), negua(-2, 6, 0), KOKAPENA) == Ekintza::EZER_EZ);

    // 6 eguneko mozketa: astelehena bakarrik, 07:00-09:00. Igandean 08:00etan, azken aldaketa
    // astelehenean 08:00etan: asteleheneko ITZALI behin aplikatzen da, gero ez.
    const Tartea astelehena[] = {egunekin(t(7, 0, 9, 0), 0x01)};
    o = ordutegi_bat(true, 1, astelehena);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(3, 8, 0), negua(-3, 8, 0), KOKAPENA) == Ekintza::ITZALI);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(3, 8, 0), negua(-3, 9, 0), KOKAPENA) == Ekintza::EZER_EZ);
}

static void egunen_baliozkotasun_probak() {
    // A-O eta L-I (0x60) ordu berean: egun desberdinak, ez dira talka egiten
    const Tartea bereiziak[] = {egunekin(t(7, 0, 9, 0), 0x1F), egunekin(t(7, 0, 9, 0), 0x60)};
    EGIAZTATU(ordutegia_baliozkoa(ordutegi_bat(true, 2, bereiziak)));
    // Astelehen bera, gainjarrita
    const Tartea astelehen_gainjarria[] = {egunekin(t(7, 0, 10, 0), 0x01), egunekin(t(9, 0, 12, 0), 0x03)};
    EGIAZTATU(!ordutegia_baliozkoa(ordutegi_bat(true, 2, astelehen_gainjarria)));
    // I 22:00-06:00 eta A 05:00-07:00: igandetik astelehenera gauerdian zehar talka
    const Tartea asteburua[] = {egunekin(t(22, 0, 6, 0), 0x40), egunekin(t(5, 0, 7, 0), 0x01)};
    EGIAZTATU(!ordutegia_baliozkoa(ordutegi_bat(true, 2, asteburua)));
    // Baina I 22:00-06:00 eta A 07:00-08:00 ez dira ukitzen
    const Tartea asteburu_libre[] = {egunekin(t(22, 0, 6, 0), 0x40), egunekin(t(7, 0, 8, 0), 0x01)};
    EGIAZTATU(ordutegia_baliozkoa(ordutegi_bat(true, 2, asteburu_libre)));
    // I 22:00-06:00 eta A 06:00-07:00: ertzak ukitzen dira
    const Tartea asteburu_ukitzen[] = {egunekin(t(22, 0, 6, 0), 0x40), egunekin(t(6, 0, 7, 0), 0x01)};
    EGIAZTATU(!ordutegia_baliozkoa(ordutegi_bat(true, 2, asteburu_ukitzen)));
    // Egunik gabe: baliogabea
    const Tartea hutsa[] = {egunekin(t(7, 0, 9, 0), 0)};
    EGIAZTATU(!ordutegia_baliozkoa(ordutegi_bat(true, 1, hutsa)));
    // 0x80 bita ez da egun bat
    const Tartea gehiegi[] = {egunekin(t(7, 0, 9, 0), 0xFF)};
    EGIAZTATU(!ordutegia_baliozkoa(ordutegi_bat(true, 1, gehiegi)));
}

// ---- ARGIA modua (egunsentiaren erreferentziak: eguzkia_proba.cpp, timeanddate.com, Bilbo) ----
constexpr int64_t TOLERANTZIA_S = 120;

static Ordutegia argia(uint16_t orduak_min) {
    Ordutegia o = {};
    o.gaituta = true;
    o.mota = OrdutegiMota::ARGIA;
    o.argi_orduak_min = orduak_min;
    return o;
}

// Gaueko 00:00 UTC data batean (epoch literalak, Python-ekin kalkulatuak).
constexpr int64_t EKAINA_21_S = 1782000000;                        // 2026-06-21 00:00 UTC
constexpr int64_t ABENDUA_21_S = 1797811200;                       // 2026-12-21 00:00 UTC

static void argia_probak() {
    // 21-06: irteera 06:31, sarrera 21:55 (CEST = UTC+2); 21:55 - 15 h = 06:55 > irteera → leihorik ez
    const int64_t eguerdia_ekaina = EKAINA_21_S + 10 * 3600;   // 12:00 lokala
    Tartea leihoak[4];
    Ordutegia o = argia(900);
    EGIAZTATU(gaurko_leihoak(o, eguerdia_ekaina, KOKAPENA, leihoak, 4) == 0);
    const int64_t irteera_ekaina = EKAINA_21_S + (4 * 60 + 31) * 60;   // 06:31 CEST
    const int64_t atzo_eguerdia = eguerdia_ekaina - EGUNA_S;
    // Eskuzko «piztu» atzo eguerdian: irteeran ITZALI (leihorik ez izan arren)
    EGIAZTATU(ordutegia_ebaluatu(o, irteera_ekaina + TOLERANTZIA_S, atzo_eguerdia, KOKAPENA) == Ekintza::ITZALI);
    EGIAZTATU(ordutegia_ebaluatu(o, irteera_ekaina - TOLERANTZIA_S, atzo_eguerdia, KOKAPENA) == Ekintza::EZER_EZ);

    // 21-12: irteera 08:40, sarrera 17:39 (CET); 17:39 - 15 h = 02:39 → leihoa 02:39-08:40
    const int64_t eguerdia_abendua = ABENDUA_21_S + 11 * 3600;   // 12:00 lokala
    EGIAZTATU(gaurko_leihoak(o, eguerdia_abendua, KOKAPENA, leihoak, 4) == 1);
    EGIAZTATU(abs(static_cast<int>(leihoak[0].piztu_min) - (2 * 60 + 39)) <= 2);
    EGIAZTATU(abs(static_cast<int>(leihoak[0].itzali_min) - (8 * 60 + 40)) <= 2);
    const int64_t atzo_abendua = eguerdia_abendua - EGUNA_S;
    const int64_t piztu_abendua = ABENDUA_21_S + (1 * 60 + 39) * 60;   // 02:39 CET = 01:39 UTC
    const int64_t itzali_abendua = ABENDUA_21_S + (7 * 60 + 40) * 60;  // 08:40 CET = 07:40 UTC
    EGIAZTATU(ordutegia_ebaluatu(o, piztu_abendua + TOLERANTZIA_S, atzo_abendua, KOKAPENA) == Ekintza::PIZTU);
    EGIAZTATU(ordutegia_ebaluatu(o, piztu_abendua - TOLERANTZIA_S, atzo_abendua, KOKAPENA) == Ekintza::EZER_EZ);
    // Leihoaren barruan, azken aldaketa PIZTU denean ez da ezer egiten
    EGIAZTATU(ordutegia_ebaluatu(o, eguerdia_abendua - 7 * 3600, piztu_abendua + TOLERANTZIA_S, KOKAPENA) == Ekintza::EZER_EZ);
    // Eskuzko «piztu» atzo eguerdian → hurrengo egunsentian (21-12 08:40) ITZALI
    EGIAZTATU(ordutegia_ebaluatu(o, itzali_abendua + TOLERANTZIA_S, atzo_abendua, KOKAPENA) == Ekintza::ITZALI);
    EGIAZTATU(ordutegia_ebaluatu(o, itzali_abendua + TOLERANTZIA_S, itzali_abendua + TOLERANTZIA_S, KOKAPENA) == Ekintza::EZER_EZ);

    // 20 h abenduan: 17:39 - 20 h < 00:00 → leihoa 00:00etan hasten da, ez lehenago
    Ordutegia o20 = argia(1200);
    EGIAZTATU(gaurko_leihoak(o20, eguerdia_abendua, KOKAPENA, leihoak, 4) == 1);
    EGIAZTATU(leihoak[0].piztu_min == 0);
    EGIAZTATU(abs(static_cast<int>(leihoak[0].itzali_min) - (8 * 60 + 40)) <= 2);
    const int64_t gauerdia_abendua = ABENDUA_21_S - 3600;   // 00:00 lokala
    EGIAZTATU(ordutegia_ebaluatu(o20, gauerdia_abendua + 60, atzo_abendua, KOKAPENA) == Ekintza::PIZTU);
    EGIAZTATU(ordutegia_ebaluatu(o20, gauerdia_abendua - 60, atzo_abendua, KOKAPENA) == Ekintza::EZER_EZ);

    // 29-03 (CEST hasten da): irteera 07:59, sarrera 20:34 → 05:34-07:59
    const int64_t martxoa_29 = MARTXOA_29_S + 6 * 3600;   // 08:00 CEST ia
    EGIAZTATU(gaurko_leihoak(o, martxoa_29 + 5 * 3600, KOKAPENA, leihoak, 4) == 1);
    EGIAZTATU(abs(static_cast<int>(leihoak[0].piztu_min) - (5 * 60 + 34)) <= 2);
    EGIAZTATU(abs(static_cast<int>(leihoak[0].itzali_min) - (7 * 60 + 59)) <= 2);
    const int64_t piztu_martxoa = MARTXOA_29_S + (3 * 60 + 34) * 60;   // 05:34 CEST = 03:34 UTC
    const int64_t atzo_martxoa = MARTXOA_29_S - 12 * 3600;             // 28-03 12:00 UTC
    EGIAZTATU(ordutegia_ebaluatu(o, piztu_martxoa + TOLERANTZIA_S, atzo_martxoa, KOKAPENA) == Ekintza::PIZTU);
    EGIAZTATU(ordutegia_ebaluatu(o, piztu_martxoa - TOLERANTZIA_S, atzo_martxoa, KOKAPENA) == Ekintza::EZER_EZ);

    // 25-10 (CET hasten da, 03:00 CEST → 02:00 CET): irteera 07:37, sarrera 18:13 → 03:13-07:37 (CET)
    EGIAZTATU(gaurko_leihoak(o, URRIA_25_S + 10 * 3600, KOKAPENA, leihoak, 4) == 1);
    EGIAZTATU(abs(static_cast<int>(leihoak[0].piztu_min) - (3 * 60 + 13)) <= 2);
    EGIAZTATU(abs(static_cast<int>(leihoak[0].itzali_min) - (7 * 60 + 37)) <= 2);
    const int64_t piztu_urria = URRIA_25_S + (2 * 60 + 13) * 60;   // 03:13 CET = 02:13 UTC
    const int64_t atzo_urria = URRIA_25_S - 12 * 3600;
    EGIAZTATU(ordutegia_ebaluatu(o, piztu_urria + TOLERANTZIA_S, atzo_urria, KOKAPENA) == Ekintza::PIZTU);
    EGIAZTATU(ordutegia_ebaluatu(o, piztu_urria - TOLERANTZIA_S, atzo_urria, KOKAPENA) == Ekintza::EZER_EZ);

    // Desgaituta edo ordurik gabe → ezer
    Ordutegia desgaituta = argia(900);
    desgaituta.gaituta = false;
    EGIAZTATU(ordutegia_ebaluatu(desgaituta, itzali_abendua + 600, atzo_abendua, KOKAPENA) == Ekintza::EZER_EZ);
    EGIAZTATU(gaurko_leihoak(desgaituta, eguerdia_abendua, KOKAPENA, leihoak, 4) == 0);
    EGIAZTATU(gaurko_leihoak(o, -1, KOKAPENA, leihoak, 4) == 0);
    // Eguzkirik gabeko lekua (polo ondoan, ekainean): egun horrek ez du aldaketarik ematen
    EGIAZTATU(ordutegia_ebaluatu(o, eguerdia_ekaina, atzo_eguerdia, Kokapena{80.0, 0.0}) == Ekintza::EZER_EZ);
}

static void argia_baliozkotasun_probak() {
    EGIAZTATU(ordutegia_baliozkoa(argia(900)));
    EGIAZTATU(ordutegia_baliozkoa(argia(60)));
    EGIAZTATU(ordutegia_baliozkoa(argia(1200)));
    EGIAZTATU(!ordutegia_baliozkoa(argia(59)));
    EGIAZTATU(!ordutegia_baliozkoa(argia(1201)));
    Ordutegia tartearekin = argia(900);
    tartearekin.kopurua = 1;
    tartearekin.tarteak[0] = t(7, 0, 9, 0);
    EGIAZTATU(!ordutegia_baliozkoa(tartearekin));
}

// Franjak moduan, gaurko_leihoak: gaur hasten direnak (gauerdia zeharkatzen badute ere) eta atzoko gauerdi-zeharkatzaileen buztana.
static void franjak_leihoak_probak() {
    Tartea leihoak[4];
    const Tartea gaua[] = {egunekin(t(22, 0, 6, 0), 0x01), t(7, 0, 9, 0)};   // A 22-06; egunero 07-09
    Ordutegia o = ordutegi_bat(true, 2, gaua);
    // negua(-2) = asteartea: atzoko (astelehena) 22:00-06:00 → {0, 360}; gaurko 07-09
    EGIAZTATU(gaurko_leihoak(o, negua(-2, 12, 0), KOKAPENA, leihoak, 4) == 2);
    EGIAZTATU(leihoak[0].piztu_min == 0 && leihoak[0].itzali_min == 360);
    EGIAZTATU(leihoak[1].piztu_min == 420 && leihoak[1].itzali_min == 540);
    // negua(-3) = astelehena: 22-06 gaur hasten da, tal cual
    EGIAZTATU(gaurko_leihoak(o, negua(-3, 12, 0), KOKAPENA, leihoak, 4) == 2);
    EGIAZTATU(leihoak[0].piztu_min == 1320 && leihoak[0].itzali_min == 360 && leihoak[1].piztu_min == 420);
    EGIAZTATU(gaurko_leihoak(o, negua(-3, 12, 0), KOKAPENA, leihoak, 1) == 1);   // max errespetatzen da
    EGIAZTATU(gaurko_leihoak(o, -1, KOKAPENA, leihoak, 4) == 0);

    // Tarte batek bi leiho eman ditzake gaur (atzoko buztana + gaurko hasiera): 4 tarterekin 4 baino gehiago.
    // «Al,Ar 22:00-02:00» + asteartean 07-08, 12-13, 20-21 → asteartean 5 leiho. Ordutegi baliozkoa da.
    Tartea gehiago[GAUR_LEIHO_MAX];
    const Tartea bost[] = {egunekin(t(22, 0, 2, 0), 0x03), egunekin(t(7, 0, 8, 0), 0x02),
                           egunekin(t(12, 0, 13, 0), 0x02), egunekin(t(20, 0, 21, 0), 0x02)};
    const Ordutegia ob = ordutegi_bat(true, 4, bost);
    EGIAZTATU(ordutegia_baliozkoa(ob));
    EGIAZTATU(gaurko_leihoak(ob, negua(-2, 12, 0), KOKAPENA, gehiago, GAUR_LEIHO_MAX) == 5);
}

// Martxoko zuloan berdinketa: ordu lokalean beranduago dagoenak agintzen du, zerrendako ordena edozein dela (Codex, 2. fasea).
static void martxoko_zuloa_probak() {
    const int64_t jauzia = 1774746000;   // 2026-03-29 01:00 UTC = 03:00 CEST
    const Tartea a[] = {t(1, 30, 2, 30), t(2, 45, 3, 30)};   // 02:30 itzali eta 02:45 piztu → biak 01:00 UTC
    const Tartea b[] = {t(2, 45, 3, 30), t(1, 30, 2, 30)};   // ordena alderantziz
    EGIAZTATU(ordutegia_ebaluatu(ordutegi_bat(true, 2, a), jauzia, ALDAKETA_EZEZAGUNA, KOKAPENA) == Ekintza::PIZTU);
    EGIAZTATU(ordutegia_ebaluatu(ordutegi_bat(true, 2, b), jauzia, ALDAKETA_EZEZAGUNA, KOKAPENA) == Ekintza::PIZTU);
    const Tartea zuloan[] = {t(2, 10, 2, 40)};               // osorik zuloan: ez da existitzen → itzalita
    EGIAZTATU(ordutegia_ebaluatu(ordutegi_bat(true, 1, zuloan), jauzia, ALDAKETA_EZEZAGUNA, KOKAPENA) == Ekintza::ITZALI);
}

int main() {
    ordua_probak();
    lokala_utcra_probak();
    ebaluazio_probak();
    baliozkotasun_probak();
    egunen_probak();
    egunen_baliozkotasun_probak();
    argia_probak();
    argia_baliozkotasun_probak();
    franjak_leihoak_probak();
    martxoko_zuloa_probak();
    printf("ordutegia_proba: ondo\n");
    return 0;
}
