// mezuak.cpp — ikus mezuak.h. JSON-a snprintf-ekin eta eskuz idazten da (ArduinoJson gabe): mezuak gutxi eta finkoak dira.
#include "mezuak.h"

#include <inttypes.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

namespace {

// ---------------------------------------------------------------------------
// Idazlea: testua bufferrera gehitzen du, tamaina begiratuz. Bat sartzen ez bada, ondo=false eta amaieran 0 itzultzen da.
// ---------------------------------------------------------------------------

constexpr size_t ZENBAKI_TESTU_MAX_BYTE = 48;        // int64 gehienez 20 karaktere; sentsorearen testu luzeegia ebakitzen da
constexpr size_t SENTSORE_BALIO_MAX_KARAKTERE = 10;  // PLAN.md: hortik gora null

struct Idazlea {
    char* bufferra;
    size_t tamaina_byte;
    size_t luzera_byte;
    bool ondo;
};

Idazlea idazlea_hasi(char* bufferra, size_t tamaina_byte) {
    Idazlea i = {bufferra, tamaina_byte, 0, bufferra != nullptr && tamaina_byte > 0};
    if (i.ondo) { bufferra[0] = '\0'; }
    return i;
}

void gehitu(Idazlea& i, const char* testua) {
    if (!i.ondo) { return; }
    size_t n = testu_luzera_byte(testua);
    if (i.luzera_byte + n + 1 > i.tamaina_byte) {   // +1: '\0'
        i.ondo = false;
        return;
    }
    memcpy(i.bufferra + i.luzera_byte, testua, n);
    i.luzera_byte += n;
    i.bufferra[i.luzera_byte] = '\0';
}

void gehitu_i64(Idazlea& i, int64_t balioa) {
    char t[ZENBAKI_TESTU_MAX_BYTE];
    snprintf(t, sizeof(t), "%" PRId64, balioa);
    gehitu(i, t);
}

void gehitu_u32(Idazlea& i, uint32_t balioa) {
    char t[ZENBAKI_TESTU_MAX_BYTE];
    snprintf(t, sizeof(t), "%" PRIu32, balioa);
    gehitu(i, t);
}

void gehitu_i32(Idazlea& i, int32_t balioa) {
    char t[ZENBAKI_TESTU_MAX_BYTE];
    snprintf(t, sizeof(t), "%" PRId32, balioa);
    gehitu(i, t);
}

void gehitu_boolearra(Idazlea& i, bool balioa) { gehitu(i, balioa ? "true" : "false"); }

// Ordua UTC s-tan; -1 (edozein negatibo) = ezezaguna → null.
void gehitu_ordua_s(Idazlea& i, int64_t ordua_s) {
    if (ordua_s < 0) { gehitu(i, "null"); } else { gehitu_i64(i, ordua_s); }
}

void gehitu_minutua(Idazlea& i, uint16_t minutuak) {
    char t[16];
    snprintf(t, sizeof(t), "\"%02u:%02u\"", static_cast<unsigned>((minutuak / 60) % 24), static_cast<unsigned>(minutuak % 60));
    gehitu(i, t);
}

// Taulako testuak (id, izena, unitatea) konpilatzean egiaztatuta daude: " eta \ gabe, beraz ihesik gabe doaz.
void gehitu_testu_markatua(Idazlea& i, const char* testua) {
    gehitu(i, "\"");
    gehitu(i, testua);
    gehitu(i, "\"");
}

// «1111100»: 7 karaktere, astelehena lehena (0. bita).
void gehitu_egunak(Idazlea& i, uint8_t egunak) {
    char t[10] = {'"'};
    for (uint8_t k = 0; k < 7; k++) { t[1 + k] = ((egunak >> k) & 1) ? '1' : '0'; }
    t[8] = '"';
    t[9] = '\0';
    gehitu(i, t);
}

// Ordutegiaren JSON-a: FRANJAK → «tarteak» (egunekin), ARGIA → «argi_orduak» («15:00»).
void gehitu_ordutegia(Idazlea& i, const Ordutegia& o) {
    gehitu(i, "{\"gaituta\":");
    gehitu_boolearra(i, o.gaituta);
    if (o.mota == OrdutegiMota::ARGIA) {
        gehitu(i, ",\"mota\":\"argia\",\"argi_orduak\":");
        gehitu_minutua(i, o.argi_orduak_min);
        gehitu(i, "}");
        return;
    }
    gehitu(i, ",\"mota\":\"franjak\",\"tarteak\":[");
    uint8_t kopurua = o.kopurua < ORDUTEGI_TARTE_MAX ? o.kopurua : ORDUTEGI_TARTE_MAX;
    for (uint8_t k = 0; k < kopurua; k++) {
        if (k > 0) { gehitu(i, ","); }
        gehitu(i, "{\"piztu\":");
        gehitu_minutua(i, o.tarteak[k].piztu_min);
        gehitu(i, ",\"itzali\":");
        gehitu_minutua(i, o.tarteak[k].itzali_min);
        gehitu(i, ",\"egunak\":");
        gehitu_egunak(i, o.tarteak[k].egunak);
        gehitu(i, "}");
    }
    gehitu(i, "]}");
}

// «gaur»: ESP32-k gaur beteko dituen leihoak (ordu lokala), egunik gabe.
void gehitu_gaur(Idazlea& i, const Tartea* leihoak, uint8_t kopurua) {
    if (kopurua > GAUR_LEIHO_MAX) { kopurua = GAUR_LEIHO_MAX; }
    gehitu(i, "[");
    for (uint8_t k = 0; k < kopurua; k++) {
        if (k > 0) { gehitu(i, ","); }
        gehitu(i, "{\"piztu\":");
        gehitu_minutua(i, leihoak[k].piztu_min);
        gehitu(i, ",\"itzali\":");
        gehitu_minutua(i, leihoak[k].itzali_min);
        gehitu(i, "}");
    }
    gehitu(i, "]");
}

void gehitu_tenporizadorea(Idazlea& i, const Tenporizadorea& t, bool ondoren) {
    if (!t.aktiboa) { gehitu(i, "null"); return; }
    gehitu(i, "{\"amaiera_s\":");
    gehitu_i64(i, t.amaiera_s);
    gehitu(i, ",\"piztuta\":");
    gehitu_boolearra(i, t.piztuta);
    gehitu(i, ",\"ondoren\":");
    gehitu_boolearra(i, ondoren);
    gehitu(i, "}");
}

// JSON zenbaki bat izan behar du: NaN edo infinitua ez da JSON, eta luzeegia bada (PLAN.md) null.
void gehitu_sentsore_balioa(Idazlea& i, float balioa, uint8_t hamartarrak) {
    char t[ZENBAKI_TESTU_MAX_BYTE];
    if (!isfinite(balioa)) { gehitu(i, "null"); return; }
    int n = snprintf(t, sizeof(t), "%.*f", static_cast<int>(hamartarrak), static_cast<double>(balioa));
    if (n < 0 || static_cast<size_t>(n) > SENTSORE_BALIO_MAX_KARAKTERE) { gehitu(i, "null"); return; }
    gehitu(i, t);
}

size_t amaitu(Idazlea& i) {
    if (!i.ondo) {
        if (i.bufferra != nullptr && i.tamaina_byte > 0) { i.bufferra[0] = '\0'; }
        return 0;
    }
    return i.luzera_byte;
}

// ---------------------------------------------------------------------------
// Aginduak irakurtzeko laguntzaileak
// ---------------------------------------------------------------------------

constexpr size_t TARTE_TESTU_BYTE = 11;   // «HH:MM-HH:MM»
constexpr size_t EGUN_TESTU_BYTE = 8;     // «/ddddddd»
constexpr size_t ARGI_TESTU_BYTE = 6;     // «AHH:MM»
constexpr size_t IRAUPENA_MAX_DIGITUAK = 7;   // 86400 5 digitu dira; 7 arte zeroak onartzen dira, uint32_t-n gainezka egin gabe

bool digitua(char c) { return c >= '0' && c <= '9'; }

bool amaitzen_da_honekin(const char* testua, size_t luzera_byte, const char* atzizkia) {
    size_t a = testu_luzera_byte(atzizkia);
    return luzera_byte >= a && memcmp(testua + luzera_byte - a, atzizkia, a) == 0;
}

// «HH:MM-HH:MM» forma: bi digitu bakoitza. Barrutiak (23, 59) aparte begiratzen dira.
bool tartearen_forma_zuzena(const char* p) {
    return digitua(p[0]) && digitua(p[1]) && p[2] == ':' && digitua(p[3]) && digitua(p[4]) && p[5] == '-' &&
           digitua(p[6]) && digitua(p[7]) && p[8] == ':' && digitua(p[9]) && digitua(p[10]);
}

// «AHH:MM» forma. Barrutiak aparte begiratzen dira.
bool argi_orduen_forma_zuzena(const char* p) {
    return p[0] == 'A' && digitua(p[1]) && digitua(p[2]) && p[3] == ':' && digitua(p[4]) && digitua(p[5]);
}

// p[0], p[1] = ordua; p[3], p[4] = minutua (forma jada egiaztatuta). false = barrutitik kanpo.
bool minutua_irakurri(const char* ordua_p, const char* minutua_p, uint16_t* irteera) {
    int ordua = (ordua_p[0] - '0') * 10 + (ordua_p[1] - '0');
    int minutua = (minutua_p[0] - '0') * 10 + (minutua_p[1] - '0');
    if (ordua > 23 || minutua > 59) { return false; }
    *irteera = static_cast<uint16_t>(ordua * 60 + minutua);
    return true;
}

// ---------------------------------------------------------------------------
// Byteak: little-endian, eremuz eremu
// ---------------------------------------------------------------------------

void u16_idatzi(uint8_t* b, uint16_t v) {
    b[0] = static_cast<uint8_t>(v & 0xFF);
    b[1] = static_cast<uint8_t>(v >> 8);
}

uint16_t u16_irakurri(const uint8_t* b) { return static_cast<uint16_t>(b[0] | (b[1] << 8)); }

void i64_idatzi(uint8_t* b, int64_t v) {
    uint64_t u = static_cast<uint64_t>(v);
    for (uint8_t k = 0; k < 8; k++) { b[k] = static_cast<uint8_t>(u >> (8 * k)); }
}

int64_t i64_irakurri(const uint8_t* b) {
    uint64_t u = 0;
    for (uint8_t k = 0; k < 8; k++) { u |= static_cast<uint64_t>(b[k]) << (8 * k); }
    return static_cast<int64_t>(u);
}

// v1 (lehen fasea): 28 byte. Irakurtzeko bakarrik, v2-ra itzultzeko.
constexpr uint8_t BERTSIOA_V1 = 1;
constexpr size_t V1_BYTE = 28;
constexpr size_t V1_OFFSET_TARTEAK = 4;
constexpr size_t V1_TARTE_BYTE = 4;
constexpr size_t V1_OFFSET_AZKEN_ALDAKETA = V1_OFFSET_TARTEAK + ORDUTEGI_TARTE_MAX * V1_TARTE_BYTE;
static_assert(V1_OFFSET_AZKEN_ALDAKETA + 8 == V1_BYTE, "v1 formatuaren byteak ez datoz bat");

// v2: mapa mezuak.h-n.
constexpr size_t OFFSET_PIZTUTA = 1;
constexpr size_t OFFSET_GAITUTA = 2;
constexpr size_t OFFSET_KOPURUA = 3;
constexpr size_t OFFSET_MOTA = 4;
constexpr size_t OFFSET_ARGI_ORDUAK = 5;
constexpr size_t OFFSET_TARTEAK = 7;
constexpr size_t TARTE_BYTE = 5;          // piztu u16, itzali u16, egunak u8
constexpr size_t OFFSET_AZKEN_ALDAKETA = OFFSET_TARTEAK + ORDUTEGI_TARTE_MAX * TARTE_BYTE;
constexpr size_t OFFSET_TENP_AKTIBOA = OFFSET_AZKEN_ALDAKETA + 8;
constexpr size_t OFFSET_TENP_PIZTUTA = OFFSET_TENP_AKTIBOA + 1;
constexpr size_t OFFSET_TENP_AURREKO_PIZTUTA = OFFSET_TENP_PIZTUTA + 1;
constexpr size_t OFFSET_TENP_ABISUA = OFFSET_TENP_AURREKO_PIZTUTA + 1;
constexpr size_t OFFSET_TENP_AMAIERA = OFFSET_TENP_ABISUA + 1;
constexpr size_t OFFSET_TENP_AURREKO_ALDAKETA = OFFSET_TENP_AMAIERA + 8;
static_assert(OFFSET_TENP_AURREKO_ALDAKETA + 8 == RELE_GORDEA_BYTE, "RELE_GORDEA_BYTE ez dator bat byteen diseinuarekin");

}  // namespace

// ---------------------------------------------------------------------------
// Kodeak
// ---------------------------------------------------------------------------

const char* gertaera_mota_testua(GertaeraMota mota) {
    switch (mota) {
        case GertaeraMota::ABIARAZTEA: return "abiaraztea";
        case GertaeraMota::WIFI_ETENA: return "wifi_etena";
        case GertaeraMota::MQTT_ETENA: return "mqtt_etena";
        case GertaeraMota::ORDUA_LORTUA: return "ordua_lortua";
        case GertaeraMota::LEHENETSIA: return "lehenetsia";
        case GertaeraMota::BILTEGI_ERROREA: return "biltegi_errorea";
        case GertaeraMota::TENPORIZADOREA_HASI: return "tenporizadorea_hasi";
        case GertaeraMota::TENPORIZADOREA_AMAITU: return "tenporizadorea_amaitu";
        case GertaeraMota::ESKUZ_PIZTU: return "eskuz_piztu";
        case GertaeraMota::ESKUZ_ITZALI: return "eskuz_itzali";
        case GertaeraMota::ORDUTEGIAK_PIZTU: return "ordutegiak_piztu";
        case GertaeraMota::ORDUTEGIAK_ITZALI: return "ordutegiak_itzali";
    }
    return "ezezaguna";
}

const char* abiarazte_motiboa_testua(int16_t xehetasuna) {
    switch (static_cast<AbiarazteMotiboa>(xehetasuna)) {
        case AbiarazteMotiboa::EZEZAGUNA: return "ezezaguna";
        case AbiarazteMotiboa::ARGIA: return "argindarra";   // ez «argia»: oilategiko argiarekin nahas daiteke
        case AbiarazteMotiboa::SOFTWAREA: return "softwarea";
        case AbiarazteMotiboa::PANIKOA: return "panikoa";
        case AbiarazteMotiboa::WATCHDOG: return "watchdog";
        case AbiarazteMotiboa::TENTSIO_BAXUA: return "tentsio_baxua";
        case AbiarazteMotiboa::KONEXIORIK_EZ: return "konexiorik_ez";
    }
    return "ezezaguna";
}

// ---------------------------------------------------------------------------
// JSON
// ---------------------------------------------------------------------------

size_t egoera_json_idatzi(char* bufferra, size_t tamaina_byte, const EgoeraDatuak& d) {
    Idazlea i = idazlea_hasi(bufferra, tamaina_byte);
    // Taulak RELE_MAX/SENTSORE_MAX baino handiagoak badira, balioak[] eta piztuta[] kanpotik irakurriko lirateke.
    if (d.rele_kopurua > RELE_MAX || d.sentsore_kopurua > SENTSORE_MAX) { i.ondo = false; }

    gehitu(i, "{\"bertsioa\":");
    gehitu_i32(i, JSON_BERTSIOA);
    gehitu(i, ",\"ordua_s\":");
    gehitu_ordua_s(i, d.ordua_s);
    gehitu(i, ",\"ntp_s\":");
    gehitu_ordua_s(i, d.ntp_s);
    gehitu(i, ",\"piztuta_s\":");
    gehitu_u32(i, d.piztuta_s);
    gehitu(i, ",\"eten_laburrak\":");
    gehitu_u32(i, d.eten_laburrak);
    gehitu(i, ",\"biltegi_errorea\":");
    gehitu_boolearra(i, d.biltegi_errorea);
    gehitu(i, ",\"tarte_max\":");
    gehitu_u32(i, ORDUTEGI_TARTE_MAX);

    gehitu(i, ",\"releak\":[");
    for (uint8_t k = 0; i.ondo && k < d.rele_kopurua; k++) {
        if (k > 0) { gehitu(i, ","); }
        gehitu(i, "{\"id\":");
        gehitu_testu_markatua(i, d.releak[k].id);
        gehitu(i, ",\"izena\":");
        gehitu_testu_markatua(i, d.releak[k].izena);
        gehitu(i, ",\"piztuta\":");
        gehitu_boolearra(i, d.piztuta[k]);
        gehitu(i, ",\"abisatu_berriz_piztean\":");
        gehitu_boolearra(i, d.releak[k].abisatu_berriz_piztean);
        gehitu(i, ",\"ordutegia\":");
        gehitu_ordutegia(i, d.ordutegiak[k]);
        gehitu(i, ",\"gaur\":");
        gehitu_gaur(i, d.gaur[k], d.gaur_kopurua[k]);
        gehitu(i, ",\"tenporizadorea\":");
        gehitu_tenporizadorea(i, d.tenporizadoreak[k], d.ondoren[k]);
        gehitu(i, "}");
    }
    gehitu(i, "],\"sentsoreak\":[");
    for (uint8_t k = 0; i.ondo && k < d.sentsore_kopurua; k++) {
        if (k > 0) { gehitu(i, ","); }
        gehitu(i, "{\"id\":");
        gehitu_testu_markatua(i, d.sentsoreak[k].id);
        gehitu(i, ",\"izena\":");
        gehitu_testu_markatua(i, d.sentsoreak[k].izena);
        gehitu(i, ",\"balioa\":");
        gehitu_sentsore_balioa(i, d.balioak[k], d.sentsoreak[k].hamartarrak);
        gehitu(i, ",\"unitatea\":");
        gehitu_testu_markatua(i, d.sentsoreak[k].unitatea);
        gehitu(i, "}");
    }
    gehitu(i, "]}");
    return amaitu(i);
}

size_t erregistroa_json_idatzi(char* bufferra, size_t tamaina_byte, const Erregistroa& e) {
    Idazlea i = idazlea_hasi(bufferra, tamaina_byte);
    if (e.kopurua > ERREGISTRO_LUZERA || e.hasiera >= ERREGISTRO_LUZERA) { i.ondo = false; }

    gehitu(i, "{\"bertsioa\":");
    gehitu_i32(i, JSON_BERTSIOA);
    gehitu(i, ",\"gertaerak\":[");
    // Zaharrenetik berrienera
    for (uint8_t k = 0; i.ondo && k < e.kopurua; k++) {
        const Gertaera& g = e.gertaerak[(e.hasiera + k) % ERREGISTRO_LUZERA];
        if (k > 0) { gehitu(i, ","); }
        gehitu(i, "{\"ordua_s\":");
        gehitu_ordua_s(i, g.ordua_s);
        gehitu(i, ",\"abiaraztea\":");
        gehitu_u32(i, g.abiaraztea);
        gehitu(i, ",\"piztuta_s\":");
        gehitu_u32(i, g.piztuta_s);
        gehitu(i, ",\"mota\":");
        gehitu_testu_markatua(i, gertaera_mota_testua(g.mota));
        gehitu(i, ",\"xehetasuna\":");
        gehitu_i32(i, g.xehetasuna);
        gehitu(i, ",\"iraupena_s\":");
        gehitu_u32(i, g.iraupena_s);
        gehitu(i, ",\"kopurua\":");
        gehitu_u32(i, g.kopurua);
        gehitu(i, "}");
    }
    gehitu(i, "]}");
    return amaitu(i);
}

static const char* errorea_kodea(AginduErrorea e) {
    switch (e) {
        case AginduErrorea::GAI_EZEZAGUNA: return "gai_ezezaguna";
        case AginduErrorea::RELE_EZEZAGUNA: return "rele_ezezaguna";
        case AginduErrorea::EDUKI_OKERRA: return "eduki_okerra";
        case AginduErrorea::ORDUTEGI_OKERRA: return "ordutegi_okerra";
        case AginduErrorea::ZAHARREGIA: return "zaharregia";
        case AginduErrorea::ORDURIK_EZ: return "ordurik_ez";
        case AginduErrorea::ONDO: break;
    }
    return nullptr;
}

// Gaia kanpotik dator: JSON-ean ihesik gabe idazteko ASCII inprimagarria izan behar du, " eta \ gabe.
static bool gaia_segurua(const char* gaia) {
    if (gaia == nullptr) { return false; }
    size_t n = testu_luzera_byte(gaia);
    if (n > GAI_MAX_BYTE) { return false; }
    for (size_t k = 0; k < n; k++) {
        unsigned char c = static_cast<unsigned char>(gaia[k]);
        if (c < 0x20 || c > 0x7E || c == '"' || c == '\\') { return false; }
    }
    return true;
}

size_t erantzuna_json_idatzi(char* bufferra, size_t tamaina_byte, const char* gaia, AginduErrorea e) {
    Idazlea i = idazlea_hasi(bufferra, tamaina_byte);
    const char* kodea = errorea_kodea(e);
    if (kodea == nullptr) { i.ondo = false; }

    gehitu(i, "{\"bertsioa\":");
    gehitu_i32(i, JSON_BERTSIOA);
    gehitu(i, ",\"gaia\":");
    if (gaia_segurua(gaia)) { gehitu_testu_markatua(i, gaia); } else { gehitu(i, "null"); }
    gehitu(i, ",\"errorea\":");
    gehitu_testu_markatua(i, kodea != nullptr ? kodea : "");
    gehitu(i, "}");
    return amaitu(i);
}

// ---------------------------------------------------------------------------
// Aginduak
// ---------------------------------------------------------------------------

AginduErrorea agindua_irakurri(const char* gaia, const char* edukia, size_t luzera_byte,
                               const ReleDeskribapena* releak, uint8_t kopurua, int64_t orain_s, Agindua* irteera) {
    // 1. Gaia: AGINDU_AURREKARIA + id + atzizkia
    if (gaia == nullptr) { return AginduErrorea::GAI_EZEZAGUNA; }
    size_t gaia_luzera = testu_luzera_byte(gaia);
    size_t aurrekaria_luzera = testu_luzera_byte(AGINDU_AURREKARIA);
    if (gaia_luzera < aurrekaria_luzera || memcmp(gaia, AGINDU_AURREKARIA, aurrekaria_luzera) != 0) {
        return AginduErrorea::GAI_EZEZAGUNA;
    }
    const char* hondarra = gaia + aurrekaria_luzera;
    size_t hondarra_luzera = gaia_luzera - aurrekaria_luzera;
    AginduMota mota;
    size_t atzizkia_luzera;
    if (amaitzen_da_honekin(hondarra, hondarra_luzera, AGINDU_EGOERA_ATZIZKIA)) {
        mota = AginduMota::EGOERA;
        atzizkia_luzera = testu_luzera_byte(AGINDU_EGOERA_ATZIZKIA);
    } else if (amaitzen_da_honekin(hondarra, hondarra_luzera, AGINDU_ORDUTEGIA_ATZIZKIA)) {
        mota = AginduMota::ORDUTEGIA;
        atzizkia_luzera = testu_luzera_byte(AGINDU_ORDUTEGIA_ATZIZKIA);
    } else {
        return AginduErrorea::GAI_EZEZAGUNA;
    }

    // 2. Errelea
    size_t id_luzera = hondarra_luzera - atzizkia_luzera;
    int16_t indizea = -1;
    for (uint8_t k = 0; k < kopurua; k++) {
        if (testu_luzera_byte(releak[k].id) == id_luzera && memcmp(releak[k].id, hondarra, id_luzera) == 0) {
            indizea = k;
            break;
        }
    }
    if (indizea < 0) { return AginduErrorea::RELE_EZEZAGUNA; }

    // 3. Luzera: handiegiak ez dira irakurtzen
    if (edukia == nullptr || luzera_byte == 0 || luzera_byte > AGINDU_MAX_BYTE) { return AginduErrorea::EDUKI_OKERRA; }

    // 4. Formatua: «<0|1> <segundoak>» (+ iraupena | + tarteak | + argi orduak). Edukiak ez du '\0' amaierarik: beti luzera_byte-ra mugatuta.
    if (luzera_byte < 2 || (edukia[0] != '0' && edukia[0] != '1') || edukia[1] != ' ') { return AginduErrorea::EDUKI_OKERRA; }
    Ordutegia ordutegia = {};
    ordutegia.gaituta = (edukia[0] == '1');
    size_t pos = 2;
    int64_t mugikor_ordua_s = 0;
    size_t digituak = 0;
    while (pos < luzera_byte && digitua(edukia[pos])) {
        int64_t d = edukia[pos] - '0';
        if (mugikor_ordua_s > (INT64_MAX - d) / 10) { return AginduErrorea::EDUKI_OKERRA; }   // int64-ra ez da sartzen
        mugikor_ordua_s = mugikor_ordua_s * 10 + d;
        pos++;
        digituak++;
    }
    if (digituak == 0) { return AginduErrorea::EDUKI_OKERRA; }

    bool barrutitik_kanpo = false;
    uint8_t tarte_kopurua = 0;
    bool argia = false;           // «AHH:MM» irakurri da; ezer ezin da hurrengo
    uint32_t iraupena_s = 0;
    if (mota == AginduMota::EGOERA && pos < luzera_byte) {
        // Tenporizadorea: «<0|1> <segundoak> <iraupena_s>»
        if (edukia[pos] != ' ') { return AginduErrorea::EDUKI_OKERRA; }
        pos++;
        size_t iraupen_digituak = 0;
        while (pos < luzera_byte && digitua(edukia[pos])) {
            if (iraupen_digituak >= IRAUPENA_MAX_DIGITUAK) { return AginduErrorea::EDUKI_OKERRA; }
            iraupena_s = iraupena_s * 10 + static_cast<uint32_t>(edukia[pos] - '0');
            pos++;
            iraupen_digituak++;
        }
        if (iraupen_digituak == 0 || pos != luzera_byte || iraupena_s < TENPORIZADORE_MIN_S || iraupena_s > TENPORIZADORE_MAX_S) {
            return AginduErrorea::EDUKI_OKERRA;
        }
    }
    while (mota == AginduMota::ORDUTEGIA && pos < luzera_byte) {
        // Elementu bakoitza: espazio bat + «HH:MM-HH:MM[/ddddddd]» edo «AHH:MM»; ez da espazio gehigarririk onartzen, ezta amaieran ere.
        if (edukia[pos] != ' ' || argia) { return AginduErrorea::EDUKI_OKERRA; }
        const size_t geratzen = luzera_byte - pos - 1;
        const char* p = edukia + pos + 1;
        if (geratzen >= 1 && p[0] == 'A') {
            if (tarte_kopurua > 0 || geratzen < ARGI_TESTU_BYTE || !argi_orduen_forma_zuzena(p)) { return AginduErrorea::EDUKI_OKERRA; }
            if (!minutua_irakurri(p + 1, p + 4, &ordutegia.argi_orduak_min)) { barrutitik_kanpo = true; }
            argia = true;
            pos += 1 + ARGI_TESTU_BYTE;
            continue;
        }
        if (geratzen < TARTE_TESTU_BYTE || !tartearen_forma_zuzena(p)) { return AginduErrorea::EDUKI_OKERRA; }
        Tartea tartea = {};
        bool piztu_ondo = minutua_irakurri(p, p + 3, &tartea.piztu_min);
        bool itzali_ondo = minutua_irakurri(p + 6, p + 9, &tartea.itzali_min);
        if (!piztu_ondo || !itzali_ondo) { barrutitik_kanpo = true; }
        pos += 1 + TARTE_TESTU_BYTE;
        tartea.egunak = EGUN_GUZTIAK;   // «/» gabe: lehen faseko agindua, egun guztiak
        if (pos < luzera_byte && edukia[pos] == '/') {
            if (luzera_byte - pos < EGUN_TESTU_BYTE) { return AginduErrorea::EDUKI_OKERRA; }
            tartea.egunak = 0;
            for (uint8_t k = 0; k < 7; k++) {
                const char c = edukia[pos + 1 + k];
                if (c != '0' && c != '1') { return AginduErrorea::EDUKI_OKERRA; }
                if (c == '1') { tartea.egunak = static_cast<uint8_t>(tartea.egunak | (1u << k)); }
            }
            pos += EGUN_TESTU_BYTE;   // zifra gehiago badaude, begiztaren hasierako «espazioa» egiaztapenak baztertzen ditu
        }
        if (tarte_kopurua < ORDUTEGI_TARTE_MAX) { ordutegia.tarteak[tarte_kopurua] = tartea; }
        tarte_kopurua++;   // AGINDU_MAX_BYTE-k mugatzen du: uint8_t ez da gainezka egiten
    }

    // 5. Agindu zaharra (mugikorraren ordua ESP32-renetik urrun). Ordurik gabe ezin da jakin: baztertu, iraupenik gabeko
    //    «piztu» izan ezik. Hori beti onartzen da: korronte gabeko hesia ez da inoiz seguruagoa, eta bestela argia joan
    //    eta NTP gabe itzaltzeko tenporizadore batek pastorea itzalita utz lezake mugarik gabe (segurtasun-berrikuspena H1).
    const bool piztu_hutsa = mota == AginduMota::EGOERA && ordutegia.gaituta && iraupena_s == 0;
    if (orain_s < 0) {
        if (!piztu_hutsa) { return AginduErrorea::ORDURIK_EZ; }
    } else {
        const int64_t aldea_s = mugikor_ordua_s - orain_s;
        if (aldea_s > AGINDU_ZAHARTZE_MAX_S || aldea_s < -AGINDU_ZAHARTZE_MAX_S) { return AginduErrorea::ZAHARREGIA; }
    }

    // 6. Ordutegia
    if (mota == AginduMota::ORDUTEGIA) {
        if (barrutitik_kanpo || tarte_kopurua > ORDUTEGI_TARTE_MAX) { return AginduErrorea::ORDUTEGI_OKERRA; }
        ordutegia.kopurua = tarte_kopurua;
        if (argia) { ordutegia.mota = OrdutegiMota::ARGIA; }   // tarte_kopurua 0 da (nahasketa 4. urratsean baztertu da)
        if (!ordutegia_baliozkoa(ordutegia)) { return AginduErrorea::ORDUTEGI_OKERRA; }
    }

    irteera->rele_indizea = static_cast<uint8_t>(indizea);
    irteera->mota = mota;
    irteera->piztu = ordutegia.gaituta;
    irteera->ordutegia = ordutegia;
    irteera->mugikor_ordua_s = mugikor_ordua_s;
    irteera->iraupena_s = iraupena_s;
    return AginduErrorea::ONDO;
}

// ---------------------------------------------------------------------------
// NVS-ko erreleen egoera
// ---------------------------------------------------------------------------

namespace {

// v1 → v2: tarte guztiak egun guztietarako, FRANJAK, tenporizadorerik gabe (PLAN-fase2.md, 5. puntua).
GordeEmaitza v1_irakurri(const uint8_t* datuak, size_t luzera_byte, ReleGordea* irteera) {
    if (luzera_byte != V1_BYTE) { return GordeEmaitza::ILEGIBLEA; }
    if (datuak[OFFSET_PIZTUTA] > 1 || datuak[OFFSET_GAITUTA] > 1) { return GordeEmaitza::ILEGIBLEA; }
    ReleGordea r = {};
    r.bertsioa = RELE_GORDEA_BERTSIOA;
    r.piztuta = datuak[OFFSET_PIZTUTA] == 1;
    r.ordutegia.gaituta = datuak[OFFSET_GAITUTA] == 1;
    r.ordutegia.kopurua = datuak[OFFSET_KOPURUA];
    if (r.ordutegia.kopurua > ORDUTEGI_TARTE_MAX) { return GordeEmaitza::ILEGIBLEA; }
    for (uint8_t k = 0; k < r.ordutegia.kopurua; k++) {
        const uint8_t* p = datuak + V1_OFFSET_TARTEAK + k * V1_TARTE_BYTE;
        r.ordutegia.tarteak[k].piztu_min = u16_irakurri(p);
        r.ordutegia.tarteak[k].itzali_min = u16_irakurri(p + 2);
        r.ordutegia.tarteak[k].egunak = EGUN_GUZTIAK;
    }
    r.azken_aldaketa_s = i64_irakurri(datuak + V1_OFFSET_AZKEN_ALDAKETA);
    if (!ordutegia_baliozkoa(r.ordutegia)) { return GordeEmaitza::ILEGIBLEA; }
    *irteera = r;
    return GordeEmaitza::MIGRATUTA;
}

}  // namespace

GordeEmaitza rele_gordea_irakurri_bytetatik(const uint8_t* datuak, size_t luzera_byte, ReleGordea* irteera) {
    if (datuak == nullptr || luzera_byte == 0) { return GordeEmaitza::ILEGIBLEA; }
    if (datuak[0] == BERTSIOA_V1) { return v1_irakurri(datuak, luzera_byte, irteera); }
    if (datuak[0] != RELE_GORDEA_BERTSIOA) { return GordeEmaitza::BERTSIO_EZEZAGUNA; }
    if (luzera_byte != RELE_GORDEA_BYTE) { return GordeEmaitza::ILEGIBLEA; }
    // Boolearrak 0 edo 1: beste edozein balio hondatutako memoria da.
    const size_t boolearrak[] = {OFFSET_PIZTUTA, OFFSET_GAITUTA, OFFSET_TENP_AKTIBOA, OFFSET_TENP_PIZTUTA,
                                 OFFSET_TENP_AURREKO_PIZTUTA, OFFSET_TENP_ABISUA};
    for (size_t offset : boolearrak) {
        if (datuak[offset] > 1) { return GordeEmaitza::ILEGIBLEA; }
    }
    if (datuak[OFFSET_MOTA] > static_cast<uint8_t>(OrdutegiMota::ARGIA)) { return GordeEmaitza::ILEGIBLEA; }

    ReleGordea r = {};
    r.bertsioa = RELE_GORDEA_BERTSIOA;
    r.piztuta = datuak[OFFSET_PIZTUTA] == 1;
    r.ordutegia.gaituta = datuak[OFFSET_GAITUTA] == 1;
    r.ordutegia.kopurua = datuak[OFFSET_KOPURUA];
    if (r.ordutegia.kopurua > ORDUTEGI_TARTE_MAX) { return GordeEmaitza::ILEGIBLEA; }
    r.ordutegia.mota = static_cast<OrdutegiMota>(datuak[OFFSET_MOTA]);
    r.ordutegia.argi_orduak_min = u16_irakurri(datuak + OFFSET_ARGI_ORDUAK);
    for (uint8_t k = 0; k < r.ordutegia.kopurua; k++) {
        const uint8_t* p = datuak + OFFSET_TARTEAK + k * TARTE_BYTE;
        r.ordutegia.tarteak[k].piztu_min = u16_irakurri(p);
        r.ordutegia.tarteak[k].itzali_min = u16_irakurri(p + 2);
        r.ordutegia.tarteak[k].egunak = p[4];
    }
    r.azken_aldaketa_s = i64_irakurri(datuak + OFFSET_AZKEN_ALDAKETA);
    r.tenporizadorea.aktiboa = datuak[OFFSET_TENP_AKTIBOA] == 1;
    r.tenporizadorea.piztuta = datuak[OFFSET_TENP_PIZTUTA] == 1;
    r.tenporizadorea.aurreko_piztuta = datuak[OFFSET_TENP_AURREKO_PIZTUTA] == 1;
    r.tenporizadorea.abisua_bidalita = datuak[OFFSET_TENP_ABISUA] == 1;
    r.tenporizadorea.amaiera_s = i64_irakurri(datuak + OFFSET_TENP_AMAIERA);
    r.tenporizadorea.aurreko_aldaketa_s = i64_irakurri(datuak + OFFSET_TENP_AURREKO_ALDAKETA);
    if (!ordutegia_baliozkoa(r.ordutegia)) { return GordeEmaitza::ILEGIBLEA; }
    *irteera = r;
    return GordeEmaitza::ONDO;
}

size_t rele_gordea_idatzi_bytetara(const ReleGordea& r, uint8_t* bufferra, size_t tamaina_byte) {
    if (bufferra == nullptr || tamaina_byte < RELE_GORDEA_BYTE || r.ordutegia.kopurua > ORDUTEGI_TARTE_MAX) { return 0; }
    memset(bufferra, 0, RELE_GORDEA_BYTE);   // erabili gabeko tarteak zeroan: byte berdinak = ez da flasharik gastatzen
    bufferra[0] = RELE_GORDEA_BERTSIOA;
    bufferra[OFFSET_PIZTUTA] = r.piztuta ? 1 : 0;
    bufferra[OFFSET_GAITUTA] = r.ordutegia.gaituta ? 1 : 0;
    bufferra[OFFSET_KOPURUA] = r.ordutegia.kopurua;
    bufferra[OFFSET_MOTA] = static_cast<uint8_t>(r.ordutegia.mota);
    u16_idatzi(bufferra + OFFSET_ARGI_ORDUAK, r.ordutegia.argi_orduak_min);
    for (uint8_t k = 0; k < r.ordutegia.kopurua; k++) {
        uint8_t* p = bufferra + OFFSET_TARTEAK + k * TARTE_BYTE;
        u16_idatzi(p, r.ordutegia.tarteak[k].piztu_min);
        u16_idatzi(p + 2, r.ordutegia.tarteak[k].itzali_min);
        p[4] = r.ordutegia.tarteak[k].egunak;
    }
    i64_idatzi(bufferra + OFFSET_AZKEN_ALDAKETA, r.azken_aldaketa_s);
    bufferra[OFFSET_TENP_AKTIBOA] = r.tenporizadorea.aktiboa ? 1 : 0;
    bufferra[OFFSET_TENP_PIZTUTA] = r.tenporizadorea.piztuta ? 1 : 0;
    bufferra[OFFSET_TENP_AURREKO_PIZTUTA] = r.tenporizadorea.aurreko_piztuta ? 1 : 0;
    bufferra[OFFSET_TENP_ABISUA] = r.tenporizadorea.abisua_bidalita ? 1 : 0;
    i64_idatzi(bufferra + OFFSET_TENP_AMAIERA, r.tenporizadorea.amaiera_s);
    i64_idatzi(bufferra + OFFSET_TENP_AURREKO_ALDAKETA, r.tenporizadorea.aurreko_aldaketa_s);
    return RELE_GORDEA_BYTE;
}
