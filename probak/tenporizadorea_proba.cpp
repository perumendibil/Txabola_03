// tenporizadorea_proba.cpp — src/logika/tenporizadorea.cpp-ren proba, ordenagailuan (plakarik gabe).
//
// Konpilatu eta exekutatu (Txabola_03/ karpetatik):
//   C:\mingw64\bin\g++.exe -std=c++17 -Wall -Wextra -Werror -I src src/logika/tenporizadorea.cpp src/logika/ordutegia.cpp src/logika/eguzkia.cpp probak/tenporizadorea_proba.cpp -o probak/tenporizadorea_proba.exe
//   probak/tenporizadorea_proba.exe
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

#include "logika/eguzkia.h"
#include "logika/ordutegia.h"
#include "logika/tenporizadorea.h"

static void egiaztatu_(bool ondo, const char* testua, int lerroa) {
    if (!ondo) {
        printf("HUTSEGITEA, %d. lerroa: %s\n", lerroa, testua);
        exit(1);
    }
}
#define EGIAZTATU(adierazpena) egiaztatu_((adierazpena), #adierazpena, __LINE__)

// 2026-01-15 00:00 UTC (negua, ordu lokala = UTC+1), ordutegia_proba.cpp-ren berdina.
constexpr int64_t NEGUA_EGUNA_S = 1768435200;
constexpr int64_t EGUNA_S = 86400;
constexpr Kokapena KOKAPENA = {43.3, -2.9};

// Neguko ordu lokala 2026-01-15ean; egun_aldea = 1 → bihar.
static int64_t negua(int egun_aldea, int ordua, int minutua) {
    return NEGUA_EGUNA_S + egun_aldea * EGUNA_S + (ordua * 60 + minutua) * 60 - 3600;
}

// 07:00-21:00 ordutegia (gaituta) edo desgaitua.
static Ordutegia ordutegia(bool gaituta) {
    Ordutegia o = {};
    o.gaituta = gaituta;
    o.kopurua = 1;
    o.tarteak[0] = Tartea{7 * 60, 21 * 60};
    return o;
}

static void eguneko_ordutegiarekin() {
    // «Itzali 1 h» 12:00an; ordutegiak piztuta utziko luke (azken aldaketa 07:00).
    Ordutegia o = ordutegia(true);
    bool piztuta = true;
    int64_t azken = negua(0, 7, 0);
    Tenporizadorea t = {};
    tenporizadorea_hasi(&t, &piztuta, &azken, false, negua(0, 12, 0), 3600);
    EGIAZTATU(t.aktiboa && !piztuta && azken == negua(0, 12, 0));
    EGIAZTATU(t.amaiera_s == negua(0, 13, 0));
    EGIAZTATU(tenporizadorea_ebaluatu(&t, &piztuta, &azken, true, negua(0, 12, 30)) == TenporizadoreEkintza::EZER_EZ);
    EGIAZTATU(tenporizadorea_ondoren(t, o, KOKAPENA));
    EGIAZTATU(tenporizadorea_ebaluatu(&t, &piztuta, &azken, true, negua(0, 13, 0)) == TenporizadoreEkintza::AMAITU);
    EGIAZTATU(!t.aktiboa && piztuta && azken == negua(0, 7, 0));
    // Deitzaileak ordutegia ebaluatzen du: ez du ezer aldatu behar.
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 13, 0), azken, KOKAPENA) == Ekintza::EZER_EZ);
    // Behin bakarrik: hurrengo deiak ez du ezer egiten.
    EGIAZTATU(tenporizadorea_ebaluatu(&t, &piztuta, &azken, true, negua(0, 13, 1)) == TenporizadoreEkintza::EZER_EZ);
}

static void eskuzko_agindua_errespetatzen_da() {
    // PLAN-fase2.md-ko adibidea: 07:00-21:00, eskuz piztua 22:00etan, «itzali 1 h» 23:00etan → 00:00etan piztuta.
    Ordutegia o = ordutegia(true);
    bool piztuta = true;
    int64_t azken = negua(0, 22, 0);
    Tenporizadorea t = {};
    tenporizadorea_hasi(&t, &piztuta, &azken, false, negua(0, 23, 0), 3600);
    EGIAZTATU(tenporizadorea_ondoren(t, o, KOKAPENA));
    EGIAZTATU(tenporizadorea_ebaluatu(&t, &piztuta, &azken, true, negua(1, 0, 0)) == TenporizadoreEkintza::AMAITU);
    EGIAZTATU(piztuta && azken == negua(0, 22, 0));
    EGIAZTATU(ordutegia_ebaluatu(o, negua(1, 0, 0), azken, KOKAPENA) == Ekintza::EZER_EZ);
}

static void ordutegirik_gabe() {
    Ordutegia o = ordutegia(false);
    bool piztuta = false;
    int64_t azken = ALDAKETA_EZEZAGUNA;
    Tenporizadorea t = {};
    tenporizadorea_hasi(&t, &piztuta, &azken, true, negua(0, 12, 0), 7200);
    EGIAZTATU(piztuta);
    EGIAZTATU(!tenporizadorea_ondoren(t, o, KOKAPENA));
    EGIAZTATU(tenporizadorea_ebaluatu(&t, &piztuta, &azken, false, negua(0, 14, 0)) == TenporizadoreEkintza::AMAITU);
    EGIAZTATU(!piztuta && azken == ALDAKETA_EZEZAGUNA);
}

static void ordutegiak_aldatzen_du_bitartean() {
    // «Itzali» 20:30-21:30; 21:00etan tarteak itzaltzen du → amaieran itzalita.
    Ordutegia o = ordutegia(true);
    bool piztuta = true;
    int64_t azken = negua(0, 7, 0);
    Tenporizadorea t = {};
    tenporizadorea_hasi(&t, &piztuta, &azken, false, negua(0, 20, 30), 3600);
    EGIAZTATU(!tenporizadorea_ondoren(t, o, KOKAPENA));
    EGIAZTATU(tenporizadorea_ebaluatu(&t, &piztuta, &azken, false, negua(0, 21, 30)) == TenporizadoreEkintza::AMAITU);
    EGIAZTATU(piztuta && azken == negua(0, 7, 0));   // lehen aurrekoa berrezartzen da...
    EGIAZTATU(ordutegia_ebaluatu(o, negua(0, 21, 30), azken, KOKAPENA) == Ekintza::ITZALI);   // ...eta ordutegiak itzaltzen du
}

static void tenporizadorea_gainean() {
    Ordutegia o = ordutegia(false);
    bool piztuta = true;
    int64_t azken = negua(0, 8, 0);
    Tenporizadorea t = {};
    tenporizadorea_hasi(&t, &piztuta, &azken, false, negua(0, 12, 0), 3600);
    tenporizadorea_hasi(&t, &piztuta, &azken, true, negua(0, 12, 20), 600);   // bigarrenak ordezkatzen du
    EGIAZTATU(piztuta && azken == negua(0, 12, 20) && t.amaiera_s == negua(0, 12, 30));
    EGIAZTATU(t.aurreko_piztuta && t.aurreko_aldaketa_s == negua(0, 8, 0));    // lehenengoaren «aurrekoa»
    EGIAZTATU(tenporizadorea_ondoren(t, o, KOKAPENA));
    EGIAZTATU(tenporizadorea_ebaluatu(&t, &piztuta, &azken, true, negua(0, 12, 30)) == TenporizadoreEkintza::AMAITU);
    EGIAZTATU(piztuta && azken == negua(0, 8, 0));
}

static void ordurik_gabe() {
    bool piztuta = true;
    int64_t azken = negua(0, 8, 0);
    Tenporizadorea t = {};
    tenporizadorea_hasi(&t, &piztuta, &azken, false, negua(0, 12, 0), 3600);
    // Itzali beharrekoa geratzen da itzalita ordurik izan arte (norabide segurua).
    EGIAZTATU(tenporizadorea_ebaluatu(&t, &piztuta, &azken, true, -1) == TenporizadoreEkintza::EZER_EZ);
    EGIAZTATU(t.aktiboa && !piztuta && !t.abisua_bidalita);
    // Amaiera igarota egon arren: ordua datorrenean, behin.
    EGIAZTATU(tenporizadorea_ebaluatu(&t, &piztuta, &azken, true, negua(0, 18, 0)) == TenporizadoreEkintza::AMAITU);
    EGIAZTATU(tenporizadorea_ebaluatu(&t, &piztuta, &azken, true, negua(0, 18, 1)) == TenporizadoreEkintza::EZER_EZ);
    // Inaktiboa → ezer ez.
    Tenporizadorea hutsa = {};
    EGIAZTATU(tenporizadorea_ebaluatu(&hutsa, &piztuta, &azken, true, negua(0, 18, 1)) == TenporizadoreEkintza::EZER_EZ);
}

static void aurretiazko_abisua() {
    bool piztuta = true;
    int64_t azken = negua(0, 8, 0);
    Tenporizadorea t = {};
    tenporizadorea_hasi(&t, &piztuta, &azken, false, negua(0, 12, 0), 3600);   // amaiera 13:00
    const int64_t amaiera_s = t.amaiera_s;
    // 300 s baino gehiago falta: abisurik ez.
    EGIAZTATU(tenporizadorea_ebaluatu(&t, &piztuta, &azken, true, amaiera_s - 301) == TenporizadoreEkintza::EZER_EZ);
    // Ondoren ez da pizten (ordutegia desgaitua, aurrekoa itzalita): abisurik ez.
    EGIAZTATU(tenporizadorea_ebaluatu(&t, &piztuta, &azken, false, amaiera_s - 100) == TenporizadoreEkintza::EZER_EZ);
    EGIAZTATU(!t.abisua_bidalita);
    // Behin bakarrik, 100 deiren artean.
    int abisuak = 0;
    for (int i = 0; i < 100; i++) {
        if (tenporizadorea_ebaluatu(&t, &piztuta, &azken, true, amaiera_s - 300 + i) == TenporizadoreEkintza::ABISATU_AURRETIK) { abisuak++; }
    }
    EGIAZTATU(abisuak == 1 && t.abisua_bidalita);
    // Berrabiaraztea: egitura kopiatu (NVS-tik irakurtzea bezala) eta kopiarekin jarraitu.
    Tenporizadorea berrabiarazia = t;
    EGIAZTATU(tenporizadorea_ebaluatu(&berrabiarazia, &piztuta, &azken, true, amaiera_s - 10) == TenporizadoreEkintza::EZER_EZ);
    EGIAZTATU(tenporizadorea_ebaluatu(&berrabiarazia, &piztuta, &azken, true, amaiera_s) == TenporizadoreEkintza::AMAITU);
}

static void iraupen_laburra() {
    // 120 s: lehen ebaluazioan abisua (hasieran ateratzen da).
    bool piztuta = true;
    int64_t azken = negua(0, 8, 0);
    Tenporizadorea t = {};
    tenporizadorea_hasi(&t, &piztuta, &azken, false, negua(0, 12, 0), 120);
    EGIAZTATU(tenporizadorea_ebaluatu(&t, &piztuta, &azken, true, negua(0, 12, 0)) == TenporizadoreEkintza::ABISATU_AURRETIK);
}

static void piztea_ez_da_abisatzen() {
    // «Piztu 1 h»: amaieran itzali egin daiteke, ez da inoiz «berriz piztuko».
    bool piztuta = false;
    int64_t azken = negua(0, 8, 0);
    Tenporizadorea t = {};
    tenporizadorea_hasi(&t, &piztuta, &azken, true, negua(0, 12, 0), 3600);
    for (int64_t s = t.amaiera_s - 400; s < t.amaiera_s; s++) {
        EGIAZTATU(tenporizadorea_ebaluatu(&t, &piztuta, &azken, true, s) == TenporizadoreEkintza::EZER_EZ);
    }
    EGIAZTATU(tenporizadorea_ebaluatu(&t, &piztuta, &azken, false, t.amaiera_s) == TenporizadoreEkintza::AMAITU);
}

// 2026-12-23ko repasoa: 10:00etan «itzali 1 h», 10:10ean ordutegi berria 22:00-06:00. 11:00etan piztuta (lehen, 22:00etan).
static void ordutegi_berria_tenporizadorearekin() {
    bool piztuta = true;
    int64_t azken = negua(-5, 12, 0);   // duela 5 egunetik piztuta
    Tenporizadorea t = {};
    tenporizadorea_hasi(&t, &piztuta, &azken, false, negua(0, 10, 0), 3600);
    Ordutegia gauez = ordutegia(true);
    gauez.tarteak[0] = Tartea{22 * 60, 6 * 60};
    Ordutegia o = ordutegia(false);
    ordutegi_berria_ezarri(&t, &o, &piztuta, &azken, gauez, negua(0, 10, 10), KOKAPENA);
    EGIAZTATU(o.gaituta && t.aktiboa && !piztuta && tenporizadorea_ondoren(t, o, KOKAPENA));
    EGIAZTATU(tenporizadorea_ebaluatu(&t, &piztuta, &azken, true, negua(0, 11, 0)) == TenporizadoreEkintza::AMAITU);
    EGIAZTATU(piztuta && ordutegia_ebaluatu(o, negua(0, 11, 0), azken, KOKAPENA) == Ekintza::EZER_EZ);
    EGIAZTATU(ordutegia_ebaluatu(o, negua(1, 6, 0), azken, KOKAPENA) == Ekintza::ITZALI);   // hurrengo aldaketa bai

    // Ordutegi zaharrak tenporizadorearen bitartean piztu behar zuen (22:00): berria 22:30ean gordetzeak ez du hori galtzen.
    piztuta = false;
    azken = negua(1, 6, 0);
    tenporizadorea_hasi(&t, &piztuta, &azken, false, negua(1, 21, 0), 7200);
    Ordutegia berria = gauez;
    berria.tarteak[0].piztu_min = 21 * 60 + 30;
    ordutegi_berria_ezarri(&t, &o, &piztuta, &azken, berria, negua(1, 22, 30), KOKAPENA);
    EGIAZTATU(!piztuta && t.aurreko_piztuta && t.aurreko_aldaketa_s == negua(1, 22, 30));

    // Tenporizadorerik gabe: buklea 22:00etan blokeatuta egon bada eta agindua ebaluazioa baino lehen badator, piztea ez da galtzen.
    Tenporizadorea hutsa = {};
    o = gauez;
    piztuta = false;
    azken = negua(1, 6, 0);
    ordutegi_berria_ezarri(&hutsa, &o, &piztuta, &azken, berria, negua(1, 22, 0) + 10, KOKAPENA);
    EGIAZTATU(piztuta && azken == negua(1, 22, 0) + 10 && !hutsa.aktiboa && hutsa.aurreko_aldaketa_s == 0);
    // Aldaketarik ez badago zain, egoera ez da ukitzen.
    piztuta = false;
    ordutegi_berria_ezarri(&hutsa, &o, &piztuta, &azken, gauez, negua(1, 23, 0), KOKAPENA);
    EGIAZTATU(!piztuta && azken == negua(1, 23, 0));
}

static void ahaztuta_proba() {
    Tenporizadorea t = {};
    EGIAZTATU(itzalita_ahaztuta(t, ordutegia(false), negua(0, 12, 0), KOKAPENA));   // ordutegirik gabe
    EGIAZTATU(itzalita_ahaztuta(t, ordutegia(true), negua(0, 12, 0), KOKAPENA));    // 07:00-21:00: piztuta egon beharko luke
    EGIAZTATU(!itzalita_ahaztuta(t, ordutegia(true), negua(0, 22, 0), KOKAPENA));   // ordutegiak itzalita nahi du
    EGIAZTATU(itzalita_ahaztuta(t, ordutegia(true), -1, KOKAPENA));                 // ordurik gabe: abisatu, badaezpada
    t.aktiboa = true;
    EGIAZTATU(!itzalita_ahaztuta(t, ordutegia(false), negua(0, 12, 0), KOKAPENA));  // tenporizadoreak piztuko du
}

static void utzi_proba() {
    bool piztuta = true;
    int64_t azken = negua(0, 8, 0);
    Tenporizadorea t = {};
    tenporizadorea_hasi(&t, &piztuta, &azken, false, negua(0, 12, 0), 3600);
    tenporizadorea_utzi(&t);
    EGIAZTATU(!t.aktiboa);
    EGIAZTATU(tenporizadorea_ebaluatu(&t, &piztuta, &azken, true, negua(0, 14, 0)) == TenporizadoreEkintza::EZER_EZ);
    EGIAZTATU(!piztuta);   // deitzaileak jarri behar du eskatutako egoera
}

int main() {
    eguneko_ordutegiarekin();
    eskuzko_agindua_errespetatzen_da();
    ordutegirik_gabe();
    ordutegiak_aldatzen_du_bitartean();
    tenporizadorea_gainean();
    ordurik_gabe();
    aurretiazko_abisua();
    iraupen_laburra();
    piztea_ez_da_abisatzen();
    ordutegi_berria_tenporizadorearekin();
    ahaztuta_proba();
    utzi_proba();
    printf("tenporizadorea: proba guztiak ondo\n");
    return 0;
}
