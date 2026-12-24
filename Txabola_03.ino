// Txabola_03.ino — modulu guztiak elkartzen dituen sketch-a: setup() eta loop().
// Txabola_03: ESP32-k bi errele kontrolatzen ditu txabolan (PIN 2 «Pastor» =esi elektrikoaren energizadorea,
// PIN 4 «OiloArgi» = oilategiko argia), MQTT bidez (EMQX) hitz egiten du eta ntfy.sh bidez abisatzen du.
// Arauak PLAN.md-n daude; hemen ez dago logikarik probatu gabe: horiek src/logika/-n daude.
//
// Ideia nagusia: «egoera nahia» (gordea[i].piztuta) eta «egoera erreala» (rele_piztuta(i), pinak benetan duena).
// Aginduek eta ordutegiak nahia bakarrik aldatzen dute eta NVS-n gordetzen dute; bukleak pinak nahiarekin berdintzen ditu.
// App-ak «piztuta» erakusten du ESP32-k pina benetan jarri duenean bakarrik (egoera JSON-ak rele_piztuta jasotzen du).

#include <Arduino.h>
#include <esp_system.h>      // esp_reset_reason()
#include <esp_task_wdt.h>    // watchdog-a
#include <esp_timer.h>       // esp_timer_get_time()
#include <math.h>
#include <stdarg.h>
#include <string.h>

#include "src/konfigurazioa.h"
#include "src/logika/eguzkia.h"
#include "src/logika/mezuak.h"
#include "src/logika/ordutegia.h"
#include "src/logika/tenporizadorea.h"
#include "src/logika/zaintza.h"
#include "src/plaka/biltegia.h"
#include "src/plaka/releak.h"
#include "src/plaka/sarea.h"
#include "src/sekretuak.h"   // KOKAPENA_LAT/LON (sarea.cpp-k bezala; falta bada, hango #error-ak azaltzen du)

// ============================================================================
// Konstanteak (denborak eta mugak konfigurazioa.h-n daude; hemen sketch-aren barnekoak bakarrik)
// ============================================================================

// Abisuen ilara RAMean. 6: abiarazteak gehienez 4 abisu sortzen ditu (abiarazte-abisua, 2 errele lehenetsi, memoria-errorea).
constexpr uint8_t ABISU_ILARA_LUZERA = 6;
constexpr size_t ABISU_TESTU_MAX_BYTE = 100;

// Bukleko atsedena: errele-aldaketa blokeatuta dagoenean (2 s) edo ezer egiteko ez dagoenean CPU osoa ez erretzeko,
// eta IDLE atazak (memoria askatzea) exekutatu ahal izateko. 10 ms baino gutxiago: ez du ezer atzeratzen.
constexpr uint32_t BUKLE_ATSEDENA_MS = 5;

constexpr uint32_t SERIE_BAUDIOA = 115200;

// NVS idazketak huts egin ondoren, gorde gabekoa berriz saiatzeko tartea: ez bukle bakoitzean (5 ms), flasha eta
// bukleko denbora ez xahutzeko.
constexpr uint32_t NVS_BERRIZ_TARTEA_MS = 60000;

// sarea_begiztatu() hau baino gehiago blokeatu bada (pakete erdi bat), bueltako eragiketa motela izan da.
constexpr uint32_t ERAGIKETA_MOTELA_MS = 1000;

// Eguneko abisu-kontua RTC memorian: berrabiarazte propioan, watchdog-ean eta panikoan irauten du (ez argia
// itzaltzean). Horrela berrabiarazte-begizta batek ezin ditu egunean ABISU_MAX_EGUNEKO baino gehiago bidali.
// 32 biteko eremuak: RTC memoria hitzez irakurtzen da. Plakan EGIAZTATU GABE.
constexpr uint32_t ABISU_RTC_MAGIA = 0x54584142;   // «TXAB»: RTC-ko zaborra baliozko kontutzat ez hartzeko
struct AbisuKontuaRtc {
    uint32_t magia;
    int32_t eguna_kodea;
    uint32_t kopurua;
};

// Abisuen ilara ere RTC memorian, arrazoi beragatik: 30 min-ko berrabiaraztean (konexiorik_ez) bidali gabeko abisuak
// galtzen ziren, «Pastorea berriz piztuta» barne (plakan ikusia, 2026-12-19). Argia itzaltzean bai, galtzen dira.
constexpr uint32_t ABISU_ILARA_RTC_MAGIA = 0x54584149;   // «TXAI»
struct AbisuIlaraRtc {
    uint32_t magia;
    uint32_t kopurua;
    char testuak[ABISU_ILARA_LUZERA][ABISU_TESTU_MAX_BYTE];
};

// ============================================================================
// Sentsoreak: hemen irakurtzen den bakarra wifiaren seinalea da
// ============================================================================

// egoera_argitaratu()-k balioak[0] = wifiaren RSSI jartzen du. Sentsore berri bat SENTSOREAK-en gehitzen bada,
// hemen idatzi behar da nola irakurtzen den; bestela JSON-ak 0 jarriko luke isilik.
static_assert(SENTSORE_KOPURUA == 1 && testu_berdinak(SENTSOREAK[0].id, "wifi"),
              "SENTSOREAK aldatu da: Txabola_03.ino-ko egoera_argitaratu()-n idatzi sentsore berri bakoitza nola irakurtzen den "
              "(balioak[i]) eta gero aldatu static_assert hau");

// ============================================================================
// Egoera globala (pilan ez: loopTask-en pila 8 KB da)
// ============================================================================

// Oilategiaren kokapena (ARGIA ordutegiak). Sekretua da: sekretuak.h gitetik kanpo dago.
static const Kokapena KOKAPENA = {KOKAPENA_LAT, KOKAPENA_LON};
static ReleGordea gordea[RELE_KOPURUA];       // errele bakoitzaren egoera nahia, ordutegia eta azken aldaketa
static Erregistroa erregistroa;                // gertaeren eraztuna (30)
static Abiarazteak abiarazteak;                // abiarazte-zenbakia, berrabiarazte jarraiak, hurrengo berrabiaraztearen motiboa
static Konexioa konexioa;                      // zaintza.cpp-ren barne-egoera

// JSON guztiak buffer berean idazten dira, banan-banan (argitaratu() sinkronoa da). 4608 byte: pilan ez sartzeko.
static char json_bufferra[MEZU_MAX_BYTE];

static bool biltegi_errorea = false;           // abiarazte osoan irauten du; egoera JSON-ean doa
static bool biltegi_abisatuta = false;         // BILTEGI_ERROREA gertaera eta abisua abiarazte bakoitzean behin
static bool biltegi_gertaera_falta = false;    // errorea erregistroa kargatu aurretik gertatu bada, gero idazten da
static bool erregistroa_kargatuta = false;
static bool erregistroa_gordetzeko = false;    // gertaera berririk badago NVS-ra idatzi gabe
static bool erregistroa_argitaratzeko = true;  // gertaera berririk badago MQTT-ra bidali gabe
static bool egoera_aldatuta = true;            // egoera JSON-a berriz argitaratu behar da
static uint32_t azken_egoera_ms = 0;
static bool mqtt_zegoen = false;
static bool ordua_zegoen = false;              // abiarazte honetan ordua baliozkoa izan den (ikus ORDUA_LORTUA)
static bool watchdog_aktibo = false;
static int32_t mqtt_eten_arrazoia = 0;         // PubSubClient::state() konexioa galdu den unean (konektatzean 0 bihurtzen da)
static uint32_t latidoa_azken_ms = 0;          // latidoa_bidali() azken deiaren unea (huts egin badu ere)
static bool latidoa_behin_bidalia = false;     // abiarazte honetan latido-deirik egin den

// Errele bakoitzaren azken saiakera: rele_ezarri() blokeatuta badago (< 2 s), ez da sekula bukle bakoitzean saiatzen,
// bestela serie-mezua milaka aldiz idatziko litzateke.
static uint32_t rele_saiakera_ms[RELE_KOPURUA];
static bool rele_saiakera_egina[RELE_KOPURUA];
static uint32_t itzalita_abisu_ms[RELE_KOPURUA];   // «itzalita» azkenekoz noiz abisatu den; 0 = abiaraztea (hark ere esaten du)

// Abisuen ilara, RTC memorian (AbisuIlaraRtc). 0. posizioa = hurrengoa bidaltzeko. setup()-ek baliozkotzen du.
static RTC_NOINIT_ATTR AbisuIlaraRtc abisu_ilara_rtc;
static auto& abisu_ilara = abisu_ilara_rtc.testuak;
static uint32_t& abisu_kopurua = abisu_ilara_rtc.kopurua;
static uint8_t abisu_saiakerak = 0;            // lehen abisuarekin egindako saiakerak
static uint32_t abisu_azken_saiakera_ms = 0;
static RTC_NOINIT_ATTR AbisuKontuaRtc abisu_kontua_rtc;   // egunean 20 gehienez (abisua_onartu); setup()-ek baliozkotzen du

// NVS-ra idatzi gabekoak (idazketak huts egin du): gorde_gabekoak_gorde()-k berriz saiatzen ditu.
static bool rele_gordetzeko[RELE_KOPURUA];
static bool nvs_huts_egin_du = false;
static uint32_t nvs_azken_hutsegitea_ms = 0;

// ============================================================================
// Laguntzaileak
// ============================================================================

// Abiaraztetik igarotako segundoak. esp_timer 64 bitekoa da; millis()/1000 32 bitekoa eta 49 egunetan buelta ematen du.
static uint32_t piztuta_s() {
    return static_cast<uint32_t>(esp_timer_get_time() / 1000000);
}

// Abisu bat ilaran uzten du (printf formatua). Beteta badago edo eguneko muga gaindituta badago, baztertzen da eta serietik esaten da.
static void abisua_gehitu(const char* formatua, ...) __attribute__((format(printf, 1, 2)));
static void abisua_gehitu(const char* formatua, ...) {
    char testua[ABISU_TESTU_MAX_BYTE];
    va_list argumentuak;
    va_start(argumentuak, formatua);
    vsnprintf(testua, sizeof(testua), formatua, argumentuak);
    va_end(argumentuak);

    if (abisu_kopurua >= ABISU_ILARA_LUZERA) {
        Serial.printf("[ino] abisuen ilara beteta (%u): abisu hau baztertu da: %s\n", ABISU_ILARA_LUZERA, testua);
        return;
    }
    AbisuKontua kontua = {};
    kontua.eguna_kodea = abisu_kontua_rtc.eguna_kodea;
    kontua.kopurua = static_cast<uint8_t>(abisu_kontua_rtc.kopurua);
    const bool onartua = abisua_onartu(&kontua, ordua_utc_s());
    abisu_kontua_rtc.eguna_kodea = kontua.eguna_kodea;
    abisu_kontua_rtc.kopurua = kontua.kopurua;
    if (!onartua) {
        Serial.printf("[ino] eguneko abisu muga (%u) gaindituta: abisu hau baztertu da: %s\n", ABISU_MAX_EGUNEKO, testua);
        return;
    }
    strcpy(abisu_ilara[abisu_kopurua], testua);   // testua ez da ABISU_TESTU_MAX_BYTE baino luzeagoa (vsnprintf-ek mozten du)
    abisu_kopurua++;
}

// Tenporizadorearen segurtasun-abisuak (5 min lehenago eta berriz piztean): ilararen hasieran, eta ez dira eguneko
// mugan (ABISU_MAX_EGUNEKO) kontatzen: ezin dira ohiko abisuek bete duten muga batengatik galdu (esi elektrikoa).
// Informatzeko bakarrik dira: errelea ez dute inoiz atzeratzen, bidali ala ez.
// Tenporizadorearen aurre-abisua: «<izena> HH:MMan berriz piztuko da (tenporizadorea)». Amaierako ordua dakar, ez «5 min
// barru»: tenporizadorea 5 min baino laburragoa bada, abisua berehala ateratzen da eta «5 min» gezurra litzateke.
#define AURRE_ABISU_AMAIERA " berriz piztuko da (tenporizadorea)"
// Egoera-abisuak (abisatu_berriz_piztean duten erreleak): «<izena> itzalita» (pinak_berdindu, segurtasun-berrikuspena H2)
// eta «<izena> berriz piztuta: …» (tenporizadorearen amaiera). Berri batek zaharrak kentzen ditu: sarerik gabe pilatuz gero,
// mugikorrak ezin du azkena ez den egoera bat jaso azkena balitz bezala.
#define ITZALITA_AMAIERA " itzalita"
#define ORAINDIK_ITZALITA " oraindik" ITZALITA_AMAIERA   // amaiera bera: piztean edo errepikatzean zaharra ilaratik kentzen da
#define BERRIZ_PIZTUTA_AMAIERA " berriz piztuta: tenporizadorea amaitu da"

// Errele baten «<izena> …<amaiera>» abisu guztiak kentzen ditu ilaratik (bidali gabeak). Lehena bazen, bere saiakerak ere bai.
// Aurre-abisuan ordua testuan dagoenez, izenaz eta amaieraz bilatzen da: tenporizadore zahar baten abisua ere kentzen du.
static void rele_abisuak_kendu(const char* izena, const char* amaiera) {
    const size_t izen_luzera = strlen(izena);
    const size_t amaiera_luzera = strlen(amaiera);
    for (uint8_t j = 0; j < abisu_kopurua;) {
        const char* t = abisu_ilara[j];
        const size_t n = strlen(t);
        const bool berea = n >= izen_luzera + amaiera_luzera && strncmp(t, izena, izen_luzera) == 0 && t[izen_luzera] == ' ' &&
                           strcmp(t + n - amaiera_luzera, amaiera) == 0;
        if (!berea) { j++; continue; }
        memmove(abisu_ilara[j], abisu_ilara[j + 1], sizeof(abisu_ilara[0]) * (abisu_kopurua - j - 1));
        abisu_kopurua--;
        if (j == 0) { abisu_saiakerak = 0; }
    }
}

static void abisua_gehitu_lehentasunez(const char* formatua, ...) __attribute__((format(printf, 1, 2)));
static void abisua_gehitu_lehentasunez(const char* formatua, ...) {
    char testua[ABISU_TESTU_MAX_BYTE];
    va_list argumentuak;
    va_start(argumentuak, formatua);
    vsnprintf(testua, sizeof(testua), formatua, argumentuak);
    va_end(argumentuak);

    // Kopia batean probatzen da, benetako kontagailua ez ukitzeko: hemen jakiteko bakarrik, serietik esateko.
    AbisuKontua kontua = {};
    kontua.eguna_kodea = abisu_kontua_rtc.eguna_kodea;
    kontua.kopurua = static_cast<uint8_t>(abisu_kontua_rtc.kopurua);
    if (!abisua_onartu(&kontua, ordua_utc_s())) {
        Serial.printf("[ino] eguneko abisu muga (%u) beteta, baina segurtasun-abisu hau bidaliko da: %s\n", ABISU_MAX_EGUNEKO, testua);
    }
    if (abisu_kopurua >= ABISU_ILARA_LUZERA) {
        Serial.printf("[ino] abisuen ilara beteta (%u): azkena baztertu da: %s\n", ABISU_ILARA_LUZERA, abisu_ilara[abisu_kopurua - 1]);
        abisu_kopurua--;
    }
    memmove(abisu_ilara[1], abisu_ilara[0], sizeof(abisu_ilara[0]) * abisu_kopurua);
    strcpy(abisu_ilara[0], testua);   // vsnprintf-ek ABISU_TESTU_MAX_BYTE-ra mozten du
    abisu_kopurua++;
    abisu_saiakerak = 0;              // lehen abisua beste bat da orain: bere saiakerak hutsetik
    Serial.printf("[ino] segurtasun-abisua ilararen hasieran: %s\n", testua);
}

static void gertaera_gehitu(GertaeraMota mota, int16_t xehetasuna, uint32_t iraupena_s) {
    Gertaera g = {};
    g.ordua_s = ordua_utc_s();
    g.abiaraztea = abiarazteak.zenbakia;
    g.piztuta_s = piztuta_s();
    g.mota = mota;
    g.kopurua = 1;
    g.xehetasuna = xehetasuna;
    g.iraupena_s = iraupena_s;
    erregistroa_gehitu(&erregistroa, g);
    erregistroa_gordetzeko = true;
    erregistroa_argitaratzeko = true;
}

static void biltegi_gertaera_idatzi() {
    if (biltegi_gertaera_falta && erregistroa_kargatuta) {
        biltegi_gertaera_falta = false;
        gertaera_gehitu(GertaeraMota::BILTEGI_ERROREA, 0, 0);
    }
}

// NVS-ko funtzio bool bakoitzaren emaitza hemendik pasatzen da. false → bandera (abiarazte osoan) eta,
// abiarazte honetan lehen aldiz, gertaera eta abisua.
static void biltegi_ok(bool ondo) {
    if (ondo) { return; }
    biltegi_errorea = true;
    egoera_aldatuta = true;
    if (biltegi_abisatuta) { return; }
    biltegi_abisatuta = true;
    biltegi_gertaera_falta = true;
    Serial.println("[ino] NVS errorea: egoera ez da gordetzen. Begiratu flasha (Erase All Flash egin ondoren ere gerta daiteke).");
    abisua_gehitu("Memoria (NVS) errorea: egoera ez da gordetzen");
    biltegi_gertaera_idatzi();
}

static void nvs_hutsegitea_apuntatu() {
    nvs_huts_egin_du = true;
    nvs_azken_hutsegitea_ms = millis();
}

// Huts eginez gero gorde gabe geratzen da eta gorde_gabekoak_gorde()-k berriz saiatzen du: bestela «itzali» agindu bat
// RAMean bakarrik geratuko litzateke, eta argia joan eta etortzean errelea aurreko egoerara itzuliko litzateke.
static void rele_gorde(uint8_t indizea) {
    const bool ondo = rele_gordea_idatzi(RELEAK[indizea].id, gordea[indizea]);
    rele_gordetzeko[indizea] = !ondo;
    if (!ondo) { nvs_hutsegitea_apuntatu(); }
    biltegi_ok(ondo);
}

static void erregistroa_gorde() {
    const bool ondo = erregistroa_idatzi(erregistroa);
    erregistroa_gordetzeko = !ondo;   // biltegi_ok()-ek gertaera berri bat gehitu dezake: orduan berriz true
    if (!ondo) { nvs_hutsegitea_apuntatu(); }
    biltegi_ok(ondo);
}

// Gertaera berriak berehala gordetzen dira; idazketa batek huts egin ondoren, NVS_BERRIZ_TARTEA_MS-an behin gehienez.
static void gorde_gabekoak_gorde() {
    if (nvs_huts_egin_du && (millis() - nvs_azken_hutsegitea_ms) < NVS_BERRIZ_TARTEA_MS) { return; }
    nvs_huts_egin_du = false;
    for (uint8_t i = 0; i < RELE_KOPURUA; i++) {
        if (rele_gordetzeko[i]) { rele_gorde(i); }
    }
    if (erregistroa_gordetzeko) { erregistroa_gorde(); }
}

// -1 (ordurik ez) → ALDAKETA_EZEZAGUNA: ordua datorrenean bukleak «orain» bihurtzen du.
static int64_t aldaketa_instantea(int64_t orain_s) {
    return orain_s == -1 ? ALDAKETA_EZEZAGUNA : orain_s;
}

// ============================================================================
// setup()
// ============================================================================

// Abiarazte-motiboa esp_reset_reason()-etik. Ez dago egiaztatuta plakako EN botoiak POWERON ematen duen
// (P1 proban begiratu: jakin behar dugu «argia» agertzen den EN sakatzean).
static AbiarazteMotiboa abiarazte_motiboa_zehaztu(esp_reset_reason_t arrazoia, int16_t hurrengo_motiboa) {
    switch (arrazoia) {
        case ESP_RST_POWERON:   return AbiarazteMotiboa::ARGIA;
        case ESP_RST_SW:        // ESP.restart(): propio egin bada, aurretik motiboa apuntatu zen
            return hurrengo_motiboa != 0 ? static_cast<AbiarazteMotiboa>(hurrengo_motiboa) : AbiarazteMotiboa::SOFTWAREA;
        case ESP_RST_PANIC:     return AbiarazteMotiboa::PANIKOA;
        case ESP_RST_INT_WDT:
        case ESP_RST_TASK_WDT:
        case ESP_RST_WDT:       return AbiarazteMotiboa::WATCHDOG;
        case ESP_RST_BROWNOUT:  return AbiarazteMotiboa::TENTSIO_BAXUA;
        default:                return AbiarazteMotiboa::EZEZAGUNA;
    }
}

static const char* irakurketa_testua(IrakurketaEmaitza e) {
    switch (e) {
        case IrakurketaEmaitza::ONDO: return "ONDO";
        case IrakurketaEmaitza::MIGRATUTA: return "MIGRATUTA";
        case IrakurketaEmaitza::HUTSIK: return "HUTSIK";
        case IrakurketaEmaitza::ILEGIBLEA: return "ILEGIBLEA";
    }
    return "?";
}

// Errele baten egoera NVS-tik berreskuratzen du (PLAN.md-ko taula). Errele guztiak berdin, pastorea barne.
// Serietik emaitza ematen du: P1 eta P3 probetan begiratzen da (lehen abiaraztea eta argia itzuli ondoren).
static void rele_berreskuratu(uint8_t indizea) {
    const ReleDeskribapena& r = RELEAK[indizea];
    ReleGordea& g = gordea[indizea];
    const IrakurketaEmaitza emaitza = rele_gordea_irakurri(r.id, &g);
    Serial.printf("[ino] %s: NVS %s", r.id, irakurketa_testua(emaitza));

    if (emaitza == IrakurketaEmaitza::ONDO || emaitza == IrakurketaEmaitza::MIGRATUTA) {
        Serial.printf(" -> %s, ordutegia %s, %u tarte\n", g.piztuta ? "piztuta" : "itzalita",
                      g.ordutegia.gaituta ? "gaituta" : "desgaituta", static_cast<unsigned>(g.ordutegia.kopurua));
        if (emaitza == IrakurketaEmaitza::MIGRATUTA) { rele_gorde(indizea); }   // bertsio berrian berriz gorde
        return;
    }
    Serial.println();

    // HUTSIK (lehen abiaraztea) edo ILEGIBLEA: taulako egoera lehenetsia, ordutegirik gabe.
    // ILEGIBLEA denean memoria-errorea ere bada.
    if (emaitza == IrakurketaEmaitza::ILEGIBLEA) { biltegi_ok(false); }
    g = ReleGordea{};
    g.bertsioa = RELE_GORDEA_BERTSIOA;
    g.piztuta = r.lehenetsia_piztuta;
    g.azken_aldaketa_s = ALDAKETA_EZEZAGUNA;
    rele_gorde(indizea);   // gorde gabe, abiarazte bakoitzak gertaera eta abisu bera errepikatuko luke
    gertaera_gehitu(GertaeraMota::LEHENETSIA, indizea, 0);
    abisua_gehitu("%s errelea egoera lehenetsian jarri da (%s)", r.izena, r.lehenetsia_piztuta ? "piztuta" : "itzalita");
    Serial.printf("[ino] %s: NVS hutsik edo irakurezina; egoera lehenetsia (%s), ordutegirik gabe.\n",
                  r.id, r.lehenetsia_piztuta ? "piztuta" : "itzalita");
}

// TWDT-a ESP-IDF-k abiarazten du setup() baino lehen, beraz esp_task_wdt_reconfigure erabili behar da (ez init):
//  - sdkconfig (esp32-libs/3.3.12/sdkconfig:1727-1730): CONFIG_ESP_TASK_WDT_EN=y, CONFIG_ESP_TASK_WDT_INIT=y,
//    CONFIG_ESP_TASK_WDT_TIMEOUT_S=5, CONFIG_ESP_TASK_WDT_PANIC=y; idle atazaren zaintza: CHECK_IDLE_TASK_CPU0=y (1731).
//    INIT=y esan nahi du sistemak berak deitzen duela esp_task_wdt_init abiaraztean; bigarren init → ESP_ERR_INVALID_STATE
//    (esp_task_wdt.h:44).
//  - Arduino nukleoak ez du bukle-ataza gehitzen modu lehenetsian: cores/esp32/main.cpp:111 «loopTaskWDTEnabled = false»
//    eta :79 «if (loopTaskWDTEnabled) esp_task_wdt_reset()». Beraz hemen esp_task_wdt_add(NULL) eta bukleko amaieran reset.
// Denbora (60 s) TWDT osoarena da: CPU0-ren idle atazarena ere bai (zaintza lasaiagoa, baina bukleak du helburua).
// Sare-urrats bakoitzaren ondoren deitzen da, ez bueltaren amaieran bakarrik: urrats bakoitzak bere muga du
// (MQTT_KONEXIO_MAX_S, NTFY_MAX_MS), baina DNS-ak ez du bere mugarik, eta bueltako guztien batura 60 s-ra hurbil
// daiteke. Horrela watchdog-ak urrats bakar bat blokeatuta geratzen denean bakarrik berrabiarazten du.
static void watchdog_elikatu() {
    if (watchdog_aktibo) { esp_task_wdt_reset(); }
}

static void watchdog_prestatu() {
    esp_task_wdt_config_t konfigurazioa = {};
    konfigurazioa.timeout_ms = WATCHDOG_S * 1000;
    konfigurazioa.idle_core_mask = 0;
#if CONFIG_ESP_TASK_WDT_CHECK_IDLE_TASK_CPU0
    konfigurazioa.idle_core_mask |= (1u << 0);   // sdkconfig-ek bezala utzi
#endif
#if CONFIG_ESP_TASK_WDT_CHECK_IDLE_TASK_CPU1
    konfigurazioa.idle_core_mask |= (1u << 1);
#endif
    konfigurazioa.trigger_panic = true;          // berrabiarazi egiten du; egoera NVS-n dago

    const esp_err_t errorea = esp_task_wdt_reconfigure(&konfigurazioa);
    if (errorea != ESP_OK) {
        // 5 s-ko defektuzko denborarekin bukle-ataza ez gehitzea hobe: MQTT-k 15 s har ditzake eta etengabe berrabiaraziko luke.
        Serial.printf("[ino] watchdog-a ezin da berrikusi (esp_err %d): bukleko zaintzarik gabe. Begiratu nukleoaren sdkconfig-a.\n",
                      static_cast<int>(errorea));
        return;
    }
    const esp_err_t gehitu_errorea = esp_task_wdt_add(nullptr);   // nullptr = ataza hau (loopTask)
    if (gehitu_errorea != ESP_OK) {
        Serial.printf("[ino] bukle-ataza ezin da watchdog-ean gehitu (esp_err %d): zaintzarik gabe.\n",
                      static_cast<int>(gehitu_errorea));
        return;
    }
    watchdog_aktibo = true;
}

void setup() {
    // 1. Serie portua lehenengo, releak_hasieratu()-ren mezuak ez galtzeko; gero errele guztiak APAGATUTA.
    Serial.begin(SERIE_BAUDIOA);
    releak_hasieratu();
    Serial.println("\n[ino] Txabola_03 abiarazten");
    if (KOKAPENA.lat == 0.0 && KOKAPENA.lon == 0.0) {
        Serial.println("[ino] KOKAPENA_LAT/LON = 0: sekretuak.h-n bete, bestela ARGIA ordutegiak ez du zentzurik");
    }

    // Abisu-kontua, edozein abisu baino lehen (biltegi_ok-ek bat sor dezake). Argia itzuli bada, RTC-koa zaborra da.
    if (esp_reset_reason() == ESP_RST_POWERON || abisu_kontua_rtc.magia != ABISU_RTC_MAGIA ||
        abisu_kontua_rtc.kopurua > ABISU_MAX_EGUNEKO) {
        abisu_kontua_rtc = AbisuKontuaRtc{ABISU_RTC_MAGIA, 0, 0};
    }
    if (esp_reset_reason() == ESP_RST_POWERON || abisu_ilara_rtc.magia != ABISU_ILARA_RTC_MAGIA ||
        abisu_ilara_rtc.kopurua > ABISU_ILARA_LUZERA) {
        abisu_ilara_rtc.magia = ABISU_ILARA_RTC_MAGIA;
        abisu_ilara_rtc.kopurua = 0;
    }
    for (uint8_t j = 0; j < ABISU_ILARA_LUZERA; j++) {
        abisu_ilara[j][ABISU_TESTU_MAX_BYTE - 1] = '\0';   // RTC-ko zabor erdi-baliozkoak ezin du strcpy/strcmp-a luzatu
    }
    if (abisu_kopurua > 0) {
        Serial.printf("[ino] berrabiarazte aurreko %lu abisu bidaltzeko daude\n", static_cast<unsigned long>(abisu_kopurua));
    }

    // 2. NVS. Hemendik aurrera funtzio bool bakoitzaren emaitza biltegi_ok()-etik pasatzen da.
    biltegi_ok(biltegia_hasieratu());

    // 3. Abiarazte-zenbakia eta motiboa
    Abiarazteak a = {};   // irakurketak huts egiten badu, zeroak
    biltegi_ok(abiarazteak_irakurri(&a));
    a.zenbakia++;
    const esp_reset_reason_t arrazoia = esp_reset_reason();
    const AbiarazteMotiboa motiboa = abiarazte_motiboa_zehaztu(arrazoia, a.hurrengo_motiboa);
    a.hurrengo_motiboa = 0;
    biltegi_ok(abiarazteak_idatzi(a));
    abiarazteak = a;
    Serial.printf("[ino] abiaraztea #%lu, motiboa: %s (esp_reset_reason = %d)\n", static_cast<unsigned long>(abiarazteak.zenbakia),
                  abiarazte_motiboa_testua(static_cast<int16_t>(motiboa)), static_cast<int>(arrazoia));

    // 4. Erregistroa
    if (!erregistroa_irakurri(&erregistroa)) { erregistroa = Erregistroa{}; biltegi_ok(false); }
    erregistroa_kargatuta = true;
    biltegi_gertaera_idatzi();   // erregistroa irakurri aurretik NVS-ak huts egin badu, gertaera orain idazten da

    // 5. Erreleak: NVS-ko egoera berreskuratu eta pinetan jarri
    for (uint8_t i = 0; i < RELE_KOPURUA; i++) {
        rele_berreskuratu(i);
        // Lehen aldaketa ez da inoiz blokeatzen (releak.cpp), beraz hemen beti jartzen da.
        if (!rele_ezarri(i, gordea[i].piztuta, millis())) {
            Serial.printf("[ino] %s errelea ezin izan da jarri; bukleak berriz saiatuko da.\n", RELEAK[i].id);
        }
        // Berrabiarazte aurreko egoera-abisu bat RTC ilaran zaharkituta gera daiteke (pinak_berdindu-ren garbiketa ez da hemendik pasatzen)
        if (RELEAK[i].abisatu_berriz_piztean) {
            rele_abisuak_kendu(RELEAK[i].izena, gordea[i].piztuta ? ITZALITA_AMAIERA : BERRIZ_PIZTUTA_AMAIERA);
        }
    }

    // 6. Abiarazte-gertaera eta abisua; erregistroa gorde
    gertaera_gehitu(GertaeraMota::ABIARAZTEA, static_cast<int16_t>(motiboa), 0);
    // Berrabiaraztea tenporizadore baten erdian izan bada ere, abisuak dio pastorea nola geratu den (Codex, 3. fasea):
    // horrela ez dago hesiak korrontea berreskuratzeko modurik inork jakin gabe.
    char egoerak[48] = "";
    for (uint8_t i = 0; i < RELE_KOPURUA; i++) {
        if (!RELEAK[i].abisatu_berriz_piztean) { continue; }
        const size_t n = strlen(egoerak);
        snprintf(egoerak + n, sizeof(egoerak) - n, ". %s: %s", RELEAK[i].izena, gordea[i].piztuta ? "piztuta" : "itzalita");
    }
    abisua_gehitu("Txabola abiarazi da: %s (#%lu)%s", abiarazte_motiboa_testua(static_cast<int16_t>(motiboa)),
                  static_cast<unsigned long>(abiarazteak.zenbakia), egoerak);
    erregistroa_gorde();

    // 7. Konexioaren egoera; berrabiarazte jarraien kontagailua NVS-tik
    konexioa = Konexioa{};
    konexioa.segidako_berrabiarazteak = abiarazteak.segidako_berrabiarazteak;

    // 8. Sarea (ez du konektatzen: bukleak egiten du)
    sarea_hasieratu();

    // Ordua abiaraztean baliozkoa bada (ESP.restart()-ek hura gordetzen du, egiaztatu gabe), ez dago ORDUA_LORTUA gertaerarik.
    ordua_zegoen = ordua_utc_s() != -1;
    azken_egoera_ms = millis() - EGOERA_TARTEA_MS;   // lehen bueltan ordua serieratzeko

    // 9. Watchdog-a, setup() amaitu aurretik: hemendik aurrera buklea 60 s baino gehiago blokeatzen bada, berrabiarazi egiten da.
    watchdog_prestatu();
    Serial.println("[ino] setup amaituta");
}

// ============================================================================
// loop(): lehenik itxaroten ez duena (aginduak, ordutegiak, pinak), gero sarea
// ============================================================================

static void erantzuna_argitaratu(const char* gaia, AginduErrorea errorea) {
    const size_t luzera = erantzuna_json_idatzi(json_bufferra, sizeof(json_bufferra), gaia, errorea);
    if (luzera == 0) {
        Serial.println("[ino] erantzuna ez da sartzen bufferrean edo agindua ONDO zen; ez da argitaratu.");
        return;
    }
    if (!argitaratu(GAIA_ERANTZUNA, json_bufferra, false)) {
        Serial.println("[ino] erantzuna ezin izan da argitaratu (MQTT konexiorik ez?).");
    }
}

// 1. MQTT-tik iritsitako aginduak. Egoera nahia bakarrik aldatzen da: pinak berdintzeko pausoak jartzen ditu.
static void aginduak_prozesatu(int64_t orain_s) {
    JasotakoMezua m;
    while (mezua_atera(&m)) {
        Agindua ag;
        const AginduErrorea errorea = agindua_irakurri(m.gaia, m.edukia, m.luzera_byte, RELEAK, RELE_KOPURUA, orain_s, &ag);
        if (errorea != AginduErrorea::ONDO) {
            Serial.printf("[ino] agindua baztertu da (gaia: '%s', errorea: %d)\n", m.gaia, static_cast<int>(errorea));
            erantzuna_argitaratu(m.gaia, errorea);
            continue;
        }
        ReleGordea& g = gordea[ag.rele_indizea];
        if (ag.mota == AginduMota::EGOERA && ag.iraupena_s > 0) {
            // Ordua beti dago hemen (agindua_irakurri-k ORDURIK_EZ ematen du bestela). hasi()-k egoera eta azken aldaketa jartzen ditu.
            tenporizadorea_hasi(&g.tenporizadorea, &g.piztuta, &g.azken_aldaketa_s, ag.piztu, orain_s, ag.iraupena_s);
            gertaera_gehitu(GertaeraMota::TENPORIZADOREA_HASI, ag.rele_indizea, ag.iraupena_s);
            Serial.printf("[ino] tenporizadorea hasi da: %s %s %lu s\n", RELEAK[ag.rele_indizea].id,
                          ag.piztu ? "piztuta" : "itzalita", static_cast<unsigned long>(ag.iraupena_s));
        } else if (ag.mota == AginduMota::EGOERA) {
            // Tenporizadorea bertan behera uzteak ere aldaketa da («1 h itzalita» → «itzalita»); bestela, agindu errepikatuek ez dute erregistroa betetzen.
            if (g.tenporizadorea.aktiboa || g.piztuta != ag.piztu) {
                gertaera_gehitu(ag.piztu ? GertaeraMota::ESKUZ_PIZTU : GertaeraMota::ESKUZ_ITZALI, ag.rele_indizea, 0);
            }
            tenporizadorea_utzi(&g.tenporizadorea);   // eskuzko agindu batek tenporizadorea bertan behera uzten du
            g.piztuta = ag.piztu;   // egoera bakarrik; ordutegiak ez du ezer aldatzen
            // Agindu bat «orain» apuntatzen da, ordutegiaren hurrengo aldaketa arte agintzeko (PLAN.md: «azken aldaketak agintzen du»).
            g.azken_aldaketa_s = aldaketa_instantea(orain_s);
        } else {
            // Ordutegi berria hurrengo aldaketan hasten da agintzen. Ordua beti dago hemen (bestela ORDURIK_EZ).
            ordutegi_berria_ezarri(&g.tenporizadorea, &g.ordutegia, &g.piztuta, &g.azken_aldaketa_s, ag.ordutegia, orain_s, KOKAPENA);
        }
        rele_gorde(ag.rele_indizea);
        egoera_aldatuta = true;
        Serial.printf("[ino] agindua onartu da: %s %s\n", RELEAK[ag.rele_indizea].id,
                      ag.mota == AginduMota::EGOERA ? (ag.piztu ? "piztu" : "itzali") : "ordutegia");
    }
}

// ARGIA moduko lehen ebaluazioan, eguzkia_kalkulatu-k zenbat tardatzen duen neurtzen da (double softwarez doa ESP32-n).
static void eguzkia_neurtu(int64_t orain_s) {
    static bool neurtuta = false;
    if (neurtuta) { return; }
    neurtuta = true;
    const OrduLokala o = utc_lokalera(orain_s);
    const uint32_t hasiera_us = micros();
    const EguzkiOrduak eo = eguzkia_kalkulatu(o.urtea, o.hila_1_12, o.eguna_1_31, KOKAPENA);
    const uint32_t iraupena_us = micros() - hasiera_us;
    Serial.printf("[ino] eguzkia_kalkulatu: %lu us (baliozkoa: %d)\n", static_cast<unsigned long>(iraupena_us), eo.baliozkoa ? 1 : 0);
}

// 2. Ordutegiak eta tenporizadoreak. Ordua badago bakarrik; ordurik gabe errele nahiak ez du aldatzen.
// Tenporizadorea aktibo dagoen bitartean, errele horren ordutegia ez da ebaluatzen.
static void ordutegiak_ebaluatu(int64_t orain_s) {
    if (orain_s == -1) { return; }
    // Segundoan behin nahikoa da (ordua segundoka aldatzen da): ARGIA moduan eguzkia 8 dataz kalkulatzen da ebaluazio
    // bakoitzean, eta 5 ms-ko bukle bakoitzean egiteak CPUa alferrik hartuko luke (Codex, 3. fasea).
    static int64_t azken_ebaluazioa_s = -1;
    if (orain_s == azken_ebaluazioa_s) { return; }
    azken_ebaluazioa_s = orain_s;
    for (uint8_t i = 0; i < RELE_KOPURUA; i++) {
        ReleGordea& g = gordea[i];
        if (g.azken_aldaketa_s == ALDAKETA_EZEZAGUNA) {
            // Ordurik gabe egindako aldaketa: ordua iritsi da, orain hura «orain» bihurtzen da.
            g.azken_aldaketa_s = orain_s;
            rele_gorde(i);
        }
        if (g.ordutegia.mota == OrdutegiMota::ARGIA) { eguzkia_neurtu(orain_s); }

        // «Berriz piztuta» abisua: tenporizadoreak itzalita zeukan, eta amaitu ondoren ordutegiak/aurreko egoerak piztuta uzten du.
        bool berriz_piztu_abisua = false;
        if (g.tenporizadorea.aktiboa) {
            // Ordua atzera zuzendu bada (NTP), amaiera 24 h baino urrunago gera daiteke: mugatu (segurtasun-berrikuspena H3)
            if (g.tenporizadorea.amaiera_s - orain_s > static_cast<int64_t>(TENPORIZADORE_MAX_S)) {
                g.tenporizadorea.amaiera_s = orain_s + TENPORIZADORE_MAX_S;
                rele_gorde(i);
            }
            const bool ondoren = tenporizadorea_ondoren(g.tenporizadorea, g.ordutegia, KOKAPENA);
            const bool tenporizadorea_itzalita = !g.tenporizadorea.piztuta;   // amaitzean desaktibatzen da, baina eremua ez da aldatzen
            const TenporizadoreEkintza e =
                tenporizadorea_ebaluatu(&g.tenporizadorea, &g.piztuta, &g.azken_aldaketa_s, ondoren, orain_s);
            if (e == TenporizadoreEkintza::ABISATU_AURRETIK) {
                const OrduLokala amaiera = utc_lokalera(g.tenporizadorea.amaiera_s);
                if (RELEAK[i].abisatu_berriz_piztean) {
                    abisua_gehitu_lehentasunez("%s %02ld:%02ldan" AURRE_ABISU_AMAIERA, RELEAK[i].izena,
                                               static_cast<long>(amaiera.ordua), static_cast<long>(amaiera.minutua));
                }
                Serial.printf("[ino] tenporizadorea: %s %02ld:%02ld-an amaitzen da\n", RELEAK[i].id,
                              static_cast<long>(amaiera.ordua), static_cast<long>(amaiera.minutua));
                rele_gorde(i);   // abisua_bidalita gordetzen da: berrabiarazteak ez du errepikatzen
                continue;
            }
            if (e == TenporizadoreEkintza::EZER_EZ) { continue; }
            // AMAITU: egoera aurrekora itzuli da; ordutegia ohi bezala ebaluatzen da behean.
            gertaera_gehitu(GertaeraMota::TENPORIZADOREA_AMAITU, i, 0);
            Serial.printf("[ino] tenporizadorea amaitu da: %s\n", RELEAK[i].id);
            berriz_piztu_abisua = RELEAK[i].abisatu_berriz_piztean && tenporizadorea_itzalita;
            rele_gorde(i);
            egoera_aldatuta = true;
        }

        const Ekintza ekintza = ordutegia_ebaluatu(g.ordutegia, orain_s, g.azken_aldaketa_s, KOKAPENA);
        if (ekintza != Ekintza::EZER_EZ) {
            const bool piztu = (ekintza == Ekintza::PIZTU);
            if (g.piztuta != piztu) {
                gertaera_gehitu(piztu ? GertaeraMota::ORDUTEGIAK_PIZTU : GertaeraMota::ORDUTEGIAK_ITZALI, i, 0);
            }
            g.piztuta = piztu;
            g.azken_aldaketa_s = orain_s;
            rele_gorde(i);
            egoera_aldatuta = true;
            Serial.printf("[ino] ordutegiak %s %s\n", RELEAK[i].id, g.piztuta ? "piztu du" : "itzali du");
        }
        // Ordutegiaren ondorengo egoera behin-betikoa da hemen: piztuta badago, abisua.
        if (berriz_piztu_abisua && g.piztuta) {
            // Aurre-abisua oraindik bidali gabe badago (internetik gabe), zaharkituta dago: ez bidali «berriz piztuta»-ren ondoren.
            rele_abisuak_kendu(RELEAK[i].izena, AURRE_ABISU_AMAIERA);
            rele_abisuak_kendu(RELEAK[i].izena, BERRIZ_PIZTUTA_AMAIERA);
            abisua_gehitu_lehentasunez("%s" BERRIZ_PIZTUTA_AMAIERA, RELEAK[i].izena);
        }
    }
}

// Pinak egoera nahiarekin berdintzen ditu (ordurik gabe ere). rele_ezarri false ematen badu (< 2 s), hurrengo saiakera 2 s barru.
static void pinak_berdindu() {
    for (uint8_t i = 0; i < RELE_KOPURUA; i++) {
        if (rele_piztuta(i) == gordea[i].piztuta) { continue; }
        const uint32_t orain_ms = millis();
        if (rele_saiakera_egina[i] && (orain_ms - rele_saiakera_ms[i]) < RELE_TARTE_MIN_MS) { continue; }
        rele_saiakera_egina[i] = true;
        rele_saiakera_ms[i] = orain_ms;
        if (rele_ezarri(i, gordea[i].piztuta, orain_ms)) {
            egoera_aldatuta = true;
            rele_saiakera_egina[i] = false;
            if (RELEAK[i].abisatu_berriz_piztean) {
                // Edozein bidetatik itzaltzean abisua (H2). Pizten bada, bidali gabeko «itzalita» zaharkituta dago.
                rele_abisuak_kendu(RELEAK[i].izena, ITZALITA_AMAIERA);
                if (!gordea[i].piztuta) {
                    rele_abisuak_kendu(RELEAK[i].izena, BERRIZ_PIZTUTA_AMAIERA);
                    abisua_gehitu_lehentasunez("%s" ITZALITA_AMAIERA, RELEAK[i].izena);
                    itzalita_abisu_ms[i] = orain_ms;
                }
            }
            Serial.printf("[ino] %s errelea %s (pina %u)\n", RELEAK[i].id, gordea[i].piztuta ? "PIZTUTA" : "ITZALITA",
                          static_cast<unsigned>(RELEAK[i].pina));
        }
    }
}

// Hesia itzalita ahaztu bada, ITZALITA_ABISU_TARTEA_MS-ro berriz abisatu, piztu arte. Ordurik gabe ere bai (ordutegirik gabe bezala).
static void itzalita_gogorarazi(int64_t orain_s) {
    for (uint8_t i = 0; i < RELE_KOPURUA; i++) {
        const uint32_t orain_ms = millis();
        if (!RELEAK[i].abisatu_berriz_piztean || rele_piztuta(i) || gordea[i].piztuta || gordea[i].tenporizadorea.aktiboa) { continue; }
        if ((orain_ms - itzalita_abisu_ms[i]) < ITZALITA_ABISU_TARTEA_MS) { continue; }
        itzalita_abisu_ms[i] = orain_ms;   // ordutegiak itzalita nahi badu ere: eguzkia ez da bukle bakoitzean (5 ms) kalkulatu behar
        if (!itzalita_ahaztuta(gordea[i].tenporizadorea, gordea[i].ordutegia, orain_s, KOKAPENA)) { continue; }
        rele_abisuak_kendu(RELEAK[i].izena, ITZALITA_AMAIERA);
        abisua_gehitu_lehentasunez("%s" ORAINDIK_ITZALITA, RELEAK[i].izena);
    }
}

// Ordua baliozkoa den lehen aldia abiarazte honetan.
static void ordua_lortu_kudeatu(int64_t orain_s) {
    if (ordua_zegoen || orain_s == -1) { return; }
    ordua_zegoen = true;
    gertaera_gehitu(GertaeraMota::ORDUA_LORTUA, 0, 0);
    const uint8_t aldatuak = erregistroa_orduak_zuzendu(&erregistroa, abiarazteak.zenbakia, orain_s, piztuta_s());
    Serial.printf("[ino] ordua lortu da; %u gertaerari ordua jarri zaie\n", aldatuak);
    egoera_aldatuta = true;
}

static void ordua_serieratu(int64_t orain_s) {
    if (orain_s == -1) {
        Serial.println("[ino] ordua: ezezaguna (NTP gabe)");
        return;
    }
    // P2 proba: hau mugikorrarekin konparatu (ordu lokala, CEST/CET).
    const OrduLokala o = utc_lokalera(orain_s);
    Serial.printf("[ino] ordua: %04d-%02d-%02d %02d:%02d:%02d %s | UTC %lld | azken NTP %lld\n",
                  static_cast<int>(o.urtea), static_cast<int>(o.hila_1_12), static_cast<int>(o.eguna_1_31),
                  static_cast<int>(o.ordua), static_cast<int>(o.minutua), static_cast<int>(o.segundoa),
                  o.udakoa ? "CEST" : "CET", static_cast<long long>(orain_s), static_cast<long long>(azken_ntp_s()));
}

static void egoera_argitaratu(int64_t orain_s) {
    // Estatikoa: EgoeraDatuak 1 KB baino handiagoa da eta loopTask-en pila 8 KB da. Ez da berrezartzen: errele bakoitzaren
    // eremu guztiak behean berridazten dira, eta gainerakoak ez dira irakurtzen (kopuruek mugatzen dute).
    static EgoeraDatuak d;   // > 1 KB: ez loopTask-en pilan (8 KB)
    d = EgoeraDatuak{};      // dei bakoitzean zerotik: aurreko argitalpeneko datu zaharrik ez
    d.releak = RELEAK;
    d.rele_kopurua = RELE_KOPURUA;
    for (uint8_t i = 0; i < RELE_KOPURUA; i++) {
        d.piztuta[i] = rele_piztuta(i);   // pinak benetan duena, ez nahia: app-ak baieztapena bakarrik ikusten du
        d.ordutegiak[i] = gordea[i].ordutegia;
        d.gaur_kopurua[i] = gaurko_leihoak(gordea[i].ordutegia, orain_s, KOKAPENA, d.gaur[i], GAUR_LEIHO_MAX);
        d.tenporizadoreak[i] = gordea[i].tenporizadorea;
        d.ondoren[i] = gordea[i].tenporizadorea.aktiboa && tenporizadorea_ondoren(gordea[i].tenporizadorea, gordea[i].ordutegia, KOKAPENA);
    }
    d.sentsoreak = SENTSOREAK;
    d.sentsore_kopurua = SENTSORE_KOPURUA;
    const int32_t rssi = rssi_dBm();
    d.balioak[0] = rssi == 0 ? NAN : static_cast<float>(rssi);   // 0 = wifirik ez → NaN → JSON-ean null
    d.ordua_s = orain_s;
    d.ntp_s = azken_ntp_s();
    d.piztuta_s = piztuta_s();
    d.eten_laburrak = konexioa.eten_laburrak;
    d.biltegi_errorea = biltegi_errorea;

    const size_t luzera = egoera_json_idatzi(json_bufferra, sizeof(json_bufferra), d);
    if (luzera == 0) {
        // Ez da gertatu behar (MEZU_MAX_BYTE kasu txarrerako neurtuta dago). Ez da ezer argitaratzen: app-ak egoera zaharra ikusiko du.
        Serial.println("[ino] egoera JSON-a ez da sartzen bufferrean (MEZU_MAX_BYTE) edo datu okerrak; ez da argitaratu.");
        return;
    }
    if (!argitaratu(GAIA_EGOERA, json_bufferra, true)) {
        Serial.println("[ino] egoera ezin izan da argitaratu; hurrengo aldian berriz.");
    }
}

static void erregistroa_argitaratu() {
    const size_t luzera = erregistroa_json_idatzi(json_bufferra, sizeof(json_bufferra), erregistroa);
    if (luzera == 0) {
        Serial.println("[ino] erregistroaren JSON-a ez da sartzen bufferrean (MEZU_MAX_BYTE); ez da argitaratu.");
        return;
    }
    if (!argitaratu(GAIA_ERREGISTROA, json_bufferra, true)) {
        Serial.println("[ino] erregistroa ezin izan da argitaratu; hurrengo konexioan berriz.");
    }
}

// Ilarako lehen abisua bidaltzen saiatzen da. Saiakera motelak (DNS + TLS, 10 s arte) ez dira bukle berean MQTT-rekin batzen.
static void abisuak_bidali(bool eragiketa_motela_egina) {
    if (abisu_kopurua == 0 || eragiketa_motela_egina || !wifi_konektatuta()) { return; }
    const uint32_t orain_ms = millis();
    if (abisu_saiakerak > 0 && (orain_ms - abisu_azken_saiakera_ms) < ABISU_SAIAKERA_TARTE_MS) { return; }

    abisu_azken_saiakera_ms = orain_ms;
    const bool bidalita = abisua_bidali(abisu_ilara[0]);
    if (!bidalita) { abisu_saiakerak++; }
    if (bidalita || abisu_saiakerak >= ABISU_SAIAKERAK) {
        if (!bidalita) {
            Serial.printf("[ino] abisua baztertu da %u saiakeraren ondoren: %s\n", ABISU_SAIAKERAK, abisu_ilara[0]);
        }
        memmove(abisu_ilara[0], abisu_ilara[1], sizeof(abisu_ilara[0]) * (abisu_kopurua - 1));
        abisu_kopurua--;
        abisu_saiakerak = 0;
    }
}

// MQTT gabe denbora luzea: berrabiarazi. Motiboa NVS-n uzten da hurrengo abiarazteak jakin dezan.
static void konexiorik_gabe_berrabiarazi() {
    abiarazteak.hurrengo_motiboa = static_cast<int16_t>(AbiarazteMotiboa::KONEXIORIK_EZ);
    if (konexioa.segidako_berrabiarazteak < UINT8_MAX) { konexioa.segidako_berrabiarazteak++; }
    abiarazteak.segidako_berrabiarazteak = konexioa.segidako_berrabiarazteak;
    biltegi_ok(abiarazteak_idatzi(abiarazteak));
    nvs_huts_egin_du = false;   // berrabiarazi aurretik azken aukera, NVS_BERRIZ_TARTEA_MS itxaron gabe
    gorde_gabekoak_gorde();
    Serial.printf("[ino] MQTT gabe denbora luzean (%u. berrabiaraztea jarraian): berrabiarazten.\n",
                  static_cast<unsigned>(abiarazteak.segidako_berrabiarazteak));
    Serial.flush();
    ESP.restart();
}

// 3. Sarea. Hemen blokeoak daude (MQTT 15 s arte, ntfy 10 s arte); horregatik doa azkena.
static void sarea_kudeatu(int64_t orain_s) {
    const uint32_t begiztatu_hasiera_ms = millis();
    sarea_begiztatu();   // mqtt.loop(): hurrengo bukleko aginduak ilaran uzten ditu
    watchdog_elikatu();
    // Pakete erdi batekin MQTT_KONEXIO_MAX_S arte blokea daiteke: orduan ntfy ere hurrengo bueltara.
    bool eragiketa_motela_egina = (millis() - begiztatu_hasiera_ms) > ERAGIKETA_MOTELA_MS;

    const uint8_t segidakoak_aurretik = konexioa.segidako_berrabiarazteak;
    const KonexioErabakia e = konexioa_eguneratu(&konexioa, millis(), wifi_konektatuta(), orain_s != -1, mqtt_konektatuta());
    if (e.mqtt_etena_hasi_da) {
        mqtt_eten_arrazoia = azken_mqtt_egoera();   // -4: zerbitzariak ez du erantzun; -3: konexioa itxi da
        mqtt_zegoen = false;   // bukle honetan bertan birkonektatuta ere, bidali gabe geratu dena berriz argitaratzeko
    }
    if (segidakoak_aurretik > 0 && konexioa.segidako_berrabiarazteak == 0) {
        // MQTT konektatu da: kontagailua NVS-n ere zerora
        abiarazteak.segidako_berrabiarazteak = 0;
        biltegi_ok(abiarazteak_idatzi(abiarazteak));
    }

    if (e.etenaldia_s > 0) {
        const bool wifi_etena = e.amaitutako_etena == GertaeraMota::WIFI_ETENA;
        const int32_t xehetasuna = wifi_etena ? azken_wifi_eten_arrazoia() : mqtt_eten_arrazoia;
        gertaera_gehitu(e.amaitutako_etena, static_cast<int16_t>(xehetasuna), e.etenaldia_s);
        egoera_aldatuta = true;   // eten_laburrak ere aldatu daiteke
        if (e.etenaldia_s >= KONEXIO_ITZULERA_ABISU_S) {
            abisua_gehitu("Konexioa berreskuratua: %lu min eten ondoren", static_cast<unsigned long>(e.etenaldia_s / 60));
        }
    }

    if (e.berrabiarazi) {
        konexiorik_gabe_berrabiarazi();   // ez da itzultzen
    }

    if (e.saiatu) {
        konektatzen_saiatu();
        // Tartea saiakeraren amaieratik: 20 s baino gehiago blokeatzen badu, bestela saiakerak bata bestearen atzetik joango lirateke
        // eta abisuek eta latidoak ez lukete inoiz txandarik izango.
        konexioa.azken_saiakera_ms = millis();
        watchdog_elikatu();
        eragiketa_motela_egina = true;
    }

    // Goiko deiek hamarnaka segundo har ditzakete: egoerak eta gertaeren orduek une honetako ordua behar dute.
    orain_s = ordua_utc_s();
    ordua_lortu_kudeatu(orain_s);

    // MQTT konektatu berria: app-ak retained mezuak jasotzen ditu, baina egoera eguneratua argitaratu behar da.
    const bool mqtt_orain = mqtt_konektatuta();
    if (mqtt_orain && !mqtt_zegoen) {
        egoera_aldatuta = true;
        erregistroa_argitaratzeko = true;
    }
    mqtt_zegoen = mqtt_orain;

    // Argitalpen guztiak behin saiatzen dira: huts egiten badu, MQTT konexioa erori da eta konektatzean berriz argitaratuko da;
    // bukle bakoitzean saiatzeak serieko mezuak ito egingo luke.
    const bool tartea_pasa = (millis() - azken_egoera_ms) >= EGOERA_TARTEA_MS;
    if (tartea_pasa) {
        ordua_serieratu(orain_s);
        azken_egoera_ms = millis();
    }
    if (mqtt_orain && (egoera_aldatuta || tartea_pasa)) {
        egoera_aldatuta = false;
        egoera_argitaratu(orain_s);
        watchdog_elikatu();
    }
    if (mqtt_orain && erregistroa_argitaratzeko) {
        erregistroa_argitaratzeko = false;
        erregistroa_argitaratu();
        watchdog_elikatu();
    }

    gorde_gabekoak_gorde();

    // Latidoa abisuak baino lehen: «seinalerik ez» abisua ntfy-ren menpe ez dagoen bidea da. Bukleko eragiketa motel bakarra.
    // Huts egiten badu ere ez da berriz saiatzen hurrengo tarterarte (bestela sarea hautsita dagoenean bukle guztia blokeatuko luke).
    if (!eragiketa_motela_egina && latidoa_behar_da(millis(), latidoa_azken_ms, latidoa_behin_bidalia, mqtt_konektatuta())) {
        latidoa_bidali();
        eragiketa_motela_egina = true;
        watchdog_elikatu();
        latidoa_azken_ms = millis();
        latidoa_behin_bidalia = true;
    }

    abisuak_bidali(eragiketa_motela_egina);
}

void loop() {
    const int64_t orain_s = ordua_utc_s();   // bukle bakoitzeko behin: bukle osoak ordu bera erabiltzen du

    aginduak_prozesatu(orain_s);
    ordutegiak_ebaluatu(orain_s);
    pinak_berdindu();
    itzalita_gogorarazi(orain_s);
    sarea_kudeatu(orain_s);

    watchdog_elikatu();   // abisuak_bidali() barne (ntfy), bueltako azken urrats motela
    delay(BUKLE_ATSEDENA_MS);
}
