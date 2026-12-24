// mezuak_proba.cpp — src/logika/mezuak.cpp-ren proba, ordenagailuan (plakarik gabe).
// probak/datuak/ fitxategiak irakurtzen ditu: Txabola_03/ karpetatik exekutatu behar da.
//
// Konpilatu eta exekutatu (Txabola_03/ karpetatik; tenporizadorea.h egitura hutsa da, tenporizadorea.cpp ez da behar):
//   C:\mingw64\bin\g++.exe -std=c++17 -Wall -Wextra -Werror -I src src/logika/mezuak.cpp src/logika/zaintza.cpp src/logika/ordutegia.cpp src/logika/eguzkia.cpp probak/mezuak_proba.cpp -o probak/mezuak_proba.exe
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

static Tartea t(int piztu_ordua, int piztu_min, int itzali_ordua, int itzali_min, uint8_t egunak = EGUN_GUZTIAK) {
    return Tartea{static_cast<uint16_t>(piztu_ordua * 60 + piztu_min), static_cast<uint16_t>(itzali_ordua * 60 + itzali_min), egunak};
}

// Kontratuko adibidea: probak/datuak/egoera.json
static EgoeraDatuak adibideko_egoera() {
    EgoeraDatuak d = {};
    d.releak = RELEAK;
    d.rele_kopurua = RELE_KOPURUA;
    d.sentsoreak = SENTSOREAK;
    d.sentsore_kopurua = SENTSORE_KOPURUA;
    // Pastorea: tenporizadore bat «itzalita 1 ordu, gero piztuta»; franjak egunekin (L-V, S-I, egunero).
    d.piztuta[0] = false;
    d.ordutegiak[0].gaituta = true;
    d.ordutegiak[0].kopurua = 3;
    d.ordutegiak[0].tarteak[0] = t(7, 0, 9, 0, 0x1F);
    d.ordutegiak[0].tarteak[1] = t(9, 0, 11, 0, 0x60);
    d.ordutegiak[0].tarteak[2] = t(18, 0, 21, 30);
    d.gaur[0][0] = t(7, 0, 9, 0);      // ostirala: 09:00-11:00 ez da gaurkoa
    d.gaur[0][1] = t(18, 0, 21, 30);
    d.gaur_kopurua[0] = 2;
    d.tenporizadoreak[0].aktiboa = true;
    d.tenporizadoreak[0].amaiera_s = 1797503600;
    d.tenporizadoreak[0].piztuta = false;
    d.ondoren[0] = true;
    // Oilo argia: argi orduen modua.
    d.piztuta[1] = false;
    d.ordutegiak[1].gaituta = true;
    d.ordutegiak[1].mota = OrdutegiMota::ARGIA;
    d.ordutegiak[1].argi_orduak_min = 15 * 60;
    d.gaur[1][0] = t(2, 45, 8, 27);
    d.gaur_kopurua[1] = 1;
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
        releak[k] = ReleDeskribapena{ids[k], izenak[k], 2, true, false};   // abisatu_berriz_piztean=false: «false» luzeena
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
        for (uint8_t j = 0; j < GAUR_LEIHO_MAX; j++) { d.gaur[k][j] = t(23, 59, 23, 59); }
        d.gaur_kopurua[k] = GAUR_LEIHO_MAX;
        d.tenporizadoreak[k].aktiboa = true;
        d.tenporizadoreak[k].amaiera_s = INT64_MAX;
        d.tenporizadoreak[k].piztuta = false;   // «false» luzeena da
        d.ondoren[k] = false;
        d.balioak[k] = -12345.678f;   // 10 karaktere: «-12345.678»
    }
    d.ordua_s = INT64_MAX;
    d.ntp_s = INT64_MAX;
    d.piztuta_s = UINT32_MAX;
    d.eten_laburrak = UINT16_MAX;
    d.biltegi_errorea = true;
    static char bufferra[4 * MEZU_MAX_BYTE];   // MEZU_MAX_BYTE baino handiagoa: gainditzen bada, neurria ikusteko (eta gero huts egiteko)
    size_t n = egoera_json_idatzi(bufferra, sizeof(bufferra), d);
    printf("kasu txarra, egoera: %zu byte (MEZU_MAX_BYTE = %zu)\n", n, MEZU_MAX_BYTE);
    EGIAZTATU(n > 0 && n <= MEZU_MAX_BYTE);
    EGIAZTATU(strstr(bufferra, "\"balioa\":-12345.678,") != nullptr);
    EGIAZTATU(strstr(bufferra, "\"amaiera_s\":9223372036854775807,") != nullptr);   // temporizadorea sartu da   // null izan gabe sartu da
}

static Gertaera gertaera(int64_t ordua_s, uint32_t abiaraztea, uint32_t piztuta_s, GertaeraMota mota, int16_t xehetasuna,
                         uint32_t iraupena_s) {
    return Gertaera{ordua_s, abiaraztea, piztuta_s, mota, 1, xehetasuna, iraupena_s};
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
    erregistroa_gehitu(&e, gertaera(1797340000, 1, 40000, GertaeraMota::MQTT_ETENA, -3, 45));
    erregistroa_gehitu(&e, gertaera(1797341000, 1, 41000, GertaeraMota::MQTT_ETENA, -3, 50));   // aurrekoarekin biltzen da: kopurua 2, 95 s
    erregistroa_gehitu(&e, gertaera(1797390000, 1, 90000, GertaeraMota::WIFI_ETENA, 201, 2400));
    erregistroa_gehitu(&e, gertaera(-1, 2, 0, GertaeraMota::ABIARAZTEA, 1, 0));
    erregistroa_gehitu(&e, gertaera(-1, 2, 0, GertaeraMota::BILTEGI_ERROREA, 0, 0));
    erregistroa_gehitu(&e, gertaera(1797482000, 3, 0, GertaeraMota::ABIARAZTEA, 6, 0));
    erregistroa_gehitu(&e, gertaera(1797482005, 3, 5, GertaeraMota::ORDUA_LORTUA, 0, 0));
    erregistroa_gehitu(&e, gertaera(1797490000, 3, 8000, GertaeraMota::TENPORIZADOREA_HASI, 0, 3600));
    erregistroa_gehitu(&e, gertaera(1797493600, 3, 11600, GertaeraMota::TENPORIZADOREA_AMAITU, 0, 3600));
    erregistroa_gehitu(&e, gertaera(1797494000, 3, 12000, GertaeraMota::ORDUTEGIAK_PIZTU, 1, 0));
    erregistroa_gehitu(&e, gertaera(1797495000, 3, 13000, GertaeraMota::ESKUZ_ITZALI, 0, 0));

    size_t n = erregistroa_json_idatzi(bufferra, sizeof(bufferra), e);
    EGIAZTATU(n == n_fitxategia);
    EGIAZTATU(strcmp(bufferra, fitxategia) == 0);

    char justu[MEZU_MAX_BYTE];
    EGIAZTATU(erregistroa_json_idatzi(justu, n + 1, e) == n);
    EGIAZTATU(erregistroa_json_idatzi(justu, n, e) == 0);

    // Hutsik
    Erregistroa hutsa = {};
    EGIAZTATU(erregistroa_json_idatzi(bufferra, sizeof(bufferra), hutsa) > 0);
    EGIAZTATU(strcmp(bufferra, "{\"bertsioa\":2,\"gertaerak\":[]}") == 0);

    // Kasu txarra: 30 gertaera, zenbaki guztiak maximoan
    Erregistroa gehiena = {};
    for (uint8_t k = 0; k < ERREGISTRO_LUZERA; k++) {
        erregistroa_gehitu(&gehiena, gertaera(INT64_MAX, UINT32_MAX, UINT32_MAX, GertaeraMota::TENPORIZADOREA_AMAITU, INT16_MIN, UINT32_MAX));   // izen luzeena
    }
    static char handia[4 * MEZU_MAX_BYTE];   // egoeraren proban bezala: neurria ikusteko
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
    // Lehen faseko agindua («/» gabe) egun guztietarako da, FRANJAK moduan, tenporizadorerik gabe (PLAN-fase2-tareas «lo que más puede fallar» 2)
    for (uint8_t k = 0; k < 4; k++) { EGIAZTATU(a.ordutegia.tarteak[k].egunak == EGUN_GUZTIAK); }
    EGIAZTATU(a.ordutegia.mota == OrdutegiMota::FRANJAK && a.iraupena_s == 0);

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

    // Luzera: 128 byte irakurtzen da, 129 ez (EDUKI_OKERRA irakurri gabe). Denbora-zigilua zeroz betetzen da luzera lortzeko.
    char muga[AGINDU_MAX_BYTE + 2];
    const char* tarteak_egunekin = " 01:00-02:00/1111111 03:00-04:00/1111111 05:00-06:00/1111111 07:00-08:00/1111111";   // 80 byte
    for (size_t luzera = AGINDU_MAX_BYTE; luzera <= AGINDU_MAX_BYTE + 1; luzera++) {
        const size_t zeroak = luzera - 2 - 10 - strlen(tarteak_egunekin);
        snprintf(muga, sizeof(muga), "1 %.*s1797500000%s", static_cast<int>(zeroak), "000000000000000000000000000000000000000000000000",
                 tarteak_egunekin);
        EGIAZTATU(strlen(muga) == luzera);
        EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, muga, ORAIN_S, &a) ==
                  (luzera == AGINDU_MAX_BYTE ? AginduErrorea::ONDO : AginduErrorea::EDUKI_OKERRA));
    }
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
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "0 9223372036854775807", -1, &a) == AginduErrorea::ORDURIK_EZ);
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
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "0 5", -1, &a) == AginduErrorea::ORDURIK_EZ);                 // ordurik ez: itzali baztertu
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "0 1797500000", -1, &a) == AginduErrorea::ORDURIK_EZ);        // orduko agindua ere bai
    // Salbuespena (segurtasun-berrikuspena H1): ordurik gabe, iraupenik gabeko «piztu» onartzen da, edozein ordurekin
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "1 5", -1, &a) == AginduErrorea::ONDO && a.piztu && a.iraupena_s == 0);
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "1 1797500000", -1, &a) == AginduErrorea::ONDO);
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "1 1797500000 600", -1, &a) == AginduErrorea::ORDURIK_EZ);   // tenporizadoreak ordua behar du
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "1 1797400000", ORAIN_S, &a) == AginduErrorea::ZAHARREGIA);   // orduarekin, zaharra baztertu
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

static void aginduak_v2_probak() {
    Agindua a = {};
    static char fitxategia[FITXATEGI_MAX_BYTE];

    // Fitxategiko adibidea: 4 tarte egunekin, 92 byte
    fitxategia_irakurri("probak/datuak/agindua_ordutegia_v2.txt", fitxategia);
    EGIAZTATU(strlen(fitxategia) == 92);
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, fitxategia, ORAIN_S, &a) == AginduErrorea::ONDO);
    EGIAZTATU(a.mota == AginduMota::ORDUTEGIA && a.ordutegia.gaituta && a.ordutegia.kopurua == 4 && a.iraupena_s == 0);
    EGIAZTATU(a.ordutegia.mota == OrdutegiMota::FRANJAK);
    EGIAZTATU(a.ordutegia.tarteak[0].egunak == 0x1F && a.ordutegia.tarteak[1].egunak == 0x60);   // astelehena = 0. bita
    EGIAZTATU(a.ordutegia.tarteak[2].egunak == 0x1F && a.ordutegia.tarteak[3].egunak == 0x40);
    EGIAZTATU(a.ordutegia.tarteak[3].piztu_min == 1320 && a.ordutegia.tarteak[3].itzali_min == 360);

    // «/» gabe = egun guztiak; «/» batekin, 7 zifra 0/1
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "1 1797500000 07:00-09:00", ORAIN_S, &a) == AginduErrorea::ONDO);
    EGIAZTATU(a.ordutegia.tarteak[0].egunak == EGUN_GUZTIAK);
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "1 1797500000 07:00-09:00/1000000", ORAIN_S, &a) == AginduErrorea::ONDO);
    EGIAZTATU(a.ordutegia.tarteak[0].egunak == 0x01);
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "1 1797500000 07:00-09:00/0000001", ORAIN_S, &a) == AginduErrorea::ONDO);
    EGIAZTATU(a.ordutegia.tarteak[0].egunak == 0x40);
    // Egun gabeko tartea (/0000000) ez da baliozkoa → ORDUTEGI_OKERRA (ordutegia_baliozkoa-k baztertzen du)
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "1 1797500000 07:00-09:00/0000000", ORAIN_S, &a) == AginduErrorea::ORDUTEGI_OKERRA);
    // 6 edo 8 zifra, 0/1 ez den zifra, «/» hutsa → EDUKI_OKERRA
    const char* egun_okerrak[] = {"1 1797500000 07:00-09:00/1111102", "1 1797500000 07:00-09:00/111110",
                                  "1 1797500000 07:00-09:00/11111000", "1 1797500000 07:00-09:00/",
                                  "1 1797500000 07:00-09:00/11111a0", "1 1797500000 07:00-09:00/1111100/1",
                                  "1 1797500000 07:00-09:00 /1111100", "1 1797500000 07:00-09:00/1111100 18:00-19:00/11"};
    for (const char* edukia : egun_okerrak) {
        EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, edukia, ORAIN_S, &a) == AginduErrorea::EDUKI_OKERRA);
    }
    // Egunekin ere, tarteen arteko talka bera: L-V eta S-I ondo; L-V eta L-S ez
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "1 1797500000 07:00-09:00/1111100 08:00-10:00/0000011", ORAIN_S, &a) == AginduErrorea::ONDO);
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "1 1797500000 07:00-09:00/1111100 08:00-10:00/0000111", ORAIN_S, &a) ==
              AginduErrorea::ORDUTEGI_OKERRA);

    // Argi orduak
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "1 1797500000 A15:00", ORAIN_S, &a) == AginduErrorea::ONDO);
    EGIAZTATU(a.mota == AginduMota::ORDUTEGIA && a.ordutegia.gaituta && a.ordutegia.mota == OrdutegiMota::ARGIA);
    EGIAZTATU(a.ordutegia.argi_orduak_min == 900 && a.ordutegia.kopurua == 0 && a.iraupena_s == 0);
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "0 1797500000 A01:00", ORAIN_S, &a) == AginduErrorea::ONDO);
    EGIAZTATU(!a.ordutegia.gaituta && a.ordutegia.argi_orduak_min == 60);
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "1 1797500000 A20:00", ORAIN_S, &a) == AginduErrorea::ONDO);
    EGIAZTATU(a.ordutegia.argi_orduak_min == 1200);
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "1 1797500000 A00:30", ORAIN_S, &a) == AginduErrorea::ORDUTEGI_OKERRA);
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "1 1797500000 A21:00", ORAIN_S, &a) == AginduErrorea::ORDUTEGI_OKERRA);
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "1 1797500000 A20:01", ORAIN_S, &a) == AginduErrorea::ORDUTEGI_OKERRA);
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "1 1797500000 A15:60", ORAIN_S, &a) == AginduErrorea::ORDUTEGI_OKERRA);
    // Tarteekin nahastuta, bi aldiz, edo forma okerra → EDUKI_OKERRA
    const char* argi_okerrak[] = {"1 1797500000 A15:00 07:00-09:00", "1 1797500000 07:00-09:00 A15:00", "1 1797500000 A15:00 A16:00",
                                  "1 1797500000 A15:0", "1 1797500000 A1500", "1 1797500000 a15:00", "1 1797500000 A15:00 ",
                                  "1 1797500000 A5:00", "1 1797500000 A15:00x", "1 1797500000 A", "1 1797500000 A15:00/1111111"};
    for (const char* edukia : argi_okerrak) {
        EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, edukia, ORAIN_S, &a) == AginduErrorea::EDUKI_OKERRA);
    }
    // «A» egoera-aginduan ez da onartzen
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "1 1797500000 A15:00", ORAIN_S, &a) == AginduErrorea::EDUKI_OKERRA);

    // Tenporizadorea: «<0|1> <s> <iraupena_s>» egoera gaian
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "0 1797500000 3600", ORAIN_S, &a) == AginduErrorea::ONDO);
    EGIAZTATU(a.mota == AginduMota::EGOERA && !a.piztu && a.iraupena_s == 3600 && a.mugikor_ordua_s == 1797500000);
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "1 1797500000 60", ORAIN_S, &a) == AginduErrorea::ONDO && a.piztu && a.iraupena_s == 60);
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "1 1797500000 86400", ORAIN_S, &a) == AginduErrorea::ONDO && a.iraupena_s == 86400);
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "1 1797500000", ORAIN_S, &a) == AginduErrorea::ONDO && a.iraupena_s == 0);
    const char* iraupen_okerrak[] = {"0 1797500000 59", "0 1797500000 86401", "0 1797500000 0", "0 1797500000 ", "0 1797500000  3600",
                                     "0 1797500000 3600 ", "0 1797500000 36x0", "0 1797500000 -3600", "0 1797500000 +3600",
                                     "0 1797500000 3600 3600", "0 1797500000 99999999999999999999"};
    for (const char* edukia : iraupen_okerrak) {
        EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, edukia, ORAIN_S, &a) == AginduErrorea::EDUKI_OKERRA);
    }
    // Tenporizadorea ordutegi gaian ez da existitzen
    EGIAZTATU(irakurri(GAIA_PASTOR_ORDUTEGIA, "0 1797500000 3600", ORAIN_S, &a) == AginduErrorea::EDUKI_OKERRA);
    // Ordena: iraupen okerra formatuan dago (orduaren aurretik); iraupen ona baina ordurik ez → ORDURIK_EZ; zaharra → ZAHARREGIA
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "0 1797500000 3600", -1, &a) == AginduErrorea::ORDURIK_EZ);
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "0 1797400000 3600", ORAIN_S, &a) == AginduErrorea::ZAHARREGIA);
    EGIAZTATU(irakurri(GAIA_PASTOR_EGOERA, "0 1797500000 59", -1, &a) == AginduErrorea::EDUKI_OKERRA);
}

static void gordea_probak() {
    ReleGordea r = {};
    r.bertsioa = RELE_GORDEA_BERTSIOA;
    r.piztuta = true;
    r.ordutegia.gaituta = true;
    r.ordutegia.kopurua = 2;
    r.ordutegia.tarteak[0] = t(7, 0, 9, 0, 0x1F);
    r.ordutegia.tarteak[1] = t(22, 0, 6, 0, 0x40);
    r.azken_aldaketa_s = 0x0102030405060708LL;
    r.tenporizadorea.aktiboa = true;
    r.tenporizadorea.amaiera_s = 0x1112131415161718LL;
    r.tenporizadorea.piztuta = false;
    r.tenporizadorea.aurreko_piztuta = true;
    r.tenporizadorea.aurreko_aldaketa_s = 0x2122232425262728LL;
    r.tenporizadorea.abisua_bidalita = true;

    uint8_t b[RELE_GORDEA_BYTE + 4];
    EGIAZTATU(RELE_GORDEA_BERTSIOA == 2 && RELE_GORDEA_BYTE == 55);
    EGIAZTATU(rele_gordea_idatzi_bytetara(r, b, sizeof(b)) == RELE_GORDEA_BYTE);
    // little-endian: byte baxuena aurrena. Mapa: ikus mezuak.h
    EGIAZTATU(b[0] == 2 && b[1] == 1 && b[2] == 1 && b[3] == 2 && b[4] == 0 && b[5] == 0 && b[6] == 0);
    EGIAZTATU(b[7] == (420 & 0xFF) && b[8] == (420 >> 8) && b[11] == 0x1F);          // 1. tartea: piztu, itzali, egunak
    EGIAZTATU(b[12] == (1320 & 0xFF) && b[13] == (1320 >> 8) && b[16] == 0x40);      // 2. tartea
    EGIAZTATU(b[17] == 0 && b[26] == 0);                                              // erabili gabeko tarteak zeroan
    EGIAZTATU(b[27] == 0x08 && b[34] == 0x01);                                        // azken_aldaketa_s
    EGIAZTATU(b[35] == 1 && b[36] == 0 && b[37] == 1 && b[38] == 1);                  // aktiboa, piztuta, aurreko_piztuta, abisua
    EGIAZTATU(b[39] == 0x18 && b[46] == 0x11 && b[47] == 0x28 && b[54] == 0x21);      // amaiera_s, aurreko_aldaketa_s
    EGIAZTATU(rele_gordea_idatzi_bytetara(r, b, RELE_GORDEA_BYTE - 1) == 0);

    // Joan-etorria, eremuz eremu
    EGIAZTATU(rele_gordea_idatzi_bytetara(r, b, sizeof(b)) == RELE_GORDEA_BYTE);
    ReleGordea irakurria = {};
    EGIAZTATU(rele_gordea_irakurri_bytetatik(b, RELE_GORDEA_BYTE, &irakurria) == GordeEmaitza::ONDO);
    EGIAZTATU(irakurria.bertsioa == RELE_GORDEA_BERTSIOA && irakurria.piztuta && irakurria.ordutegia.gaituta);
    EGIAZTATU(irakurria.ordutegia.mota == OrdutegiMota::FRANJAK && irakurria.ordutegia.argi_orduak_min == 0);
    EGIAZTATU(irakurria.ordutegia.kopurua == 2 && irakurria.ordutegia.tarteak[1].piztu_min == 1320);
    EGIAZTATU(irakurria.ordutegia.tarteak[1].itzali_min == 360 && irakurria.azken_aldaketa_s == 0x0102030405060708LL);
    EGIAZTATU(irakurria.ordutegia.tarteak[0].egunak == 0x1F && irakurria.ordutegia.tarteak[1].egunak == 0x40);
    EGIAZTATU(irakurria.tenporizadorea.aktiboa && irakurria.tenporizadorea.amaiera_s == 0x1112131415161718LL);
    EGIAZTATU(!irakurria.tenporizadorea.piztuta && irakurria.tenporizadorea.aurreko_piztuta);
    EGIAZTATU(irakurria.tenporizadorea.aurreko_aldaketa_s == 0x2122232425262728LL && irakurria.tenporizadorea.abisua_bidalita);

    // Argi orduen modua
    ReleGordea argia = {};
    argia.bertsioa = RELE_GORDEA_BERTSIOA;
    argia.ordutegia.gaituta = true;
    argia.ordutegia.mota = OrdutegiMota::ARGIA;
    argia.ordutegia.argi_orduak_min = 900;
    argia.azken_aldaketa_s = 1797500000;
    EGIAZTATU(rele_gordea_idatzi_bytetara(argia, b, sizeof(b)) == RELE_GORDEA_BYTE);
    EGIAZTATU(b[4] == 1 && b[5] == (900 & 0xFF) && b[6] == (900 >> 8));
    EGIAZTATU(rele_gordea_irakurri_bytetatik(b, RELE_GORDEA_BYTE, &irakurria) == GordeEmaitza::ONDO);
    EGIAZTATU(irakurria.ordutegia.mota == OrdutegiMota::ARGIA && irakurria.ordutegia.argi_orduak_min == 900);
    EGIAZTATU(irakurria.ordutegia.kopurua == 0 && !irakurria.tenporizadorea.aktiboa);

    // Azken aldaketa ezezaguna eta ordutegirik gabea
    ReleGordea hutsa = {};
    hutsa.bertsioa = RELE_GORDEA_BERTSIOA;
    hutsa.azken_aldaketa_s = ALDAKETA_EZEZAGUNA;
    EGIAZTATU(rele_gordea_idatzi_bytetara(hutsa, b, sizeof(b)) == RELE_GORDEA_BYTE);
    EGIAZTATU(rele_gordea_irakurri_bytetatik(b, RELE_GORDEA_BYTE, &irakurria) == GordeEmaitza::ONDO);
    EGIAZTATU(!irakurria.piztuta && irakurria.ordutegia.kopurua == 0 && irakurria.azken_aldaketa_s == ALDAKETA_EZEZAGUNA);

    uint8_t ona[RELE_GORDEA_BYTE + 1];
    rele_gordea_idatzi_bytetara(r, ona, sizeof(ona));
    uint8_t kopia[RELE_GORDEA_BYTE + 1];
    ReleGordea irteera = {};

    // v2 moztua edo handiegia → ILEGIBLEA; hutsa ere
    EGIAZTATU(rele_gordea_irakurri_bytetatik(ona, RELE_GORDEA_BYTE - 1, &irteera) == GordeEmaitza::ILEGIBLEA);
    EGIAZTATU(rele_gordea_irakurri_bytetatik(ona, 28, &irteera) == GordeEmaitza::ILEGIBLEA);   // v1-en luzera, baina bertsioa 2
    EGIAZTATU(rele_gordea_irakurri_bytetatik(ona, RELE_GORDEA_BYTE + 1, &irteera) == GordeEmaitza::ILEGIBLEA);
    EGIAZTATU(rele_gordea_irakurri_bytetatik(ona, 0, &irteera) == GordeEmaitza::ILEGIBLEA);
    EGIAZTATU(rele_gordea_irakurri_bytetatik(nullptr, RELE_GORDEA_BYTE, &irteera) == GordeEmaitza::ILEGIBLEA);

    // Ordutegi gainjarria gordeta → ILEGIBLEA (bigarren tartea 08:00-10:00, lehenarekin: 07:00-09:00, egun berberak)
    memcpy(kopia, ona, sizeof(kopia));
    kopia[12] = 480 & 0xFF; kopia[13] = 480 >> 8; kopia[14] = 600 & 0xFF; kopia[15] = 600 >> 8; kopia[16] = 0x1F;
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, RELE_GORDEA_BYTE, &irteera) == GordeEmaitza::ILEGIBLEA);
    // Egun gabeko tartea → ILEGIBLEA
    memcpy(kopia, ona, sizeof(kopia));
    kopia[11] = 0;
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, RELE_GORDEA_BYTE, &irteera) == GordeEmaitza::ILEGIBLEA);
    // Tarte kopurua 5, boolearrak 2, mota 2, argia + tarteak → ILEGIBLEA
    memcpy(kopia, ona, sizeof(kopia)); kopia[3] = 5;
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, RELE_GORDEA_BYTE, &irteera) == GordeEmaitza::ILEGIBLEA);
    memcpy(kopia, ona, sizeof(kopia)); kopia[1] = 2;
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, RELE_GORDEA_BYTE, &irteera) == GordeEmaitza::ILEGIBLEA);
    memcpy(kopia, ona, sizeof(kopia)); kopia[4] = 2;
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, RELE_GORDEA_BYTE, &irteera) == GordeEmaitza::ILEGIBLEA);
    memcpy(kopia, ona, sizeof(kopia)); kopia[4] = 1; kopia[5] = 0x84; kopia[6] = 0x03;   // ARGIA 900 min, baina 2 tarte
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, RELE_GORDEA_BYTE, &irteera) == GordeEmaitza::ILEGIBLEA);
    const size_t tenp_boolearrak[] = {35, 36, 37, 38};
    for (size_t offset : tenp_boolearrak) {   // temporizadorearen boolearrak
        memcpy(kopia, ona, sizeof(kopia)); kopia[offset] = 2;
        EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, RELE_GORDEA_BYTE, &irteera) == GordeEmaitza::ILEGIBLEA);
    }

    // Bertsio ezezaguna: 3, 9 eta 0 (luzera arraroarekin ere: bertsioa lehenengo begiratzen da)
    memcpy(kopia, ona, sizeof(kopia)); kopia[0] = 3;
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, RELE_GORDEA_BYTE, &irteera) == GordeEmaitza::BERTSIO_EZEZAGUNA);
    kopia[0] = 9;
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, RELE_GORDEA_BYTE, &irteera) == GordeEmaitza::BERTSIO_EZEZAGUNA);
    kopia[0] = 0;
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, RELE_GORDEA_BYTE, &irteera) == GordeEmaitza::BERTSIO_EZEZAGUNA);
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, 3, &irteera) == GordeEmaitza::BERTSIO_EZEZAGUNA);
}

// Lehen faseko plaka batean gordetako erregistroa (28 byte, v1): probak/datuak/rele_gordea_v1.hex.
// «Fase 2-ra eguneratzean galdu behar ez dena»: PLAN-fase2-tareas «lo que más puede fallar» 1.
static size_t hex_irakurri(const char* bidea, uint8_t* byteak, size_t max) {
    static char testua[FITXATEGI_MAX_BYTE];
    size_t n = fitxategia_irakurri(bidea, testua);
    while (n > 0 && (testua[n - 1] == '\n' || testua[n - 1] == '\r' || testua[n - 1] == ' ')) { n--; }
    EGIAZTATU(n % 2 == 0 && n / 2 <= max);
    for (size_t k = 0; k < n / 2; k++) {
        unsigned balioa = 0;
        EGIAZTATU(sscanf(testua + 2 * k, "%2x", &balioa) == 1);
        byteak[k] = static_cast<uint8_t>(balioa);
    }
    return n / 2;
}

static void migrazio_probak() {
    uint8_t v1[64];
    const size_t luzera = hex_irakurri("probak/datuak/rele_gordea_v1.hex", v1, sizeof(v1));
    EGIAZTATU(luzera == 28 && v1[0] == 1);

    ReleGordea r = {};
    EGIAZTATU(rele_gordea_irakurri_bytetatik(v1, luzera, &r) == GordeEmaitza::MIGRATUTA);
    EGIAZTATU(r.bertsioa == RELE_GORDEA_BERTSIOA && r.piztuta && r.ordutegia.gaituta);
    EGIAZTATU(r.ordutegia.kopurua == 2);
    EGIAZTATU(r.ordutegia.tarteak[0].piztu_min == 420 && r.ordutegia.tarteak[0].itzali_min == 540);
    EGIAZTATU(r.ordutegia.tarteak[1].piztu_min == 1080 && r.ordutegia.tarteak[1].itzali_min == 1290);
    EGIAZTATU(r.ordutegia.tarteak[0].egunak == EGUN_GUZTIAK && r.ordutegia.tarteak[1].egunak == EGUN_GUZTIAK);
    EGIAZTATU(r.ordutegia.mota == OrdutegiMota::FRANJAK && r.ordutegia.argi_orduak_min == 0);
    EGIAZTATU(r.azken_aldaketa_s == 1797500000);
    EGIAZTATU(!r.tenporizadorea.aktiboa && r.tenporizadorea.amaiera_s == 0 && !r.tenporizadorea.abisua_bidalita);

    // Migratutakoa v2-n berridazten da eta ONDO irakurtzen da
    uint8_t v2[RELE_GORDEA_BYTE];
    EGIAZTATU(rele_gordea_idatzi_bytetara(r, v2, sizeof(v2)) == RELE_GORDEA_BYTE && v2[0] == 2);
    ReleGordea berriz = {};
    EGIAZTATU(rele_gordea_irakurri_bytetatik(v2, RELE_GORDEA_BYTE, &berriz) == GordeEmaitza::ONDO);
    EGIAZTATU(berriz.piztuta && berriz.ordutegia.kopurua == 2 && berriz.azken_aldaketa_s == 1797500000);

    // v1 hondatua → ILEGIBLEA (luzera okerra, ordutegi gainjarria, boolearra 2)
    ReleGordea irteera = {};
    EGIAZTATU(rele_gordea_irakurri_bytetatik(v1, 27, &irteera) == GordeEmaitza::ILEGIBLEA);
    EGIAZTATU(rele_gordea_irakurri_bytetatik(v1, 29, &irteera) == GordeEmaitza::ILEGIBLEA);
    uint8_t kopia[28];
    memcpy(kopia, v1, 28); kopia[1] = 2;
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, 28, &irteera) == GordeEmaitza::ILEGIBLEA);
    memcpy(kopia, v1, 28); kopia[8] = 0x00; kopia[9] = 0x02;   // 2. tarteak 512 min-etan hasten da: 07:00-09:00-rekin gainjarri
    kopia[10] = 0x00; kopia[11] = 0x03;
    EGIAZTATU(rele_gordea_irakurri_bytetatik(kopia, 28, &irteera) == GordeEmaitza::ILEGIBLEA);
}

static void kodeak_probak() {
    EGIAZTATU(strcmp(gertaera_mota_testua(GertaeraMota::ABIARAZTEA), "abiaraztea") == 0);
    EGIAZTATU(strcmp(gertaera_mota_testua(GertaeraMota::BILTEGI_ERROREA), "biltegi_errorea") == 0);
    EGIAZTATU(strcmp(gertaera_mota_testua(GertaeraMota::TENPORIZADOREA_HASI), "tenporizadorea_hasi") == 0);
    EGIAZTATU(strcmp(gertaera_mota_testua(GertaeraMota::TENPORIZADOREA_AMAITU), "tenporizadorea_amaitu") == 0);
    EGIAZTATU(strcmp(gertaera_mota_testua(GertaeraMota::ESKUZ_PIZTU), "eskuz_piztu") == 0);
    EGIAZTATU(strcmp(gertaera_mota_testua(GertaeraMota::ORDUTEGIAK_ITZALI), "ordutegiak_itzali") == 0);
    EGIAZTATU(strcmp(abiarazte_motiboa_testua(0), "ezezaguna") == 0);
    EGIAZTATU(strcmp(abiarazte_motiboa_testua(1), "argindarra") == 0);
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
    aginduak_v2_probak();
    gordea_probak();
    migrazio_probak();
    kodeak_probak();
    printf("mezuak_proba: ondo\n");
    return 0;
}
