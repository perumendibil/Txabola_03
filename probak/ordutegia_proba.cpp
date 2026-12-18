// ordutegia_proba.cpp — src/logika/ordutegia.cpp-ren proba, ordenagailuan (plakarik gabe).
//
// Konpilatu eta exekutatu (Txabola_03/ karpetatik):
//   C:\mingw64\bin\g++.exe -std=c++17 -Wall -Wextra -Werror -I src src/logika/ordutegia.cpp probak/ordutegia_proba.cpp -o probak/ordutegia_proba.exe
//   probak/ordutegia_proba.exe
//
// Instanteak UTC literal gisa daude (Python-ekin kalkulatuta), ez ordutegia.cpp-ren funtzioekin:
// bestela proba funtzioaren beraren akatsak onartuko lituzke.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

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
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 12, 0), negua(-1, 22, 0)) == Ekintza::PIZTU);

    // Tarte bat baino gehiago: 07-09 eta 18-21:30, orain 12:00, azken aldaketa 08:00
    const Tartea bi[] = {t(7, 0, 9, 0), t(18, 0, 21, 30)};
    o = ordutegi_bat(true, 2, bi);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 12, 0), negua(0, 8, 0)) == Ekintza::ITZALI);

    // Gauerdia: 22:00-06:00
    const Tartea gaua[] = {t(22, 0, 6, 0)};
    o = ordutegi_bat(true, 1, gaua);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 2, 0), negua(-1, 21, 0)) == Ekintza::PIZTU);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 7, 0), negua(-1, 22, 0)) == Ekintza::ITZALI);

    // Eskuzko agindua 12:05ean: hurrengo aldaketara arte EZER_EZ
    o = ordutegi_bat(true, 1, egunekoa);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 12, 5), negua(0, 12, 5)) == Ekintza::EZER_EZ);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 20, 59), negua(0, 12, 5)) == Ekintza::EZER_EZ);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 21, 0), negua(0, 12, 5)) == Ekintza::ITZALI);

    // Mozketa: itzalita 20:50-21:10, itzultzean ITZALI (azken aldaketa 07:00)
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 21, 10), negua(0, 7, 0)) == Ekintza::ITZALI);

    // Bordeak: 00:00 eta 23:59
    const Tartea gauerdia[] = {t(0, 0, 6, 0)};
    Ordutegia g = ordutegi_bat(true, 1, gauerdia);
    EGIAZTATU(ordutegia_ebaluatu(g, negua(0, 0, 0), negua(-1, 12, 0)) == Ekintza::PIZTU);
    const Tartea berandu[] = {t(18, 0, 23, 59)};
    Ordutegia b = ordutegi_bat(true, 1, berandu);
    EGIAZTATU(ordutegia_ebaluatu(b, negua(0, 23, 59), negua(0, 18, 0)) == Ekintza::ITZALI);

    // Ekintzarik ez: 0 tarte, desgaituta, ordurik ez
    EGIAZTATU(ordutegia_ebaluatu(ordutegi_bat(true, 0, nullptr), negua(0, 12, 0), 0) == Ekintza::EZER_EZ);
    EGIAZTATU(ordutegia_ebaluatu(ordutegi_bat(false, 1, egunekoa), negua(0, 12, 0), 0) == Ekintza::EZER_EZ);
    EGIAZTATU(ordutegia_ebaluatu(o, -1, 0) == Ekintza::EZER_EZ);
    // Azken aldaketa ezezaguna: edozein aldaketa berria da
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 12, 0), ALDAKETA_EZEZAGUNA) == Ekintza::PIZTU);

    // Martxoa: 02:30eko aldaketa 03:00 CESTan aplikatzen da (= 01:00 UTC)
    const Tartea martxoa[] = {t(2, 30, 5, 0)};
    Ordutegia m = ordutegi_bat(true, 1, martxoa);
    int64_t atzo_m = MARTXOA_29_S - EGUNA_S + 12 * 3600;
    EGIAZTATU(ordutegia_ebaluatu(m, 1774745999, atzo_m) == Ekintza::EZER_EZ);
    EGIAZTATU(ordutegia_ebaluatu(m, 1774746000, atzo_m) == Ekintza::PIZTU);

    // Urria: 02:30eko aldaketa behin bakarrik, 02:30 CESTan (= 00:30 UTC)
    const Tartea urria[] = {t(2, 30, 5, 0)};
    Ordutegia u = ordutegi_bat(true, 1, urria);
    int64_t atzo_u = URRIA_25_S - EGUNA_S + 12 * 3600;
    int64_t aldaketa_u = URRIA_25_S + 30 * 60;                        // 02:30 CEST
    EGIAZTATU(ordutegia_ebaluatu(u, aldaketa_u - 1, atzo_u) == Ekintza::EZER_EZ);
    EGIAZTATU(ordutegia_ebaluatu(u, aldaketa_u, atzo_u) == Ekintza::PIZTU);
    // Bigarren pasaldian (02:30 CET = 01:30 UTC), aldaketa eginda: ez da errepikatzen
    EGIAZTATU(ordutegia_ebaluatu(u, URRIA_25_S + 90 * 60, aldaketa_u) == Ekintza::EZER_EZ);
    // Eskuzko agindua 02:40 CETan (01:40 UTC); 02:50 CETan EZER_EZ
    EGIAZTATU(ordutegia_ebaluatu(u, URRIA_25_S + 110 * 60, URRIA_25_S + 100 * 60) == Ekintza::EZER_EZ);
    // Berrabiaraztea 02:45 CETan aldaketa eginda → EZER_EZ
    EGIAZTATU(ordutegia_ebaluatu(u, URRIA_25_S + 105 * 60, aldaketa_u) == Ekintza::EZER_EZ);
    // Itzalita 02:20 CESTtik 02:40 CETra: itzultzean aldaketa behin
    EGIAZTATU(ordutegia_ebaluatu(u, URRIA_25_S + 100 * 60, URRIA_25_S + 20 * 60) == Ekintza::PIZTU);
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

int main() {
    ordua_probak();
    lokala_utcra_probak();
    ebaluazio_probak();
    baliozkotasun_probak();
    printf("ordutegia_proba: ondo\n");
    return 0;
}
