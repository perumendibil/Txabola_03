// konfigurazioa.h — Txabola_03-ren balio guztiak, leku bakarrean.
// Pinak, erreleak, sentsoreak, mugak, denborak eta MQTT gaiak hemen aldatzen dira.
// C++ hutsa da (Arduino.h gabe), ordenagailuko probek ere erabiltzen dutelako.
// Sekretuak (wifia, MQTT pasahitza, ntfy gaia) src/sekretuak.h fitxategian daude, gitetik kanpo.
#pragma once

#include <stddef.h>
#include <stdint.h>

// constexpr: #define bezala, baina motarekin; konpilatzaileak kalkulatu eta egiaztatzen du.

// ============================================================================
// Erreleak
// ============================================================================

struct ReleDeskribapena {
    const char* id;           // a-z, 0-9 eta _, ≤ RELE_ID_MAX_BYTE. NVS gakoa eta MQTT gaiaren zatia da:
                              // instalatu ondoren aldatzen bada, gordetako egoera galtzen da (lehenetsira doa).
    const char* izena;        // App-ean ikusten dena, ≤ IZEN_MAX_BYTE byte, " eta \ gabe (JSON-ean doa).
    uint8_t pina;
    bool lehenetsia_piztuta;  // NVS-n balio baliozkorik ez dagoenean: lehen abiaraztea edo memoria irakurgaitza.
    // true: «itzali denbora batez» bat amaitzean errelea berriz piztuko bada, ntfy bidezko abisuak bidaltzen dira
    // (5 min lehenago eta piztean). Pastorean bai (hesiak berriz korrontea izango du); argian ez. PLAN-fase2.md, 4. puntua.
    bool abisatu_berriz_piztean;
};

// Txabola_02-tik ondorioztatua (HIGH = piztuta), muntaian egiaztatu gabe.
// Errele-plaka LOW-ekin pizten bada, jarri false: bestela abiaraztean erreleak PIZTUTA geratuko lirateke.
constexpr bool RELE_AKTIBOA_GOIAN = true;

// GPIO2 abiarazte-pina da eta plakako LEDa du: P1 proban begiratu berrabiaraztean klik egiten duen.
constexpr uint8_t PASTOR_PINA = 2;
constexpr uint8_t OILOARGI_PINA = 4;

constexpr ReleDeskribapena RELEAK[] = {
    // Pastorea lehenetsita piztuta: animaliek ihes ez egiteko (erabiltzailearen erabakia, 2026-12-17).
    {"pastor",   "Pastorea",   PASTOR_PINA,   true,  true},
    {"oiloargi", "Oilo argia", OILOARGI_PINA, false, false},
};
constexpr uint8_t RELE_KOPURUA = sizeof(RELEAK) / sizeof(RELEAK[0]);

// ============================================================================
// Sentsoreak (app-ak txartel bat marrazten du bakoitzeko)
// ============================================================================

struct SentsoreDeskribapena {
    const char* id;          // RELEAK-en id-en arau berak
    const char* izena;       // ≤ IZEN_MAX_BYTE
    const char* unitatea;    // ≤ UNITATE_MAX_BYTE; hutsik izan daiteke
    uint8_t hamartarrak;     // JSON-ean idazteko hamartar kopurua
};

// Ordena hau .ino-ko balioak[] taularena da: 0 = wifiaren seinalea (RSSI).
constexpr SentsoreDeskribapena SENTSOREAK[] = {
    {"wifi", "Wifi seinalea", "dBm", 0},
};
constexpr uint8_t SENTSORE_KOPURUA = sizeof(SENTSOREAK) / sizeof(SENTSOREAK[0]);

// ============================================================================
// Mugak eta bufferrak (kalkuluak PLAN.md-n, «Tamaño del búfer MQTT»)
// ============================================================================

constexpr uint8_t RELE_MAX = 8;
constexpr uint8_t SENTSORE_MAX = 8;
constexpr size_t RELE_ID_MAX_BYTE = 12;    // NVS gakoak 15 byte gehienez
constexpr size_t IZEN_MAX_BYTE = 24;
constexpr size_t UNITATE_MAX_BYTE = 8;

constexpr int32_t JSON_BERTSIOA = 2;       // egoera, erregistroa eta erantzuna; app-ak beste bat ukatzen du
constexpr size_t MEZU_MAX_BYTE = 7680;     // kasu txarrena: egoera v2 = 6980 byte (8 errele, 4 tarte egunekin, 8 «gaur» leiho, tenporizadorea), + % 10
constexpr size_t GAI_MAX_BYTE = 48;        // gairik luzeena: txabola/agindua/<12 byte>/ordutegia = 38
constexpr size_t MQTT_BUFFER_BYTE = MEZU_MAX_BYTE + GAI_MAX_BYTE + 7;   // + goiburua (5) + gaiaren luzera (2)
constexpr size_t AGINDU_MAX_BYTE = 128;    // agindurik luzeena 92 byte da (4 tarte egunekin); 128 = tarte-egitura gehiago sartzeko tartea
constexpr uint32_t TENPORIZADORE_MIN_S = 60;       // tenporizadorearen iraupena: 1 min .. 24 h (PLAN-fase2.md, 2. puntua)
constexpr uint32_t TENPORIZADORE_MAX_S = 86400;
constexpr uint8_t AGINDU_ILARA_LUZERA = 4; // MQTT deiak aginduak hemen uzten ditu; bukleak hustu
constexpr uint8_t ERREGISTRO_LUZERA = 30;  // gertaera kopurua eraztunean (NVS-n eta MQTT-n)

// ============================================================================
// Denborak
// ============================================================================

// Logika-akats batek errelea ezin du kliskatzen jarri.
constexpr uint32_t RELE_TARTE_MIN_MS = 2000;
// Agindu zahar bat ez da exekutatzen birkonektatzean (mugikorraren ordua vs ESP32-rena).
constexpr int64_t AGINDU_ZAHARTZE_MAX_S = 120;
constexpr uint32_t EGOERA_TARTEA_MS = 60000;          // egoera argitaratzen da aldatzean eta tarte honetan
// 60 s ziren: eten bakoitzak ~1 min irauten zuen lehen saiakerak huts egiten bazuen (2026-12-22ko erregistroa). 20 s-rekin gehienak
// ETEN_LABUR_MAX_S baino laburragoak izatea espero da (hipotesia). 15 s baino gutxiago ez: saiakera batek horrenbeste blokea dezake.
constexpr uint32_t KONEXIO_SAIAKERA_TARTE_MS = 20000;
// TLS-ak ordua behar badu ere, NTP hautsi batek ez du MQTT gabe uzten: denbora honen ondoren saiatzen da hala ere.
constexpr uint32_t NTP_ITXARON_MAX_MS = 30000;
constexpr uint32_t ETEN_LABUR_MAX_S = 30;             // eten laburragoak eten_laburrak-en bakarrik zenbatzen dira
// Mota eta arrazoi bereko etenak gertaera bakarrean biltzen dira, lehenengotik denbora honetan: 2026-12-22an 29 etenek 4 ordutan
// erregistro osoa (30) bete zuten eta aurreko guztia ezabatu.
constexpr uint32_t ETEN_TALDE_S = 3UL * 60 * 60;
// MQTT gabe 30 min → berrabiarazi; gero 60, 120 eta 240 gehienez (bideratzailea orduak itzalita badago).
constexpr uint32_t BERRABIARAZTE_OINARRIA_MS = 30UL * 60 * 1000;
constexpr uint32_t BERRABIARAZTE_MAX_MS = 4UL * 60 * 60 * 1000;
// Bukleko sare-urrats bakoitzaren muga (watchdog-a urrats bakoitzaren ondoren elikatzen da): MQTT konexioa
// ≈ 15 s + DNS (lwIP, mugarik gabe, ≈ 7 s zerbitzariko, egiaztatu gabe), ntfy ≈ 10 s + DNS.
constexpr uint32_t WATCHDOG_S = 60;
constexpr uint16_t MQTT_KONEXIO_MAX_S = 15;           // PubSubClient::setSocketTimeout segundotan doa
constexpr uint32_t NTFY_MAX_MS = 10000;
constexpr uint8_t ABISU_SAIAKERAK = 3;                // gero baztertu eta serietik esaten da
constexpr uint32_t ABISU_SAIAKERA_TARTE_MS = 60000;
constexpr uint8_t ABISU_MAX_EGUNEKO = 20;
// Hesia itzalita ahaztuta geratu bada («itzalita_ahaztuta»), abisua tarte honetan behin errepikatzen da, piztu arte.
constexpr uint32_t ITZALITA_ABISU_TARTEA_MS = 6UL * 60 * 60 * 1000;
// «Seinalerik ez» abisua (healthchecks.io): ESP32-k tarte honetan behin deitzen du URL-ra. Zerbitzuan: period = 5 min,
// grace = 25 min → ESP32-k 30 min ematen baditu deirik gabe, abisua jasotzen da (beste abisuek ezin dute abisatu hori).
constexpr uint32_t LATIDO_TARTEA_MS = 300000;
constexpr uint32_t KONEXIO_ITZULERA_ABISU_S = 30 * 60; // «konexioa berreskuratua» abisua, eten luzeen ondoren
// Data hau baino lehenagoko ordua = ordurik ez (2026-01-01 00:00 UTC).
constexpr int64_t ORDU_BALIOZKO_MIN_S = 1767225600;

// ============================================================================
// Sarea (zerbitzariak; sekretuak sekretuak.h-n)
// ============================================================================

// EMQX kontsolatik hartzeko (Deployment → Overview). Ataka ohikoa, egiaztatu gabe.
constexpr const char* MQTT_ZERBITZARIA = "g061f623.aka.eu-central-1.emqxsl.com";   // EMQX Serverless (eu-central-1); sekretua ez: app-ak ere behar du
constexpr uint16_t MQTT_ATAKA = 8883;
constexpr const char* MQTT_BEZERO_ID = "txabola-esp32";
constexpr const char* NTP_ZERBITZARIA_1 = "pool.ntp.org";
constexpr const char* NTP_ZERBITZARIA_2 = "time.google.com";
constexpr const char* NTFY_URL = "https://ntfy.sh/";  // + NTFY_GAIA

// ============================================================================
// MQTT gaiak (app-ak berdin ditu docs/-en; kontratua PLAN.md-n)
// ============================================================================

constexpr const char* GAIA_EGOERA = "txabola/egoera";
constexpr const char* GAIA_KONEKTATUTA = "txabola/konektatuta";
constexpr const char* GAIA_ERREGISTROA = "txabola/erregistroa";
constexpr const char* GAIA_ERANTZUNA = "txabola/erantzuna";
constexpr const char* GAIA_AGINDUAK = "txabola/agindua/#";
constexpr const char* AGINDU_AURREKARIA = "txabola/agindua/";   // + <rele_id> + atzizkia
constexpr const char* AGINDU_EGOERA_ATZIZKIA = "/egoera";
constexpr const char* AGINDU_ORDUTEGIA_ATZIZKIA = "/ordutegia";

// ============================================================================
// Taulen egiaztapena, konpilatzean
// ============================================================================
// Taula aldatzean akatsen bat badago, ez da konpilatzen eta beheko mezuetako bat agertzen da.

constexpr size_t testu_luzera_byte(const char* s) {
    size_t n = 0;
    while (s[n] != '\0') { n++; }
    return n;
}

constexpr bool testu_berdinak(const char* a, const char* b) {
    size_t i = 0;
    while (a[i] != '\0' && a[i] == b[i]) { i++; }
    return a[i] == b[i];
}

// Gaietan eta NVS gakoetan doa: '/', '+' edo '#' batek MQTT gaia hautsiko luke.
constexpr bool id_baliozkoa(const char* id) {
    size_t n = testu_luzera_byte(id);
    if (n == 0 || n > RELE_ID_MAX_BYTE) { return false; }
    for (size_t i = 0; i < n; i++) {
        char c = id[i];
        bool ondo = (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_';
        if (!ondo) { return false; }
    }
    return true;
}

// JSON-ean ihes-karaktererik gabe idazten da: " eta \ eta kontrol-karaktereak debekatuta.
constexpr bool testu_segurua(const char* s, size_t max_byte) {
    size_t n = testu_luzera_byte(s);
    if (n > max_byte) { return false; }
    for (size_t i = 0; i < n; i++) {
        unsigned char c = static_cast<unsigned char>(s[i]);
        if (c == '"' || c == '\\' || c < 0x20) { return false; }
    }
    return true;
}

// ESP32-WROOM-32: GPIO6–11 flasharenak dira eta GPIO34–39 sarrera hutsak.
constexpr bool irteera_pin_baliozkoa(uint8_t pina) {
    return !(pina >= 6 && pina <= 11) && pina < 34;
}

constexpr bool releak_ondo() {
    for (uint8_t i = 0; i < RELE_KOPURUA; i++) {
        const ReleDeskribapena& r = RELEAK[i];
        if (!id_baliozkoa(r.id) || testu_luzera_byte(r.izena) == 0 || !testu_segurua(r.izena, IZEN_MAX_BYTE)) { return false; }
        if (!irteera_pin_baliozkoa(r.pina)) { return false; }
        for (uint8_t j = i + 1; j < RELE_KOPURUA; j++) {
            if (testu_berdinak(r.id, RELEAK[j].id) || r.pina == RELEAK[j].pina) { return false; }
        }
    }
    return true;
}

constexpr bool sentsoreak_ondo() {
    for (uint8_t i = 0; i < SENTSORE_KOPURUA; i++) {
        const SentsoreDeskribapena& s = SENTSOREAK[i];
        if (!id_baliozkoa(s.id) || testu_luzera_byte(s.izena) == 0 || !testu_segurua(s.izena, IZEN_MAX_BYTE)) { return false; }
        if (!testu_segurua(s.unitatea, UNITATE_MAX_BYTE)) { return false; }
        for (uint8_t j = i + 1; j < SENTSORE_KOPURUA; j++) {
            if (testu_berdinak(s.id, SENTSOREAK[j].id)) { return false; }
        }
    }
    return true;
}

static_assert(RELE_KOPURUA >= 1 && RELE_KOPURUA <= RELE_MAX, "RELEAK: 1 eta RELE_MAX artean");
static_assert(SENTSORE_KOPURUA <= SENTSORE_MAX, "SENTSOREAK: SENTSORE_MAX gehienez");
static_assert(releak_ondo(),
              "RELEAK: id-a a-z/0-9/_ eta <= 12 byte, errepikatu gabe; izena 1-24 byte, \" eta \\ gabe; "
              "pin bakoitza behin, ez 6-11 ez >= 34");
static_assert(sentsoreak_ondo(),
              "SENTSOREAK: id-a a-z/0-9/_ eta <= 12 byte, errepikatu gabe; izena 1-24 byte; unitatea <= 8 byte");
static_assert(MQTT_BUFFER_BYTE <= UINT16_MAX, "PubSubClient::setBufferSize uint16_t da");
