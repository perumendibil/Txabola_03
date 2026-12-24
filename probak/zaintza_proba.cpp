// zaintza_proba.cpp — src/logika/zaintza.cpp-ren proba, ordenagailuan (plakarik gabe).
//
// Konpilatu eta exekutatu (Txabola_03/ karpetatik):
//   C:\mingw64\bin\g++.exe -std=c++17 -Wall -Wextra -Werror -I src src/logika/zaintza.cpp src/logika/ordutegia.cpp src/logika/eguzkia.cpp probak/zaintza_proba.cpp -o probak/zaintza_proba.exe
//   probak/zaintza_proba.exe
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

#include "logika/zaintza.h"

static void egiaztatu_(bool ondo, const char* testua, int lerroa) {
    if (!ondo) {
        printf("HUTSEGITEA, %d. lerroa: %s\n", lerroa, testua);
        exit(1);
    }
}
#define EGIAZTATU(adierazpena) egiaztatu_((adierazpena), #adierazpena, __LINE__)

constexpr uint32_t MIN_MS = 60u * 1000u;

static void eten_probak() {
    // 29 s-ko wifi-etena: eten_laburrak bakarrik
    Konexioa k = {};
    KonexioErabakia e = konexioa_eguneratu(&k, 1000, true, true, true);
    EGIAZTATU(!e.saiatu && !e.berrabiarazi && e.etenaldia_s == 0);
    konexioa_eguneratu(&k, 2000, false, true, false);
    e = konexioa_eguneratu(&k, 2000 + 29999, true, true, true);
    EGIAZTATU(e.etenaldia_s == 0 && k.eten_laburrak == 1);

    // 30 s ezin da «laburra» izan; 31 s → gertaera
    konexioa_eguneratu(&k, 100000, false, true, false);
    e = konexioa_eguneratu(&k, 100000 + 31000, true, true, true);
    EGIAZTATU(e.etenaldia_s == 31 && e.amaitutako_etena == GertaeraMota::WIFI_ETENA && k.eten_laburrak == 1);

    // MQTT etena (wifia dagoela): 45 s → MQTT_ETENA
    konexioa_eguneratu(&k, 200000, true, true, false);
    e = konexioa_eguneratu(&k, 245000, true, true, true);
    EGIAZTATU(e.etenaldia_s == 45 && e.amaitutako_etena == GertaeraMota::MQTT_ETENA && !e.mqtt_etena_hasi_da);
    // Hasieran bakarrik esaten da, behin (arrazoia orduan irakurtzen da)
    EGIAZTATU(konexioa_eguneratu(&k, 250000, true, true, false).mqtt_etena_hasi_da);
    EGIAZTATU(!konexioa_eguneratu(&k, 250005, true, true, false).mqtt_etena_hasi_da);
    konexioa_eguneratu(&k, 251000, true, true, true);
    k.eten_laburrak = 1;

    // MQTT etena zabalik wifia galtzen bada: MQTT etena ixten da, wifi-etena hasten da (ez da bi aldiz kontatzen)
    konexioa_eguneratu(&k, 300000, true, true, false);
    e = konexioa_eguneratu(&k, 350000, false, true, false);
    EGIAZTATU(e.etenaldia_s == 50 && e.amaitutako_etena == GertaeraMota::MQTT_ETENA);
    e = konexioa_eguneratu(&k, 400000, true, true, true);
    EGIAZTATU(e.etenaldia_s == 50 && e.amaitutako_etena == GertaeraMota::WIFI_ETENA);

    // Abiaraztean MQTT konektatzeko behar den denbora ez da etena
    Konexioa b = {};
    konexioa_eguneratu(&b, 0, false, false, false);
    konexioa_eguneratu(&b, 3000, true, false, false);
    konexioa_eguneratu(&b, 9000, true, true, true);
    EGIAZTATU(b.eten_laburrak == 0);
}

static void saiakera_probak() {
    constexpr uint32_t TARTEA = KONEXIO_SAIAKERA_TARTE_MS;
    // Wifirik ez: lehen deian berehala (WiFi.begin), gero tarte bakoitzean
    Konexioa k = {};
    EGIAZTATU(konexioa_eguneratu(&k, 0, false, false, false).saiatu);
    EGIAZTATU(!konexioa_eguneratu(&k, TARTEA - 1, false, false, false).saiatu);
    EGIAZTATU(konexioa_eguneratu(&k, TARTEA, false, false, false).saiatu);

    // Wifia ordurik gabe: MQTT ez da saiatzen 30 000 ms arte, gero tarte bakoitzean
    Konexioa s = {};
    EGIAZTATU(!konexioa_eguneratu(&s, 0, true, false, false).saiatu);
    EGIAZTATU(!konexioa_eguneratu(&s, 29999, true, false, false).saiatu);
    EGIAZTATU(konexioa_eguneratu(&s, 30000, true, false, false).saiatu);
    EGIAZTATU(!konexioa_eguneratu(&s, 30000 + TARTEA - 1, true, false, false).saiatu);
    EGIAZTATU(konexioa_eguneratu(&s, 30000 + TARTEA, true, false, false).saiatu);

    // Orduarekin: berehala; orduak 15 s-ra iristen badira, orduak iristean berehala
    Konexioa o = {};
    EGIAZTATU(konexioa_eguneratu(&o, 0, true, true, false).saiatu);
    Konexioa a = {};
    EGIAZTATU(!konexioa_eguneratu(&a, 0, true, false, false).saiatu);
    EGIAZTATU(konexioa_eguneratu(&a, 15000, true, true, false).saiatu);

    // millis() buelta ematen duenean
    Konexioa m = {};
    uint32_t t = UINT32_MAX - TARTEA / 2;
    EGIAZTATU(konexioa_eguneratu(&m, t, true, true, false).saiatu);
    EGIAZTATU(!konexioa_eguneratu(&m, t + TARTEA - 1, true, true, false).saiatu);
    EGIAZTATU(konexioa_eguneratu(&m, t + TARTEA, true, true, false).saiatu);

    // Wifia itzultzean berehala (tartea itxaron gabe)
    Konexioa w = {};
    konexioa_eguneratu(&w, 0, true, true, true);
    konexioa_eguneratu(&w, 10000, false, true, false);
    EGIAZTATU(konexioa_eguneratu(&w, 10000 + TARTEA / 2, true, true, false).saiatu);

    // MQTT konektatuta: ez da saiatzen
    EGIAZTATU(!konexioa_eguneratu(&w, 21000, true, true, true).saiatu);
}

static void berrabiarazte_probak() {
    const uint32_t MIN30 = 30u * MIN_MS;
    EGIAZTATU(berrabiarazteko_muga_ms(0) == MIN30);
    EGIAZTATU(berrabiarazteko_muga_ms(1) == 2 * MIN30);
    EGIAZTATU(berrabiarazteko_muga_ms(2) == 4 * MIN30);
    EGIAZTATU(berrabiarazteko_muga_ms(3) == 8 * MIN30);
    EGIAZTATU(berrabiarazteko_muga_ms(4) == 8 * MIN30);
    EGIAZTATU(berrabiarazteko_muga_ms(255) == 8 * MIN30);

    // MQTT gabe 30 min → berrabiarazi; kontagailua 1 bada, 60 min
    Konexioa k = {};
    konexioa_eguneratu(&k, 0, false, false, false);
    EGIAZTATU(!konexioa_eguneratu(&k, MIN30 - 1, false, false, false).berrabiarazi);
    EGIAZTATU(konexioa_eguneratu(&k, MIN30, false, false, false).berrabiarazi);
    Konexioa b = {};
    b.segidako_berrabiarazteak = 1;
    konexioa_eguneratu(&b, 0, false, false, false);
    EGIAZTATU(!konexioa_eguneratu(&b, MIN30, false, false, false).berrabiarazi);
    EGIAZTATU(konexioa_eguneratu(&b, 2 * MIN30, false, false, false).berrabiarazi);

    // MQTT konektatzean kontagailua 0ra itzultzen da, eta denbora MQTT galtzen den unetik hasten da
    EGIAZTATU(!konexioa_eguneratu(&b, 3 * MIN30, true, true, true).berrabiarazi);
    EGIAZTATU(b.segidako_berrabiarazteak == 0);
    konexioa_eguneratu(&b, 4 * MIN30, true, true, false);
    EGIAZTATU(!konexioa_eguneratu(&b, 4 * MIN30 + MIN30 - 1, true, true, false).berrabiarazi);
    EGIAZTATU(konexioa_eguneratu(&b, 5 * MIN30, true, true, false).berrabiarazi);
}

static Gertaera gertaera(int64_t ordua_s, uint32_t abiaraztea, uint32_t piztuta_s) {
    return Gertaera{ordua_s, abiaraztea, piztuta_s, GertaeraMota::ABIARAZTEA, 1, 0, 0};
}

static void erregistro_probak() {
    // Eraztuna: 31 gertaera → 30 geratzen dira, bigarrena zaharrena
    Erregistroa e = {};
    for (int64_t i = 1; i <= 31; i++) { erregistroa_gehitu(&e, gertaera(i, 1, 0)); }
    EGIAZTATU(e.kopurua == ERREGISTRO_LUZERA);
    EGIAZTATU(e.gertaerak[e.hasiera].ordua_s == 2);
    EGIAZTATU(e.gertaerak[(e.hasiera + ERREGISTRO_LUZERA - 1) % ERREGISTRO_LUZERA].ordua_s == 31);

    // Orduak zuzentzea: 3. abiaraztekoak bakarrik, ordurik gabeak bakarrik
    Erregistroa z = {};
    erregistroa_gehitu(&z, gertaera(-1, 2, 0));       // beste abiarazte bat: ez
    erregistroa_gehitu(&z, gertaera(-1, 3, 0));       // abiaraztean
    erregistroa_gehitu(&z, gertaera(-1, 3, 10));      // 10 s geroago
    erregistroa_gehitu(&z, gertaera(5000, 3, 12));    // ordua zuen: ez
    EGIAZTATU(erregistroa_orduak_zuzendu(&z, 3, 1000, 20) == 2);
    EGIAZTATU(z.gertaerak[0].ordua_s == -1);
    EGIAZTATU(z.gertaerak[1].ordua_s == 980);
    EGIAZTATU(z.gertaerak[2].ordua_s == 990);
    EGIAZTATU(z.gertaerak[3].ordua_s == 5000);
    EGIAZTATU(erregistroa_orduak_zuzendu(&z, 3, 1000, 20) == 0);   // bigarren aldiz ez dago ezer
    EGIAZTATU(erregistroa_orduak_zuzendu(&z, 2, -1, 20) == 0);      // ordurik gabe ez dago zer zuzendu
}

static Gertaera etena(GertaeraMota mota, uint32_t abiaraztea, uint32_t piztuta_s, int16_t arrazoia, uint32_t iraupena_s) {
    return Gertaera{-1, abiaraztea, piztuta_s, mota, 1, arrazoia, iraupena_s};
}

static void eten_talde_probak() {
    const GertaeraMota W = GertaeraMota::WIFI_ETENA, M = GertaeraMota::MQTT_ETENA;
    Erregistroa e = {};
    erregistroa_gehitu(&e, etena(M, 1, 1000, -4, 40));
    erregistroa_gehitu(&e, etena(W, 1, 2000, 201, 60));
    erregistroa_gehitu(&e, gertaera(-1, 1, 2500));               // tarteko beste gertaera batek ez du taldea eteten
    erregistroa_gehitu(&e, etena(M, 1, 3000, -4, 35));           // lehenengoarekin
    EGIAZTATU(e.kopurua == 3 && e.gertaerak[0].kopurua == 2 && e.gertaerak[0].iraupena_s == 75);
    EGIAZTATU(e.gertaerak[0].piztuta_s == 1000);                 // lehenengoaren unea: ordena ez da aldatzen
    erregistroa_gehitu(&e, etena(M, 1, 3100, -3, 35));           // beste arrazoi bat: aparte
    EGIAZTATU(e.kopurua == 4);
    erregistroa_gehitu(&e, etena(M, 1, 1000 + ETEN_TALDE_S - 1, -4, 30));
    EGIAZTATU(e.kopurua == 4 && e.gertaerak[0].kopurua == 3);
    erregistroa_gehitu(&e, etena(M, 1, 1000 + ETEN_TALDE_S, -4, 30));   // leihotik kanpo: talde berria
    EGIAZTATU(e.kopurua == 5 && e.gertaerak[4].kopurua == 1);
    erregistroa_gehitu(&e, etena(M, 2, 10, -4, 30));             // berrabiarazi ondoren: piztuta_s ezin da konparatu
    EGIAZTATU(e.kopurua == 6);
    // Kontagailuak ez du buelta ematen
    e.gertaerak[5].kopurua = UINT8_MAX;
    erregistroa_gehitu(&e, etena(M, 2, 20, -4, 30));
    EGIAZTATU(e.kopurua == 6 && e.gertaerak[5].kopurua == UINT8_MAX && e.gertaerak[5].iraupena_s == 60);
    // Eraztuna beteta eta buelta emanda ere aurkitzen du
    Erregistroa b = {};
    for (uint32_t i = 0; i < ERREGISTRO_LUZERA + 5u; i++) { erregistroa_gehitu(&b, gertaera(-1, 1, i)); }
    erregistroa_gehitu(&b, etena(W, 1, 100, 201, 30));
    erregistroa_gehitu(&b, etena(W, 1, 200, 201, 30));
    EGIAZTATU(b.gertaerak[(b.hasiera + ERREGISTRO_LUZERA - 1) % ERREGISTRO_LUZERA].kopurua == 2);
}

static void abisu_probak() {
    // 2026-12-17 12:00 UTC = 1797508800 (ordu lokalean ere 17a); 24 ordu geroago, hurrengo eguna
    const int64_t gaur_s = 1797508800;
    AbisuKontua a = {};
    for (int i = 1; i <= 20; i++) { EGIAZTATU(abisua_onartu(&a, gaur_s + i)); }
    EGIAZTATU(!abisua_onartu(&a, gaur_s + 21));                 // 21. abisua
    EGIAZTATU(abisua_onartu(&a, gaur_s + 86400));               // hurrengo egunean
    // Ordurik gabe ere ez da mugarik gabe onartzen
    AbisuKontua o = {};
    for (int i = 0; i < 20; i++) { EGIAZTATU(abisua_onartu(&o, -1)); }
    EGIAZTATU(!abisua_onartu(&o, -1));
    // Ordurik gabeko abisuek uneko egunaren kontuan jarraitzen dute: ordurik gabe abiarazten den
    // berrabiarazte-begizta batek ez du eguneko muga zeroratzen (Codex, 4-5 urratsak)
    AbisuKontua b = {};
    for (int i = 0; i < 10; i++) { EGIAZTATU(abisua_onartu(&b, gaur_s)); }
    for (int i = 0; i < 10; i++) { EGIAZTATU(abisua_onartu(&b, -1)); }
    EGIAZTATU(!abisua_onartu(&b, -1));
    EGIAZTATU(!abisua_onartu(&b, gaur_s + 60));
}

static void latido_probak() {
    // MQTT gabe ez da bidaltzen, lehena izan arren
    EGIAZTATU(!latidoa_behar_da(0, 0, false, false));
    EGIAZTATU(!latidoa_behar_da(LATIDO_TARTEA_MS * 2, 0, true, false));
    // Lehena MQTT-rekin: berehala
    EGIAZTATU(latidoa_behar_da(1000, 0, false, true));
    // Tartea: 299 999 ms ez, 300 000 ms bai
    EGIAZTATU(!latidoa_behar_da(299999, 0, true, true));
    EGIAZTATU(latidoa_behar_da(300000, 0, true, true));
    // millis() buelta ematen duenean (2^32 = 4 294 967 296). Planeko zenbakiek (4 294 900 000 -> 200 000)
    // 267 296 ms ematen dute, 300 000 baino gutxiago: false. Hurrengoak 367 296 ms: true.
    EGIAZTATU(!latidoa_behar_da(200000, 4294900000u, true, true));
    EGIAZTATU(latidoa_behar_da(200000, 4294800000u, true, true));
}

int main() {
    eten_probak();
    saiakera_probak();
    berrabiarazte_probak();
    erregistro_probak();
    eten_talde_probak();
    abisu_probak();
    latido_probak();
    printf("zaintza_proba: ondo\n");
    return 0;
}
