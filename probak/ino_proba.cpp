// ino_proba.cpp — Txabola_03.ino BERA ordenagailuan: benetako setup() eta loop(), errele, NVS eta logika moduluak barne.
// Ordezkoak: plaka (probak/ordezkoak/) eta sarea (behean: src/plaka/sarea.cpp-ren ordez). Erlojua birtuala da: egun oso bat segundotan.
// Ez du probatzen: benetako wifia, TLS-a, pinen maila elektrikoa eta watchdog-a. Horiek plakan bakarrik.
//
// src/sekretuak.h behar du (kopiatu sekretuak_adibidea.h). Konpilatu eta exekutatu (Txabola_03/ karpetatik):
//   C:\mingw64\bin\g++.exe -std=c++17 -O1 -Wall -Wextra -Werror -I probak/ordezkoak -I src src/logika/zaintza.cpp src/logika/mezuak.cpp src/logika/tenporizadorea.cpp src/logika/ordutegia.cpp src/logika/eguzkia.cpp src/plaka/biltegia.cpp src/plaka/releak.cpp probak/ino_proba.cpp -o probak/ino_proba.exe
//   probak/ino_proba.exe          (probak/ino_proba.exe seriea → serieko mezuak ere bai)
#include <stdlib.h>

#include <deque>
#include <string>
#include <vector>

#include "Arduino.h"
#include "Preferences.h"
#include "esp_system.h"
#include "esp_task_wdt.h"
#include "esp_timer.h"
#include "konfigurazioa.h"
#include "logika/eguzkia.h"
#include "logika/mezuak.h"
#include "logika/ordutegia.h"
#include "logika/tenporizadorea.h"
#include "logika/zaintza.h"
#include "plaka/biltegia.h"
#include "plaka/releak.h"
#include "plaka/sarea.h"
#include "sekretuak.h"

uint64_t sim_abiaraztetik_ms = 0;
uint32_t sim_urratsa_ms = 250;
bool sim_seriea = false;
int sim_pinak[40];

static void egiaztatu_(bool ondo, const char* testua, int lerroa) {
    if (!ondo) { printf("HUTSEGITEA, %d. lerroa: %s\n", lerroa, testua); exit(1); }
}
#define EGIAZTATU(adierazpena) egiaztatu_((adierazpena), #adierazpena, __LINE__)

// ---------------------------------------------------------------------------
// Sarearen ordezkoa (sarea.h)
// ---------------------------------------------------------------------------
static int64_t sim_abiarazte_utc_s = 0;    // abiaraztearen ordua (UTC)
static bool sim_ordua_badago = true;
static bool sim_wifi = true;
static bool sim_mqtt = false;
static int32_t sim_mqtt_egoera = -1;       // PubSubClient::state(): -1 = deskonektatuta, 0 = konektatuta
static int sim_huts_egingo = 0;            // hurrengo MQTT saiakera hauek huts egingo dute
static uint32_t sim_blokeoa_ms = 0;       // saiakera bakoitzak zenbat blokeatzen duen buklea (DNS + TLS)
static bool sim_ntfy = true;
static std::deque<JasotakoMezua> sim_aginduak;
static std::vector<std::string> sim_abisuak;    // ntfy-ra iritsi direnak
static std::string sim_erregistroa, sim_egoera; // azken argitalpenak
static int sim_erregistro_kopurua = 0;

void sarea_hasieratu() {}
void sarea_begiztatu() {}
bool mezua_atera(JasotakoMezua* m) {
    if (sim_aginduak.empty()) { return false; }
    *m = sim_aginduak.front();
    sim_aginduak.pop_front();
    return true;
}
void konektatzen_saiatu() {
    sim_abiaraztetik_ms += sim_blokeoa_ms;
    if (!sim_wifi) { return; }
    if (sim_huts_egingo > 0) { sim_huts_egingo--; return; }   // sarea.cpp-n bezala: TLS-ak huts egiten badu, state() ez da aldatzen
    sim_mqtt = true;
    sim_mqtt_egoera = 0;
}
bool wifi_konektatuta() { return sim_wifi; }
bool mqtt_konektatuta() { return sim_mqtt; }
bool argitaratu(const char* gaia, const char* edukia, bool) {
    if (!sim_mqtt) { return false; }
    if (strcmp(gaia, GAIA_ERREGISTROA) == 0) { sim_erregistroa = edukia; sim_erregistro_kopurua++; }
    if (strcmp(gaia, GAIA_EGOERA) == 0) { sim_egoera = edukia; }
    return true;
}
bool abisua_bidali(const char* t) {
    if (!sim_ntfy) { return false; }
    sim_abisuak.push_back(t);
    return true;
}
bool latidoa_bidali() { return true; }
int32_t rssi_dBm() { return -80; }
int64_t ordua_utc_s() { return sim_ordua_badago ? sim_abiarazte_utc_s + static_cast<int64_t>(sim_abiaraztetik_ms / 1000) : -1; }
int64_t azken_ntp_s() { return ordua_utc_s(); }
int32_t azken_wifi_eten_arrazoia() { return 201; }
int32_t azken_mqtt_egoera() { return sim_mqtt_egoera; }

// ---------------------------------------------------------------------------
// Firmwarea bi aldiz: izen-espazio bakoitzak bere aldagai estatikoak ditu, beraz bigarrena benetako berrabiarazte bat da
// (NVS-ak bakarrik irauten du; RTC memoria ez, argia joan denean bezala).
// ---------------------------------------------------------------------------
namespace plaka1 {
#include "../Txabola_03.ino"
}
namespace plaka2 {
#include "../Txabola_03.ino"
}
static void (*uneko_loop)() = nullptr;

// ---------------------------------------------------------------------------
// Laguntzaileak
// ---------------------------------------------------------------------------
constexpr uint8_t HESIA = 0, ARGIA = 1;
static bool piztuta(uint8_t i) { return sim_pinak[RELEAK[i].pina] == (RELE_AKTIBOA_GOIAN ? HIGH : LOW); }

// 2026-12-23 (asteazkena, CET = UTC+1) + egun_aldea, ordu lokala
static int64_t ordua(int egun_aldea, int hh, int mm) { return 1797984000 + egun_aldea * 86400LL + hh * 3600 + mm * 60 - 3600; }
static int64_t orain() { return sim_abiarazte_utc_s + static_cast<int64_t>(sim_abiaraztetik_ms / 1000); }
static void aurrera(int64_t noiz_utc_s) {
    while (orain() < noiz_utc_s) { uneko_loop(); }
}
static void segundoak(int s) { aurrera(orain() + s); }

static void agindua(uint8_t rele, const char* mota, const std::string& aurrea, const std::string& atzea = "") {
    JasotakoMezua m = {};
    snprintf(m.gaia, sizeof(m.gaia), "txabola/agindua/%s/%s", RELEAK[rele].id, mota);
    const std::string e = aurrea + " " + std::to_string(orain()) + atzea;
    m.luzera_byte = e.size();
    memcpy(m.edukia, e.data(), e.size());
    sim_aginduak.push_back(m);
    segundoak(5);
}
static int zenbat(const std::string& non, const std::string& zer) {
    int n = 0;
    for (size_t p = non.find(zer); p != std::string::npos; p = non.find(zer, p + 1)) { n++; }
    return n;
}
static int abisu(const char* testua) {
    int n = 0;
    for (const std::string& a : sim_abisuak) { n += (a == testua); }
    return n;
}
// Mota bateko azken gertaera, JSON-ean. Gertaera bat = {...} habiaratu gabea.
static std::string azken_gertaera(const char* mota) {
    const size_t p = sim_erregistroa.rfind(std::string("\"mota\":\"") + mota + "\"");
    if (p == std::string::npos) { return ""; }
    const size_t h = sim_erregistroa.rfind('{', p);
    return sim_erregistroa.substr(h, sim_erregistroa.find('}', p) - h + 1);
}
static bool badu(const std::string& t, const std::string& zer) { return t.find(zer) != std::string::npos; }
static void eten(int huts_egingo, int32_t egoera) { sim_mqtt = false; sim_mqtt_egoera = egoera; sim_huts_egingo = huts_egingo; }

// ---------------------------------------------------------------------------
// Probak: egun arrunt bat, erabiltzaileak egiten duen bezala
// ---------------------------------------------------------------------------
int main(int argc, char** argv) {
    sim_seriea = argc > 1 && strcmp(argv[1], "seriea") == 0;

    // Atzo 09:00, lehen abiaraztea: hesia piztuta, argia itzalita. Atzotik, hesiaren azken aldaketa gaurko 06:00ak baino
    // zaharragoa izan dadin: 1. puntuko akatsa orduan bakarrik agertzen da.
    sim_abiarazte_utc_s = ordua(-1, 9, 0);
    plaka1::setup();
    uneko_loop = plaka1::loop;
    EGIAZTATU(piztuta(HESIA) && !piztuta(ARGIA));

    // 1. PUNTUA. 10:00 «itzali ordubete»; 10:10 ordutegia 22:00–06:00. 11:00etan berriz piztu behar da (lehen: 22:00etan).
    aurrera(ordua(0, 10, 0));
    agindua(HESIA, "egoera", "0", " 3600");
    EGIAZTATU(!piztuta(HESIA) && abisu("Pastorea itzalita") == 1);
    aurrera(ordua(0, 10, 10));
    agindua(HESIA, "ordutegia", "1", " 22:00-06:00");
    EGIAZTATU(!piztuta(HESIA) && badu(sim_egoera, "\"ondoren\":true"));   // app-ak ere ondo esan behar du
    aurrera(ordua(0, 10, 59));
    EGIAZTATU(!piztuta(HESIA));
    aurrera(ordua(0, 11, 0) + 10);
    EGIAZTATU(piztuta(HESIA) && abisu("Pastorea berriz piztuta: tenporizadorea amaitu da") == 1);
    EGIAZTATU(abisu("Pastorea oraindik itzalita") == 0);

    // 8. PUNTUA, ordutegia: 06:00etan itzaltzen du eta 22:00etan piztu; biak apuntatuta
    aurrera(ordua(1, 5, 59));
    EGIAZTATU(piztuta(HESIA) && !badu(sim_erregistroa, "ordutegiak_"));
    aurrera(ordua(1, 6, 1));
    EGIAZTATU(!piztuta(HESIA) && badu(azken_gertaera("ordutegiak_itzali"), "\"ordua_s\":" + std::to_string(ordua(1, 6, 0))));
    // 2. PUNTUA: ordutegiak itzalita nahi du (16 ordu): ez da gogorarazten
    aurrera(ordua(1, 21, 59));
    EGIAZTATU(!piztuta(HESIA) && abisu("Pastorea oraindik itzalita") == 0);
    aurrera(ordua(1, 22, 1));
    EGIAZTATU(piztuta(HESIA) && badu(sim_erregistroa, "ordutegiak_piztu"));

    // 2. PUNTUA: piztuta egon beharko lukeen orduan eskuz itzalita (23:00) → 05:00; 06:00etatik aurrera isilik
    aurrera(ordua(1, 23, 0));
    agindua(HESIA, "egoera", "0");
    EGIAZTATU(badu(azken_gertaera("eskuz_itzali"), "\"xehetasuna\":0"));
    aurrera(ordua(2, 4, 59));
    EGIAZTATU(abisu("Pastorea oraindik itzalita") == 0);
    aurrera(ordua(2, 5, 1));
    EGIAZTATU(abisu("Pastorea oraindik itzalita") == 1);
    aurrera(ordua(2, 21, 59));
    EGIAZTATU(abisu("Pastorea oraindik itzalita") == 1 && !piztuta(HESIA));

    // Ordutegia kendu eta eskuz piztu/itzali. Agindu errepikatuek ez dute ezer apuntatzen.
    agindua(HESIA, "ordutegia", "0");
    agindua(HESIA, "egoera", "1");
    EGIAZTATU(piztuta(HESIA));
    const int lehen = zenbat(sim_erregistroa, "eskuz_");
    agindua(HESIA, "egoera", "1");
    agindua(HESIA, "egoera", "1");
    EGIAZTATU(zenbat(sim_erregistroa, "eskuz_") == lehen);

    // Tenporizadore luzea (5 h): bitartean ez da gogorarazten. Gero «itzali» tenporizadorerik gabe: aldaketa da eta gogorarazi behar da.
    sim_abisuak.clear();
    agindua(HESIA, "egoera", "0", " 18000");
    segundoak(4 * 3600);
    EGIAZTATU(!piztuta(HESIA) && abisu("Pastorea oraindik itzalita") == 0);
    agindua(HESIA, "egoera", "0");
    EGIAZTATU(zenbat(sim_erregistroa, "eskuz_") == lehen + 1 && badu(sim_egoera, "\"tenporizadorea\":null"));
    segundoak(3 * 3600);
    EGIAZTATU(abisu("Pastorea oraindik itzalita") == 1);
    // Internetik gabe 7 ordu: abisuak ez dira pilatzen, eta piztuta badago ez da «itzalita» zaharrik iristen
    sim_ntfy = false;
    sim_wifi = false; eten(0, -3);
    segundoak(60);
    sim_wifi = true;   // MQTT bai, ntfy ez: abisuek 3 saiakera dituzte
    segundoak(7 * 3600);
    agindua(HESIA, "egoera", "1");
    sim_abisuak.clear();
    sim_ntfy = true;
    segundoak(600);
    EGIAZTATU(piztuta(HESIA) && abisu("Pastorea itzalita") == 0 && abisu("Pastorea oraindik itzalita") == 0);
    // Ordutegi zaharrak tenporizadorea martxan zegoela egindako aldaketa ez da galtzen berria gordetzean (segurtasun-berrikuspena).
    // 22:00–06:00; 21:00etan «itzali 2 h» (22:00etako piztea ezkutatzen du); 22:30ean 21:30–06:00; 23:00etan piztuta.
    int egun = 4;
    aurrera(ordua(egun, 12, 0));
    agindua(HESIA, "ordutegia", "1", " 22:00-06:00");
    agindua(HESIA, "egoera", "0");
    aurrera(ordua(egun, 21, 0));
    agindua(HESIA, "egoera", "0", " 7200");
    aurrera(ordua(egun, 22, 30));
    agindua(HESIA, "ordutegia", "1", " 21:30-06:00");
    aurrera(ordua(egun, 23, 1));
    EGIAZTATU(piztuta(HESIA));
    // Alderantziz: 07:00–21:00; 20:30ean «itzali 1 h» (21:00etako itzaltzea ezkutatzen du); 21:10ean 07:30–21:00; 21:30ean itzalita.
    egun = 5;
    aurrera(ordua(egun, 6, 30));
    agindua(HESIA, "ordutegia", "1", " 07:00-21:00");
    aurrera(ordua(egun, 20, 30));
    EGIAZTATU(piztuta(HESIA));
    agindua(HESIA, "egoera", "0", " 3600");
    aurrera(ordua(egun, 21, 10));
    agindua(HESIA, "ordutegia", "1", " 07:30-21:00");
    aurrera(ordua(egun, 21, 31));
    EGIAZTATU(!piztuta(HESIA));
    agindua(HESIA, "ordutegia", "0");
    agindua(HESIA, "egoera", "1");
    segundoak(300);
    sim_abisuak.clear();
    // Argiak ez du inoiz abisurik
    agindua(ARGIA, "egoera", "1");
    agindua(ARGIA, "egoera", "0");
    segundoak(5 * 3600);
    EGIAZTATU(sim_abisuak.empty() && badu(azken_gertaera("eskuz_itzali"), "\"xehetasuna\":1"));

    // 7. PUNTUA: lehen birkonexioak huts egiten badu, 20 s-ra berriz (lehen 60 s): eten laburra, erregistrorik gabe
    const int etenak = zenbat(sim_erregistroa, "mqtt_etena");
    eten(1, -4);
    segundoak(25);
    EGIAZTATU(sim_mqtt && zenbat(sim_erregistroa, "mqtt_etena") == etenak);
    // Eten luzea: arrazoia hasierakoa da (-4), ez konektatu ondorengo 0
    segundoak(120);
    eten(3, -4);
    segundoak(70);
    EGIAZTATU(sim_mqtt && badu(azken_gertaera("mqtt_etena"), "\"xehetasuna\":-4,\"iraupena_s\":60,\"kopurua\":1"));
    // Wifia bai, internet erdizka: saiakera bakoitzak 25 s blokeatzen du. Abisuek hala ere irten behar dute, saiakeren artean.
    eten(1000, -4);
    sim_blokeoa_ms = 25000;
    segundoak(60);   // saiakerak hasita daudela
    sim_abisuak.clear();
    agindua(HESIA, "egoera", "0");
    segundoak(180);
    EGIAZTATU(abisu("Pastorea itzalita") == 1);
    agindua(HESIA, "egoera", "1");
    sim_blokeoa_ms = 0;
    sim_huts_egingo = 0;
    segundoak(60);
    EGIAZTATU(sim_mqtt);
    // Berehala birkonektatzen bada ere, galdu bitartean bidali ezin izan dena berriz argitaratzen da
    segundoak(120);
    const int argitalpenak = sim_erregistro_kopurua;
    eten(0, -3);
    segundoak(2);
    EGIAZTATU(sim_mqtt && sim_erregistro_kopurua > argitalpenak);

    // 8. PUNTUA: 2026-12-22ko gaua (24 + 5 eten 4 ordutan). Lehen: 29 leku. Orain gutxi, eta aurreko aldaketak hor daude oraindik.
    const int guztira = zenbat(sim_erregistroa, "\"mota\"");
    const int mqtt_talde = zenbat(sim_erregistroa, "mqtt_etena");
    for (int i = 0; i < 24; i++) {
        eten(2, i % 6 == 0 ? -3 : -4);
        segundoak(100);
        if (i % 5 == 0) { sim_wifi = false; sim_mqtt = false; segundoak(60); sim_wifi = true; }
        segundoak(440);
    }
    EGIAZTATU(zenbat(sim_erregistroa, "\"mota\"") - guztira <= 6 && zenbat(sim_erregistroa, "mqtt_etena") - mqtt_talde <= 4);
    EGIAZTATU(badu(sim_erregistroa, "eskuz_itzali") && badu(sim_erregistroa, "ordutegiak_"));
    printf("29 eten: %d leku erregistroan\n", zenbat(sim_erregistroa, "\"mota\"") - guztira);

    // Berrabiaraztea (argia joan eta etorri) hesia itzalita dagoela: itzalita jarraitu, esan, eta 6 h-ra gogorarazi
    agindua(HESIA, "egoera", "0");
    const int gordeta = zenbat(sim_erregistroa, "\"mota\"");
    const int64_t itzalita_s = orain();
    // v1-eko erregistroa (orain plakan dagoen firmwareak idatzia): bertsio-bytea 1 eta kopurua-ren lekuan zaborra
    std::vector<uint8_t>& blob = sim_nvs["erregistroa"];
    blob[0] = 1;
    for (size_t k = 0; k < ERREGISTRO_LUZERA; k++) { blob[1 + k * sizeof(Gertaera) + offsetof(Gertaera, kopurua)] = 0xAB; }
    sim_abiarazte_utc_s = itzalita_s + 60;
    sim_abiaraztetik_ms = 0;
    sim_mqtt = false; sim_mqtt_egoera = -1;
    sim_abisuak.clear();
    plaka2::setup();
    uneko_loop = plaka2::loop;
    segundoak(120);
    EGIAZTATU(!piztuta(HESIA) && sim_abisuak.size() == 1 && badu(sim_abisuak[0], "Pastorea: itzalita"));
    EGIAZTATU(zenbat(sim_erregistroa, "\"mota\"") == (gordeta + 1 > 30 ? 30 : gordeta + 1));   // historia ez da galdu
    EGIAZTATU(zenbat(sim_erregistroa, "\"kopurua\":1}") == zenbat(sim_erregistroa, "\"mota\""));
    segundoak(6 * 3600);
    EGIAZTATU(abisu("Pastorea oraindik itzalita") == 1);
    // Ordurik gabe ere piztu daiteke eta gogorarazi egiten da
    sim_ordua_badago = false;
    segundoak(6 * 3600);
    EGIAZTATU(abisu("Pastorea oraindik itzalita") == 2);
    agindua(HESIA, "egoera", "1");
    EGIAZTATU(piztuta(HESIA) && !EspOrdezkoa::sim_berrabiarazi_eskatua);

    printf("ino_proba: ondo\n");
    return 0;
}
