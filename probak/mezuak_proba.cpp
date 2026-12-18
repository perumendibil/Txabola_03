// mezuak_proba.cpp — src/logika/mezuak.cpp-ren proba, ordenagailuan (plakarik gabe).
// probak/datuak/ fitxategiak irakurtzen ditu: Txabola_03/ karpetatik exekutatu behar da.
//
// Konpilatu eta exekutatu (Txabola_03/ karpetatik):
//   C:\mingw64\bin\g++.exe -std=c++17 -Wall -Wextra -Werror -I src src/logika/mezuak.cpp src/logika/zaintza.cpp src/logika/ordutegia.cpp probak/mezuak_proba.cpp -o probak/mezuak_proba.exe
//   probak/mezuak_proba.exe
#include <inttypes.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "logika/mezuak.h"

static void egiaztatu_(bool ondo, const char* testua, int lerroa) {
    if (!ondo) {
        printf("HUTSEGITEA, %d. lerroa: %s\n", lerroa, testua);
        exit(1);
    }
}
#define EGIAZTATU(adierazpena) egiaztatu_((adierazpena), #adierazpena, __LINE__)

constexpr size_t FITXATEGI_MAX_BYTE = 8192;
constexpr int64_t ORAIN_S = 1797500000;

static size_t fitxategia_irakurri(const char* bidea, char* bufferra) {
    FILE* f = fopen(bidea, "rb");
    if (f == nullptr) {
        printf("Ez dut aurkitzen %s. Exekutatu Txabola_03/ karpetatik.\n", bidea);
        exit(1);
    }
    size_t n = fread(bufferra, 1, FITXATEGI_MAX_BYTE - 1, f);
    fclose(f);
    bufferra[n] = '\0';
    return n;
}

static Tartea t(int piztu_ordua, int piztu_min, int itzali_ordua, int itzali_min) {
    return Tartea{static_cast<uint16_t>(piztu_ordua * 60 + piztu_min), static_cast<uint16_t>(itzali_ordua * 60 + itzali_min)};
}

// Kontratuko adibidea: probak/datuak/egoera.json
static EgoeraDatuak adibideko_egoera() {
    EgoeraDatuak d = {};
    d.releak = RELEAK;
    d.rele_kopurua = RELE_KOPURUA;
    d.sentsoreak = SENTSOREAK;
    d.sentsore_kopurua = SENTSORE_KOPURUA;
    d.piztuta[0] = true;
    d.ordutegiak[0].gaituta = true;
    d.ordutegiak[0].kopurua = 2;
    d.ordutegiak[0].tarteak[0] = t(7, 0, 9, 0);
    d.ordutegiak[0].tarteak[1] = t(18, 0, 21, 30);
    d.piztuta[1] = false;
    d.ordutegiak[1].gaituta = false;
    d.ordutegiak[1].kopurua = 1;
    d.ordutegiak[1].tarteak[0] = t(22, 0, 6, 0);
    d.balioak[0] = -78.0f;
    d.ordua_s = 1797500000;
    d.ntp_s = 1797496400;
    d.piztuta_s = 86400;
    d.eten_laburrak = 2;
    d.biltegi_errorea = false;
    return d;
}

static void egoera_probak() {
    static char fitxategia[FITXATEGI_MAX_BYTE];
    static char bufferra[MEZU_MAX_BYTE];
    size_t n_fitxategia = fitxategia_irakurri("probak/datuak/egoera.json", fitxategia);
    EgoeraDatuak d = adibideko_egoera();

    size_t n = egoera_json_idatzi(bufferra, sizeof(bufferra), d);
    EGIAZTATU(n == n_fitxategia);
    EGIAZTATU(strcmp(bufferra, fitxategia) == 0);

    // Bufferra justu: n + 1 (amaierako '\0'-rekin) sartzen da; byte bat gutxiago → 0
    char justu[MEZU_MAX_BYTE];
    EGIAZTATU(egoera_json_idatzi(justu, n + 1, d) == n);
    EGIAZTATU(egoera_json_idatzi(justu, n, d) == 0);
    EGIAZTATU(egoera_json_idatzi(justu, 0, d) == 0);
    EGIAZTATU(egoera_json_idatzi(nullptr, 100, d) == 0);

    // Ordurik ez: -1 → null (ordua eta ntp)
    d.ordua_s = -1;
    d.ntp_s = -1;
    EGIAZTATU(egoera_json_idatzi(bufferra, sizeof(bufferra), d) > 0);
    EGIAZTATU(strstr(bufferra, "\"ordua_s\":null,\"ntp_s\":null,") != nullptr);

    // Sentsorea: NaN, infinitua eta 10 karaktere baino luzeagoa → null
    d = adibideko_egoera();
    d.balioak[0] = NAN;
    EGIAZTATU(egoera_json_idatzi(bufferra, sizeof(bufferra), d) > 0);
    EGIAZTATU(strstr(bufferra, "\"balioa\":null,") != nullptr);
    d.balioak[0] = INFINITY;
    EGIAZTATU(egoera_json_idatzi(bufferra, sizeof(bufferra), d) > 0);
    EGIAZTATU(strstr(bufferra, "\"balioa\":null,") != nullptr);
    d.balioak[0] = 1.0e20f;
    EGIAZTATU(egoera_json_idatzi(bufferra, sizeof(bufferra), d) > 0);
    EGIAZTATU(strstr(bufferra, "\"balioa\":null,") != nullptr);

    // Taulak mugak baino handiagoak → datu okerrak, ez da ezer idazten
    d = adibideko_egoera();
    d.rele_kopurua = RELE_MAX + 1;
    EGIAZTATU(egoera_json_idatzi(bufferra, sizeof(bufferra), d) == 0);
}

static void egoera_kasu_txarra_proba() {
    static char ids[RELE_MAX][RELE_ID_MAX_BYTE + 1];
    static char izenak[RELE_MAX][IZEN_MAX_BYTE + 1];
    static ReleDeskribapena releak[RELE_MAX];
    static char sids[SENTSORE_MAX][RELE_ID_MAX_BYTE + 1];
    static char sizenak[SENTSORE_MAX][IZEN_MAX_BYTE + 1];
    static char unitateak[SENTSORE_MAX][UNITATE_MAX_BYTE + 1];
    static SentsoreDeskribapena sentsoreak[SENTSORE_MAX];
    for (uint8_t k = 0; k < RELE_MAX; k++) {
        memset(ids[k], 'a', RELE_ID_MAX_BYTE);
        memset(izenak[k], 'N', IZEN_MAX_BYTE);
        releak[k] = ReleDeskribapena{ids[k], izenak[k], 2, true};
        memset(sids[k], 'b', RELE_ID_MAX_BYTE);
        memset(sizenak[k], 'S', IZEN_MAX_BYTE);
        memset(unitateak[k], 'u', UNITATE_MAX_BYTE);
        sentsoreak[k] = SentsoreDeskribapena{sids[k], sizenak[k], unitateak[k], 3};
    }
    EgoeraDatuak d = {};
    d.releak = releak;
    d.rele_kopurua = RELE_MAX;
    d.sentsoreak = sentsoreak;
    d.sentsore_kopurua = SENTSORE_MAX;
    for (uint8_t k = 0; k < RELE_MAX; k++) {
        d.piztuta[k] = false;   // «false» luzeena da
        d.ordutegiak[k].gaituta = false;
        d.ordutegiak[k].kopurua = ORDUTEGI_TARTE_MAX;
        for (uint8_t j = 0; j < ORDUTEGI_TARTE_MAX; j++) { d.ordutegiak[k].tarteak[j] = t(23, 59, 23, 59); }
        d.balioak[k] = -12345.678f;   // 10 karaktere: «-12345.678»
    }
    d.ordua_s = INT64_MAX;
    d.ntp_s = INT64_MAX;
    d.piztuta_s = UINT32_MAX;
    d.eten_laburrak = UINT16_MAX;
    d.biltegi_errorea = true;
    static char bufferra[MEZU_MAX_BYTE];
    size_t n = egoera_json_idatzi(bufferra, sizeof(bufferra), d);
    printf("kasu txarra, egoera: %zu byte (MEZU_MAX_BYTE = %zu)\n", n, MEZU_MAX_BYTE);
    EGIAZTATU(n > 0 && n <= MEZU_MAX_BYTE);
    EGIAZTATU(strstr(bufferra, "\"balioa\":-12345.678,") != nullptr);   // null izan gabe sartu da
}

static Gertaera gertaera(int64_t ordua_s, uint32_t abiaraztea, uint32_t piztuta_s, GertaeraMota mota, int16_t xehetasuna,
                         uint32_t iraupena_s) {
    return Gertaera{ordua_s, abiaraztea, piztuta_s, mota, xehetasuna, iraupena_s};
}

static void erregistroa_probak() {
    static char fitxategia[FITXATEGI_MAX_BYTE];
    static char bufferra[MEZU_MAX_BYTE];
    size_t n_fitxategia = fitxategia_irakurri("probak/datuak/erregistroa.json", fitxategia);

    Erregistroa e = {};
    e.hasiera = ERREGISTRO_LUZERA - 3;   // eraztuna amaieran biltzen da: zaharrenetik berrienera idatzi behar du
    erregistroa_gehitu(&e, gertaera(1797300000, 1, 0, GertaeraMota::ABIARAZTEA, 1, 0));
    erregistroa_gehitu(&e, gertaera(1797300000, 1, 0, GertaeraMota::LEHENETSIA, 0, 0));
    erregistroa_gehitu(&e, gertaera(1797300000, 1, 0, GertaeraMota::LEHENETSIA, 1, 0));
    erregistroa_gehitu(&e, gertaera(1797300004, 1, 4, GertaeraMota::ORDUA_LORTUA, 0, 0));
    erregistroa_gehitu(&e, gertaera(1797340000, 1, 40000, GertaeraMota::MQTT_ETENA, -3, 95));
    erregistroa_gehitu(&e, gertaera(1797390000, 1, 90000, GertaeraMota::WIFI_ETENA, 201, 2400));
    erregistroa_gehitu(&e, gertaera(-1, 2, 0, GertaeraMota::ABIARAZTEA, 1, 0));
    erregistroa_gehitu(&e, gertaera(-1, 2, 0, GertaeraMota::BILTEGI_ERROREA, 0, 0));
    erregistroa_gehitu(&e, gertaera(1797482000, 3, 0, GertaeraMota::ABIARAZTEA, 6, 0));
    erregistroa_gehitu(&e, gertaera(1797482005, 3, 5, GertaeraMota::ORDUA_LORTUA, 0, 0));

    size_t n = erregistroa_json_idatzi(bufferra, sizeof(bufferra), e);
    EGIAZTATU(n == n_fitxategia);
    EGIAZTATU(strcmp(bufferra, fitxategia) == 0);

    char justu[MEZU_MAX_BYTE];
    EGIAZTATU(erregistroa_json_idatzi(justu, n + 1, e) == n);
    EGIAZTATU(erregistroa_json_idatzi(justu, n, e) == 0);

    // Hutsik
    Erregistroa hutsa = {};
    EGIAZTATU(erregistroa_json_idatzi(bufferra, sizeof(bufferra), hutsa) > 0);
    EGIAZTATU(strcmp(bufferra, "{\"bertsioa\":1,\"gertaerak\":[]}") == 0);

    // Kasu txarra: 30 gertaera, zenbaki guztiak maximoan
    Erregistroa gehiena = {};
    for (uint8_t k = 0; k < ERREGISTRO_LUZERA; k++) {
        erregistroa_gehitu(&gehiena, gertaera(INT64_MAX, UINT32_MAX, UINT32_MAX, GertaeraMota::BILTEGI_ERROREA, INT16_MIN, UINT32_MAX));
    }
    static char handia[MEZU_MAX_BYTE];
    size_t n_handia = erregistroa_json_idatzi(handia, sizeof(handia), gehiena);
    printf("kasu txarra, erregistroa: %zu byte (MEZU_MAX_BYTE = %zu)\n", n_handia, MEZU_MAX_BYTE);
    EGIAZTATU(n_handia > 0 && n_handia <= MEZU_MAX_BYTE);
}

static void erantzuna_probak() {
    static char fitxategia[FITXATEGI_MAX_BYTE];
    char bufferra[MEZU_MAX_BYTE];
    size_t n_fitxategia = fitxategia_irakurri("probak/datuak/erantzuna.json", fitxategia);
    size_t n = erantzuna_json_idatzi(bufferra, sizeof(bufferra), "txabola/agindua/pastor/egoera", AginduErrorea::ZAHARREGIA);
    EGIAZTATU(n == n_fitxategia && strcmp(bufferra, fitxategia) == 0);

    // Kode guztiak
    erantzuna_json_idatzi(bufferra, sizeof(bufferra), "a", AginduErrorea::GAI_EZEZAGUNA);
    EGIAZTATU(strstr(bufferra, "\"errorea\":\"gai_ezezaguna\"}") != nullptr);
    erantzuna_json_idatzi(bufferra, sizeof(bufferra), "a", AginduErrorea::RELE_EZEZAGUNA);
    EGIAZTATU(strstr(bufferra, "\"errorea\":\"rele_ezezaguna\"}") != nullptr);
    erantzuna_json_idatzi(bufferra, sizeof(bufferra), "a", AginduErrorea::EDUKI_OKERRA);
    EGIAZTATU(strstr(bufferra, "\"errorea\":\"eduki_okerra\"}") != nullptr);
    erantzuna_json_idatzi(bufferra, sizeof(bufferra), "a", AginduErrorea::ORDUTEGI_OKERRA);
    EGIAZTATU(strstr(bufferra, "\"errorea\":\"ordutegi_okerra\"}") != nullptr);

    // Kanpoko gaia seguru ez bada → "gaia":null
    char luzea[GAI_MAX_BYTE + 2];
    memset(luzea, 'a', GAI_MAX_BYTE + 1);
    luzea[GAI_MAX_BYTE + 1] = '\0';
    EGIAZTATU(erantzuna_json_idatzi(bufferra, sizeof(bufferra), luzea, AginduErrorea::GAI_EZEZAGUNA) > 0);
    EGIAZTATU(strstr(bufferra, "\"gaia\":null,") != nullptr);
    luzea[GAI_MAX_BYTE] = '\0';                                      // GAI_MAX_BYTE zehazki: sartzen da
    erantzuna_json_idatzi(bufferra, sizeof(bufferra), luzea, AginduErrorea::GAI_EZEZAGUNA);
    EGIAZTATU(strstr(bufferra, "\"gaia\":\"aaaa") != nullptr);
    erantzuna_json_idatzi(bufferra, sizeof(bufferra), "a\"b", AginduErrorea::GAI_EZEZAGUNA);
    EGIAZTATU(strstr(bufferra, "\"gaia\":null,") != nullptr);
    erantzuna_json_idatzi(bufferra, sizeof(bufferra), "a\\b", AginduErrorea::GAI_EZEZAGUNA);
    EGIAZTATU(strstr(bufferra, "\"gaia\":null,") != nullptr);
    erantzuna_json_idatzi(bufferra, sizeof(bufferra), "a\nb", AginduErrorea::GAI_EZEZAGUNA);
    EGIAZTATU(strstr(bufferra, "\"gaia\":null,") != nullptr);
    erantzuna_json_idatzi(bufferra, sizeof(bufferra), "a\xC3\xB1", AginduErrorea::GAI_EZEZAGUNA);   // ASCII ez
    EGIAZTATU(strstr(bufferra, "\"gaia\":null,") != nullptr);
    erantzuna_json_idatzi(bufferra, sizeof(bufferra), nullptr, AginduErrorea::GAI_EZEZAGUNA);
    EGIAZTATU(strstr(bufferra, "\"gaia\":null,") != nullptr);

    // Bufferra justu / ONDO ez da erantzuten
    EGIAZTATU(erantzuna_json_idatzi(bufferra, n + 1, "txabola/agindua/pastor/egoera", AginduErrorea::ZAHARREGIA) == n);
    EGIAZTATU(erantzuna_json_idatzi(bufferra, n, "txabola/agindua/pastor/egoera", AginduErrorea::ZAHARREGIA) == 0);
    EGIAZTATU(erantzuna_json_idatzi(bufferra, sizeof(bufferra), "a", AginduErrorea::ONDO) == 0);
}

// Edukia ez da '\0'-z amaitzen: bufferra 'X'-z beteta dago eta edukia hasieran kopiatzen da (PubSubClient bezala).
static AginduErrorea irakurri(const char* gaia, const char* edukia, int64_t orain_s, Agindua* irteera) {
    char bufferra[AGINDU_MAX_BYTE + 16];
    memset(bufferra, 'X', sizeof(bufferra));
    size_t n = strlen(edukia);
    memcpy(bufferra, edukia, n);
    return agindua_irakurri(gaia, bufferra, n, RELEAK, RELE_KOPURUA, orain_s, irteera);
}

static const char* GAIA_PASTOR_EGOERA = "txabola/agindua/pastor/egoera";
static const char* GAIA_PASTOR_ORDUTEGIA = "txabola/agindua/pastor/ordutegia";

static void aginduak_probak() {
    Agindua a = {};

    // Egoera agindua
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "1 1797500000", ORAIN_S, &a) == AginduErrorea::ONDO);
    EGIAZTATU(a.rele_indizea == 0 && a.mota == AginduMota::EGOERA && a.piztu && a.mugikor_ordua_s == 1797500000);
    EGIAZTATU(irakurri("txabola/agindua/oiloargi/egoera", "0 1797500000", ORAIN_S, &a) == AginduErrorea::ONDO);
    EGIAZTATU(a.rele_indizea == 1 && !a.piztu);

    // Fitxategiko adibidea: 4 tarte, 60 byte
    static char fitxategia[FITXATEGI_MAX_BYTE];
    fitxategia_irakurri("probak/datuak/agindua_ordutegia.txt", fitxategia);
    EGIAZTATU(strlen(fitxategia) == 60);
    EGIAZTATU(irakurri("txabola/agindua/pastor/ordutegia", fitxategia, ORAIN_S, &a) == AginduErrorea::ONDO);
    EGIAZTATU(a.mota == AginduMota::ORDUTEGIA && a.ordutegia.gaituta && a.ordutegia.kopurua == 4);
    EGIAZTATU(a.ordutegia.tarteak[0].piztu_min == 420 && a.ordutegia.tarteak[0].itzali_min == 540);
    EGIAZTATU(a.ordutegia.tarteak[3].piztu_min == 1320 && a.ordutegia.tarteak[3].itzali_min == 360);

    // 0 tarte
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "0 1797500000", ORAIN_S, &a) == AginduErrorea::ONDO);
    EGIAZTATU(!a.ordutegia.gaituta && a.ordutegia.kopurua == 0);
    // Tarte bat, 00:00 eta 23:59 mugak
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "1 1797500000 00:00-23:59", ORAIN_S, &a) == AginduErrorea::ONDO);
    EGIAZTATU(a.ordutegia.tarteak[0].piztu_min == 0 && a.ordutegia.tarteak[0].itzali_min == 1439);

    // Gaia
    EGIAZTATU(irakurri("txabola/agindua/pastor/besterik", "1 1797500000", ORAIN_S, &a) == AginduErrorea::GAI_EZEZAGUNA);
    EGIAZTATU(irakurri("besteak/agindua/pastor/egoera", "1 1797500000", ORAIN_S, &a) == AginduErrorea::GAI_EZEZAGUNA);
    EGIAZTATU(irakurri("txabola/agindua/pastor/egoera/", "1 1797500000", ORAIN_S, &a) == AginduErrorea::GAI_EZEZAGUNA);
    EGIAZTATU(irakurri("txabola/agindua/", "1 1797500000", ORAIN_S, &a) == AginduErrorea::GAI_EZEZAGUNA);
    EGIAZTATU(irakurri(nullptr, "1 1797500000", ORAIN_S, &a) == AginduErrorea::GAI_EZEZAGUNA);
    // Errele ezezaguna (baita aurrizkia bakarrik bat badator ere)
    EGIAZTATU(irakurri("txabola/agindua/ezezaguna/egoera", "1 1797500000", ORAIN_S, &a) == AginduErrorea::RELE_EZEZAGUNA);
    EGIAZTATU(irakurri("txabola/agindua/pasto/egoera", "1 1797500000", ORAIN_S, &a) == AginduErrorea::RELE_EZEZAGUNA);
    EGIAZTATU(irakurri("txabola/agindua//egoera", "1 1797500000", ORAIN_S, &a) == AginduErrorea::RELE_EZEZAGUNA);

    // Luzera: 64 byte irakurtzen da, 65 ez (EDUKI_OKERRA irakurri gabe)
    char hirurogeita_lau[AGINDU_MAX_BYTE + 2];
    snprintf(hirurogeita_lau, sizeof(hirurogeita_lau), "1 12345678901234 01:00-02:00 03:00-04:00 05:00-06:00 07:00-08:00");
    EGIAZTATU(strlen(hirurogeita_lau) == AGINDU_MAX_BYTE);
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, hirurogeita_lau, 12345678901234LL, &a) == AginduErrorea::ONDO);
    snprintf(hirurogeita_lau, sizeof(hirurogeita_lau), "1 123456789012345 01:00-02:00 03:00-04:00 05:00-06:00 07:00-08:00");
    EGIAZTATU(strlen(hirurogeita_lau) == AGINDU_MAX_BYTE + 1);
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, hirurogeita_lau, -1, &a) == AginduErrorea::EDUKI_OKERRA);
    EGIAZTATU(agindua_irakurri(GAIA_PASTOR_EGOERA, "1 1", 0, RELEAK, RELE_KOPURUA, -1, &a) == AginduErrorea::EDUKI_OKERRA);
    EGIAZTATU(agindua_irakurri(GAIA_PASTOR_EGOERA, nullptr, 3, RELEAK, RELE_KOPURUA, -1, &a) == AginduErrorea::EDUKI_OKERRA);

    // Formatu okerra → EDUKI_OKERRA
    const char* okerrak_egoera[] = {"", "1", "1 ", "2 1797500000", "+1 1797500000", " 1 1797500000", "1  1797500000", "1 1797500000 ",
                                    "1 -5", "1 +5", "1 17975a0000", "1 99999999999999999999", "11 1797500000", "1\t1797500000",
                                    "1 1797500000 07:00-09:00"};   // egoera aginduak ez du tarterik onartzen
    for (const char* edukia : okerrak_egoera) {
        EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, edukia, -1, &a) == AginduErrorea::EDUKI_OKERRA);
    }
    const char* okerrak_ordutegia[] = {"1 1797500000 07:00-09:00 ", "1 1797500000  07:00-09:00", "1 1797500000 07:00-09:00  18:00-19:00",
                                       "1 1797500000 07:00-9:00", "1 1797500000 7:00-09:00", "1 1797500000 07:00-09:0",
                                       "1 1797500000 07:00_09:00", "1 1797500000 07:0009:00", "1 1797500000 0700-0900",
                                       "1 1797500000 07:00-09:00x", "1 1797500000 +7:00-09:00", "1 1797500000 07:00-09:00,18:00-19:00",
                                       "1 1797500000 07:00-09:00 18:00"};
    for (const char* edukia : okerrak_ordutegia) {
        EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, edukia, -1, &a) == AginduErrorea::EDUKI_OKERRA);
    }
    // 99999999999999999999 gainezka egiten du; int64 maximoa (19 digitu) ondo sartzen da
    // ORDURIK_EZ = formatua ondo irakurri da (5. urratsera iritsi da) baina ordurik gabe baztertzen da
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "1 9223372036854775807", -1, &a) == AginduErrorea::ORDURIK_EZ);
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "1 9223372036854775808", -1, &a) == AginduErrorea::EDUKI_OKERRA);

    // Ordutegi okerra → ORDUTEGI_OKERRA
    const char* ordutegi_okerrak[] = {"1 1797500000 25:00-09:00", "1 1797500000 24:00-09:00", "1 1797500000 07:60-09:00",
                                      "1 1797500000 07:00-07:00", "1 1797500000 07:00-10:00 09:00-12:00",
                                      "1 1797500000 07:00-12:00 12:00-14:00", "1 1797500000 22:00-06:00 05:00-07:00"};
    for (const char* edukia : ordutegi_okerrak) {
        EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, edukia, ORAIN_S, &a) == AginduErrorea::ORDUTEGI_OKERRA);
    }
    // 5 tarte (zenbaki laburrarekin 63 byte: AGINDU_MAX_BYTE barruan)
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "1 5 01:00-02:00 03:00-04:00 05:00-06:00 07:00-08:00 09:00-10:00", 5, &a) ==
              AginduErrorea::ORDUTEGI_OKERRA);

    // Agindu zaharra / berria: ±120 s onartzen da, ±121 ez
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "1 1797499879", ORAIN_S, &a) == AginduErrorea::ZAHARREGIA);   // -121 s
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "1 1797499880", ORAIN_S, &a) == AginduErrorea::ONDO);         // -120 s
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "1 1797500120", ORAIN_S, &a) == AginduErrorea::ONDO);         // +120 s
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "1 1797500121", ORAIN_S, &a) == AginduErrorea::ZAHARREGIA);   // +121 s
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "1 5", -1, &a) == AginduErrorea::ORDURIK_EZ);                 // ordurik ez: baztertu
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "1 1797500000", -1, &a) == AginduErrorea::ORDURIK_EZ);        // orduko agindua ere bai
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "1 1797500000 07:00-09:00", -1, &a) == AginduErrorea::ORDURIK_EZ);
    {
        // erantzuna: «ordurik_ez» kodea
        char b[MEZU_MAX_BYTE];
        const size_t n = erantzuna_json_idatzi(b, sizeof(b), GAIA_PASTOR_EGOERA, AginduErrorea::ORDURIK_EZ);
        EGIAZTATU(n > 0 && strstr(b, "\"errorea\":\"ordurik_ez\"") != nullptr);
    }

    // Errorean irteera ez da ukitzen
    Agindua sentinela = {};
    sentinela.rele_indizea = 77;
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "2 1", -1, &sentinela) == AginduErrorea::EDUKI_OKERRA);
    EGIAZTATU(sentinela.rele_indizea == 77);
}

static void gordea_probak() {
    ReleGordea r = {};
    r.bertsioa = RELE_GORDEA_BERTSIOA;
    r.piztuta = true;
    r.ordutegia.gaituta = true;
    r.ordutegia.kopurua = 2;
    r.ordutegia.tarteak[0] = t(7, 0, 9, 0);
    r.ordutegia.tarteak[1] = t(22, 0, 6, 0);
    r.azken_aldaketa_s = 0x0102030405060708LL;

    uint8_t b[RELE_GORDEA_BYTE + 4];
    EGIAZTATU(rele_gordea_idatzi_bytetara(r, b, sizeof(b)) == RELE_GORDEA_BYTE);
    // little-endian: byte baxuena aurrena
    EGIAZTATU(b[0] == RELE_GORDEA_BERTSIOA && b[1] == 1 && b[2] == 1 && b[3] == 2);
    EGIAZTATU(b[4] == (420 & 0xFF) && b[5] == (420 >> 8) && b[8] == (1320 & 0xFF) && b[9] == (1320 >> 8));
    EGIAZTATU(b[12] == 0 && b[19] == 0);                         // erabili gabeko tarteak zeroan
    EGIAZTATU(b[20] == 0x08 && b[27] == 0x01);
    EGIAZTATU(rele_gordea_idatzi_bytetara(r, b, RELE_GORDEA_BYTE - 1) == 0);

    // Joan-etorria
    ReleGordea irakurria = {};
    EGIAZTATU(rele_gordea_irakurri_bytetatik(b, RELE_GORDEA_BYTE, &irakurria) == GordeEmaitza::ONDO);
    EGIAZTATU(irakurria.bertsioa == RELE_GORDEA_BERTSIOA && irakurria.piztuta && irakurria.ordutegia.gaituta);
    EGIAZTATU(irakurria.ordutegia.kopurua == 2 && irakurria.ordutegia.tarteak[1].piztu_min == 1320);
    EGIAZTATU(irakurria.ordutegia.tarteak[1].itzali_min == 360 && irakurria.azken_aldaketa_s == 0x0102030405060708LL);

    // Azken aldaketa ezezaguna eta ordutegirik gabea
    ReleGordea hutsa = {};
    hutsa.bertsioa = RELE_GORDEA_BERTSIOA;
    hutsa.azken_aldaketa_s = ALDAKETA_EZEZAGUNA;
    EGIAZTATU(rele_gordea_idatzi_bytetara(hutsa, b, sizeof(b)) == RELE_GORDEA_BYTE);
    EGIAZTATU(rele_gordea_irakurri_bytetatik(b, RELE_GORDEA_BYTE, &irakurria) == GordeEmaitza::ONDO);
    EGIAZTATU(!irakurria.piztuta && irakurria.ordutegia.kopurua == 0 && irakurria.azken_aldaketa_s == ALDAKETA_EZEZAGUNA);

    // Bertsio-zenbaki bakoitzerako erantzuna
    uint8_t ona[RELE_GORDEA_BYTE + 1];
    rele_gordea_idatzi_bytetara(r, ona, sizeof(ona));
    uint8_t kopia[RELE_GORDEA_BYTE + 1];
    ReleGordea irteera = {};

    // Luzera moztua edo handiegia → ILEGIBLEA; hutsa ere
    EGIAZTATU(rele_gordea_irakurri_bytetatik(ona, RELE_GORDEA_BYTE - 1, &irteera) == GordeEmaitza::ILEGIBLEA);
    EGIAZTATU(rele_gordea_irakurri_bytetatik(ona, RELE_GORDEA_BYTE + 1, &irteera) == GordeEmaitza::ILEGIBLEA);
    EGIAZTATU(rele_gordea_irakurri_bytetatik(ona, 0, &irteera) == GordeEmaitza::ILEGIBLEA);
    EGIAZTATU(rele_gordea_irakurri_bytetatik(nullptr, RELE_GORDEA_BYTE, &irteera) == GordeEmaitza::ILEGIBLEA);

    // Ordutegi gainjarria gordeta → ILEGIBLEA (bigarren tartea 08:00-10:00 lehenarekin: 07:00-09:00)
    memcpy(kopia, ona, sizeof(kopia));
    kopia[8] = 480 & 0xFF;
    kopia[9] = 480 >> 8;
    kopia[10] = 600 & 0xFF;
    kopia[11] = 600 >> 8;
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, RELE_GORDEA_BYTE, &irteera) == GordeEmaitza::ILEGIBLEA);

    // Tarte kopurua 5, boolearra 2 → ILEGIBLEA
    memcpy(kopia, ona, sizeof(kopia));
    kopia[3] = 5;
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, RELE_GORDEA_BYTE, &irteera) == GordeEmaitza::ILEGIBLEA);
    memcpy(kopia, ona, sizeof(kopia));
    kopia[1] = 2;
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, RELE_GORDEA_BYTE, &irteera) == GordeEmaitza::ILEGIBLEA);

    // Bertsio ezezaguna: 9 eta 0
    memcpy(kopia, ona, sizeof(kopia));
    kopia[0] = 9;
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, RELE_GORDEA_BYTE, &irteera) == GordeEmaitza::BERTSIO_EZEZAGUNA);
    kopia[0] = 0;
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, RELE_GORDEA_BYTE, &irteera) == GordeEmaitza::BERTSIO_EZEZAGUNA);
    // Bertsio ezezaguna luzera arraroarekin ere: bertsioa lehenengo begiratzen da
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, 3, &irteera) == GordeEmaitza::BERTSIO_EZEZAGUNA);

    // PENDIENTE: MIGRATUTA — v2 existitzen denean, probak/datuak/-eko v1 erregistro batekin (gaur ez dago bertsio zaharrik).
}

static void kodeak_probak() {
    EGIAZTATU(strcmp(gertaera_mota_testua(GertaeraMota::ABIARAZTEA), "abiaraztea") == 0);
    EGIAZTATU(strcmp(gertaera_mota_testua(GertaeraMota::BILTEGI_ERROREA), "biltegi_errorea") == 0);
    EGIAZTATU(strcmp(abiarazte_motiboa_testua(0), "ezezaguna") == 0);
    EGIAZTATU(strcmp(abiarazte_motiboa_testua(1), "argia") == 0);
    EGIAZTATU(strcmp(abiarazte_motiboa_testua(2), "softwarea") == 0);
    EGIAZTATU(strcmp(abiarazte_motiboa_testua(3), "panikoa") == 0);
    EGIAZTATU(strcmp(abiarazte_motiboa_testua(4), "watchdog") == 0);
    EGIAZTATU(strcmp(abiarazte_motiboa_testua(5), "tentsio_baxua") == 0);
    EGIAZTATU(strcmp(abiarazte_motiboa_testua(6), "konexiorik_ez") == 0);
    EGIAZTATU(strcmp(abiarazte_motiboa_testua(99), "ezezaguna") == 0);
}

int main() {
    egoera_probak();
    egoera_kasu_txarra_proba();
    erregistroa_probak();
    erantzuna_probak();
    aginduak_probak();
    gordea_probak();
    kodeak_probak();
    printf("mezuak_proba: ondo\n");
    return 0;
}
