// sarea.cpp — wifia, NTP, MQTT (PubSubClient 2.8, TLS) eta ntfy. Ikus sarea.h.
// Arduino-ESP32 3.3.12. Funtzio bakoitzaren blokeoak eta hariak iruzkinetan daude (iturburuetatik egiaztatuak).
#include "sarea.h"

#include <Arduino.h>
#include <HTTPClient.h>
#include <NetworkClientSecure.h>
#include <PubSubClient.h>
#include <WiFi.h>
#include <esp_sntp.h>
#include <string.h>
#include <time.h>

// Ziurtagiriak: nukleoaren Mozilla erro-sorta (useBuiltinCACertBundle; sdkconfig CONFIG_MBEDTLS_CERTIFICATE_BUNDLE_DEFAULT_FULL).
// Erro bakar bat finkatu beharrean: Let's Encrypt-ek (ntfy) eta EMQX-k katea aldatzen dute berritzean, eta orduan
// abisuak isilik geldituko lirateke. Sortak stop()-en ondoren ere irauten du (ssl_client.cpp:406-414).

#if __has_include("../sekretuak.h")
#include "../sekretuak.h"
#else
#error "kopiatu src/sekretuak_adibidea.h → src/sekretuak.h eta bete"
#endif

// ============================================================================
// Konstanteak (hemen soilik; denborak konfigurazioan daude konfigurazioa.h-n)
// ============================================================================

// Falta den balioek testu hau daramate (sekretuak_adibidea.h eta konfigurazioa.h-n).
static const char* const BETETZEKO = "BETETZEKO";

// MQTT konexioaren aurrekontua (MQTT_KONEXIO_MAX_S = 15 s): TCP + TLS + CONNACK. DNS-a ez dago barruan:
// Network.hostByName ez du denbora-mugarik (lwIP-en DNS berrabiaraztea).
constexpr uint32_t MQTT_TCP_MAX_MS = 5000;
constexpr uint32_t MQTT_TLS_MAX_S = 5;       // setHandshakeTimeout SEGUNDOTAN doa (NetworkClientSecure.cpp:455-457)
// Bukleak ntfy-rekin (10 s) + MQTT-rekin (15 s) 25 s geldi daiteke. PubSubClient-en defektuzko keepalive-a 15 s da:
// brokerrak 1,5x-ren ondoren (22 s) ebakiko luke. 30 s-rekin 45 s dira.
constexpr uint16_t MQTT_KEEPALIVE_S = 30;

// ntfy denbora-aurrekontua (NTFY_MAX_MS): TCP + TLS + erantzuna. Hiruren batura NTFY_MAX_MS-tik pasatzen ez da.
constexpr uint32_t NTFY_TCP_MS = NTFY_MAX_MS * 3 / 10;
constexpr uint32_t NTFY_ERANTZUNA_MS = NTFY_MAX_MS * 3 / 10;
constexpr uint32_t NTFY_TLS_S = (NTFY_MAX_MS - NTFY_TCP_MS - NTFY_ERANTZUNA_MS) / 1000;
constexpr size_t NTFY_URL_MAX_BYTE = 160;
constexpr int HTTPS_BEGIN_HUTS = -1000;      // HTTPClient-en errore-kodeak -1…-11 dira

// ============================================================================
// Egoera
// ============================================================================

static NetworkClientSecure mqtt_tls;
static PubSubClient mqtt(mqtt_tls);
static bool mqtt_bufferra_ondo = false;
static bool ntp_hasita = false;

// MQTT aginduen ilara: eraztun txikia. Deia eta mezua_atera hari berean doaz (loopTask), ez dago lock-ik.
static JasotakoMezua ilara[AGINDU_ILARA_LUZERA];
static uint8_t ilara_hasiera = 0;
static uint8_t ilara_kopurua = 0;

// NTP-ren deia lwIP-en tcpip hariak egiten du; bukleak irakurtzen du. int64_t 32 biteko mikroan ez da atomikoa:
// sekzio kritikoa. (portMUX: bi nukleoetan ere balio du.)
static portMUX_TYPE ntp_giltza = portMUX_INITIALIZER_UNLOCKED;
static int64_t ntp_azken_s = -1;

// Wifiaren gertaerak "arduino_events" hariak ematen ditu (NetworkEvents.cpp:79-85); bukleak irakurtzen du.
// int32_t lerrokatua Xtensa-n atomikoa da; volatile nahikoa.
static volatile int32_t wifi_eten_arrazoia = 0;

// ============================================================================
// Laguntzaileak
// ============================================================================

static bool bete_gabe(const char* balioa) {
    return strstr(balioa, BETETZEKO) != nullptr;
}

// ============================================================================
// Hasieratzea
// ============================================================================

static void wifi_gertaera(arduino_event_id_t gertaera, arduino_event_info_t info) {
    if (gertaera == ARDUINO_EVENT_WIFI_STA_DISCONNECTED) {
        wifi_eten_arrazoia = info.wifi_sta_disconnected.reason;
    }
}

// lwIP-ren tcpip hariak deitzen du, NTP erantzuna iristean (esp_sntp.h:140). Laburra: ez du serierik.
static void ntp_sinkronizatuta(struct timeval* tv) {
    if (tv->tv_sec < ORDU_BALIOZKO_MIN_S) { return; }   // erantzun txarra: ez da zenbatzen
    portENTER_CRITICAL(&ntp_giltza);
    ntp_azken_s = tv->tv_sec;
    portEXIT_CRITICAL(&ntp_giltza);
}

// PubSubClient-ek deitzen du mqtt.loop()-etik, bukleko hari berean: ilaran uzten du eta kitto.
static void mqtt_deia(char* gaia, uint8_t* edukia, unsigned int luzera) {
    if (ilara_kopurua >= AGINDU_ILARA_LUZERA) {
        Serial.printf("MQTT: agindu-ilara beteta (%u); '%s' baztertu da. Bukleak ez du ilara hustu.\n",
                      (unsigned)AGINDU_ILARA_LUZERA, gaia);
        return;
    }
    JasotakoMezua& m = ilara[(ilara_hasiera + ilara_kopurua) % AGINDU_ILARA_LUZERA];
    // Gai luzeegia: hutsik utzi, agindua_irakurri-k GAI_EZEZAGUNA emango du (moztutako gai bat beste gai bat izan liteke).
    if (strlen(gaia) > GAI_MAX_BYTE) {
        m.gaia[0] = '\0';
    } else {
        strcpy(m.gaia, gaia);
    }
    m.luzera_byte = luzera;
    memcpy(m.edukia, edukia, luzera < AGINDU_MAX_BYTE ? luzera : AGINDU_MAX_BYTE);
    ilara_kopurua++;
}

void sarea_hasieratu() {
    // persistent(false) mode()-ren AURRETIK: mode()-k wifi-driverra abiarazten du eta orduan finkatzen da
    // flash-ean ez idazteko (WiFiGeneric.cpp:299, 609).
    WiFi.persistent(false);
    if (!WiFi.mode(WIFI_STA)) {
        Serial.println("Wifia: ezin da STA moduan jarri (WiFi.mode huts). Memoria nahikoa dagoen begiratu.");
    }
    // Berrabiaraztea zaintza-moduluak erabakitzen du (KONEXIO_SAIAKERA_TARTE_MS). OHARRA: Arduino-ESP32 3.3.12-k lehen etenaren
    // ondoren BETI saiatzen da behin berriro, autoreconnect false izan arren (STA.cpp:139-150, first_connect).
    WiFi.setAutoReconnect(false);
    WiFi.onEvent(wifi_gertaera, ARDUINO_EVENT_WIFI_STA_DISCONNECTED);

    // Deia configTime baino lehen jartzen da (adibidea: libraries/ESP32/examples/Time/SimpleTime). configTime
    // ez du berrezartzen: sntp_stop/init bakarrik deitzen du (esp32-hal-time.c:62-70).
    sntp_set_time_sync_notification_cb(ntp_sinkronizatuta);

    mqtt.setServer(MQTT_ZERBITZARIA, MQTT_ATAKA);   // testua gordetzen du (pointerra): konstantea da, ondo
    mqtt.setCallback(mqtt_deia);
    mqtt.setKeepAlive(MQTT_KEEPALIVE_S);
    mqtt.setSocketTimeout(MQTT_KONEXIO_MAX_S);
    mqtt_bufferra_ondo = mqtt.setBufferSize(MQTT_BUFFER_BYTE);
    if (!mqtt_bufferra_ondo) {
        Serial.printf("MQTT: ezin da %u byteko bufferra hartu (RAM nahikorik ez). Ez da MQTT konektatuko.\n",
                      (unsigned)MQTT_BUFFER_BYTE);
    }
    mqtt_tls.setTimeout(MQTT_TCP_MAX_MS);
    mqtt_tls.setHandshakeTimeout(MQTT_TLS_MAX_S);
    mqtt_tls.useBuiltinCACertBundle();
}

// ============================================================================
// Begizta eta ilara
// ============================================================================

void sarea_begiztatu() {
    mqtt.loop();
}

bool mezua_atera(JasotakoMezua* irteera) {
    if (ilara_kopurua == 0) { return false; }
    *irteera = ilara[ilara_hasiera];
    ilara_hasiera = (ilara_hasiera + 1) % AGINDU_ILARA_LUZERA;
    ilara_kopurua--;
    return true;
}

// ============================================================================
// Konexioa
// ============================================================================

bool wifi_konektatuta() {
    return WiFi.status() == WL_CONNECTED;   // GOT_IP gertaeran jartzen da (STA.cpp)
}

bool mqtt_konektatuta() {
    return mqtt.connected();
}

static void wifi_hasi() {
    if (bete_gabe(WIFI_SSID) || bete_gabe(WIFI_PASAHITZA)) {
        Serial.println("Wifia: WIFI_SSID edo WIFI_PASAHITZA ez daude beteta src/sekretuak.h-n; ez da saiatzen.");
        return;
    }
    // begin() ez da blokeatzen: esp_wifi_connect() deitu eta bueltatzen da (STA.cpp:426-432).
    // Emaitza GOT_IP gertaeraren bidez ikusten da.
    if (WiFi.begin(WIFI_SSID, WIFI_PASAHITZA) == WL_CONNECT_FAILED) {
        Serial.println("Wifia: WiFi.begin-ek ez du onartu: ziurrenik aurreko saiakera oraindik martxan (hurrengoan berriz). "
                       "Beti gertatzen bada, begiratu src/sekretuak.h (SSID/pasahitza luzeegia).");
    }
}

// NTP konexioa lortu ondoren hasten da, ez lehenago: lwIP-en SNTP-k DNS-a behar du eta sarerik gabe huts egingo luke.
static void ntp_hasi() {
    configTime(0, 0, NTP_ZERBITZARIA_1, NTP_ZERBITZARIA_2);   // UTC: ordu lokala logika/ordutegia-k kalkulatzen du
    ntp_hasita = true;
}

static void mqtt_konektatu() {
    if (!mqtt_bufferra_ondo) {
        Serial.println("MQTT: bufferra ez dago prest (ikus sarea_hasieratu-ren mezua); ez da saiatzen.");
        return;
    }
    if (bete_gabe(MQTT_ZERBITZARIA)) {
        Serial.println("MQTT: MQTT_ZERBITZARIA (konfigurazioa.h) BETETZEKO dago; ez da konektatzen.");
        return;
    }
    const uint32_t hasiera_ms = millis();

    // TLS-a geuk egiten dugu lehenago, bi denbora-muga (TCP eta handshake) jartzeko: PubSubClient-ek
    // _client->connected() bada saltatzen du bere connect-a (PubSubClient.cpp:186). Gero CONNACK-a itxaroten du
    // setSocketTimeout segundoz (cpp:256-262): geratzen den aurrekontura murrizten dugu.
    mqtt_tls.stop();
    if (!mqtt_tls.connect(MQTT_ZERBITZARIA, MQTT_ATAKA)) {   // 1 = ondo (NetworkClientSecure.cpp:148-170)
        char arrazoia[100];
        mqtt_tls.lastError(arrazoia, sizeof(arrazoia));
        Serial.printf("MQTT: TLS konexioak huts egin du (%s). Begiratu: MQTT_ZERBITZARIA, ataka %u eta wifiaren internet-sarbidea.\n",
                      arrazoia, (unsigned)MQTT_ATAKA);
        mqtt_tls.stop();
        return;
    }

    const uint32_t igarotakoa_s = (millis() - hasiera_ms) / 1000;
    const uint16_t geratzen_s = igarotakoa_s + 1 < MQTT_KONEXIO_MAX_S ? MQTT_KONEXIO_MAX_S - igarotakoa_s : 1;
    mqtt.setSocketTimeout(geratzen_s);
    // Azken nahia: konektatuta="0", atxikia, QoS 1; saio garbia (PubSubClient.h:149).
    const bool konektatuta = mqtt.connect(MQTT_BEZERO_ID, MQTT_ERABILTZAILEA, MQTT_PASAHITZA,
                                          GAIA_KONEKTATUTA, 1, true, "0", true);
    mqtt.setSocketTimeout(MQTT_KONEXIO_MAX_S);   // loop()-en irakurketek ere erabiltzen dute
    if (!konektatuta) {
        // 4 = erabiltzaile/pasahitz okerra, 5 = baimenik ez; -4 = broker-ak ez du erantzun
        Serial.printf("MQTT: brokerrak ez du onartu (egoera %d). 4/5: MQTT_ERABILTZAILEA eta MQTT_PASAHITZA begiratu EMQX-n; -4: denbora-muga.\n",
                      mqtt.state());
        mqtt_tls.stop();
        return;
    }

    // Harpidetza edo "konektatuta" huts egiten badu, kentzen dugu konexioa: "konektatuta" ezin da egon agindurik jaso gabe.
    if (!mqtt.subscribe(GAIA_AGINDUAK, 1) || !mqtt.publish(GAIA_KONEKTATUTA, "1", true)) {
        Serial.println("MQTT: konektatu da baina harpidetzak edo konektatuta=1 argitaratzeak huts egin du; konexioa ixten da eta berriro saiatuko da.");
        mqtt.disconnect();
        return;
    }
    Serial.printf("MQTT: konektatuta (%lu ms).\n", (unsigned long)(millis() - hasiera_ms));
}

void konektatzen_saiatu() {
    if (!wifi_konektatuta()) {
        wifi_hasi();
        return;
    }
    if (!ntp_hasita) { ntp_hasi(); }
    if (!mqtt.connected()) { mqtt_konektatu(); }
}

// ============================================================================
// Argitaratu eta abisuak
// ============================================================================

bool argitaratu(const char* gaia, const char* edukia, bool atxikia) {
    if (!mqtt.connected()) { return false; }
    // PubSubClient-ek false ematen du bufferrean ez bada sartzen (MQTT_BUFFER_BYTE) edo idazketak huts egiten badu.
    if (!mqtt.publish(gaia, edukia, atxikia)) {
        Serial.printf("MQTT: '%s' argitaratzeak huts egin du (%u byte; bufferra %u). Luzeegia edo konexioa eten da.\n",
                      gaia, (unsigned)strlen(edukia), (unsigned)MQTT_BUFFER_BYTE);
        return false;
    }
    return true;
}

// HTTPS deia, ntfy-ren eta latidoaren denbora-aurrekontuarekin. gorputza == nullptr → GET; bestela POST (testua).
// Emaitza: HTTP kodea, HTTPClient-en errore negatiboa edo HTTPS_BEGIN_HUTS. Blokeatzen du, gehienez ≈ NTFY_MAX_MS.
// Bezero bat deitze bakoitzeko: amaitzean TLS memoria askatzen da (MQTT-ren TLS-a martxan dago aldi berean).
static int https_deitu(const char* url, const char* gorputza) {
    NetworkClientSecure bezeroa;
    bezeroa.useBuiltinCACertBundle();
    bezeroa.setHandshakeTimeout(NTFY_TLS_S);
    HTTPClient http;
    http.setConnectTimeout(NTFY_TCP_MS);   // TCP; HTTPClient.cpp:1175
    http.setTimeout(NTFY_ERANTZUNA_MS);    // erantzunaren goiburuen itxaronaldia (HTTPClient.cpp:1363)
    if (!http.begin(bezeroa, url)) { return HTTPS_BEGIN_HUTS; }
    int kodea;
    if (gorputza == nullptr) {
        kodea = http.GET();
    } else {
        http.addHeader("Content-Type", "text/plain; charset=utf-8");
        // POST-ek uint8_t* ez-konstantea eskatzen du baina ez du idazten.
        kodea = http.POST(const_cast<uint8_t*>(reinterpret_cast<const uint8_t*>(gorputza)), strlen(gorputza));
    }
    http.end();
    return kodea;
}

bool abisua_bidali(const char* testua) {
    // Gai publiko batean (BETETZEKO) argitaratzeak abisuak edonori erakutsiko lizkioke: ez da bidaltzen.
    if (bete_gabe(NTFY_GAIA)) {
        Serial.println("ntfy: NTFY_GAIA (sekretuak.h) BETETZEKO dago; abisua ez da bidaltzen.");
        return false;
    }
    if (!wifi_konektatuta()) {
        Serial.println("ntfy: wifirik ez; abisua ez da bidaltzen.");
        return false;
    }
    char url[NTFY_URL_MAX_BYTE];
    const int n = snprintf(url, sizeof(url), "%s%s", NTFY_URL, NTFY_GAIA);
    if (n < 0 || (size_t)n >= sizeof(url)) {
        Serial.println("ntfy: NTFY_URL + NTFY_GAIA luzeegia (sarea.cpp-ko NTFY_URL_MAX_BYTE).");
        return false;
    }

    const int kodea = https_deitu(url, testua);
    if (kodea == HTTPS_BEGIN_HUTS) {
        Serial.println("ntfy: HTTPClient.begin huts egin du (URL okerra). NTFY_URL begiratu.");
        return false;
    }

    if (kodea >= 200 && kodea < 300) { return true; }
    if (kodea < 0) {
        Serial.printf("ntfy: bidalketak huts egin du (%d: %s). Ziurrenik TLS edo denbora-muga (%u ms).\n",
                      kodea, HTTPClient::errorToString(kodea).c_str(), (unsigned)NTFY_MAX_MS);
    } else {
        Serial.printf("ntfy: HTTP %d (2xx espero zen). 4xx: NTFY_GAIA/URL begiratu.\n", kodea);
    }
    return false;
}

bool latidoa_bidali() {
    // URL-a sekretua da: ez da inoiz serieratzen. Falta bada, ez da saretik ezer ukitzen (abiarazteko behin esaten da).
    if (bete_gabe(LATIDO_URL)) {
        static bool esanda = false;
        if (!esanda) {
            esanda = true;
            Serial.println("Latidoa: LATIDO_URL (sekretuak.h) BETETZEKO dago; «seinalerik ez» abisua ez dago aktibo.");
        }
        return false;
    }
    if (!wifi_konektatuta()) {
        Serial.println("Latidoa: wifirik ez; ez da bidaltzen.");
        return false;
    }
    const int kodea = https_deitu(LATIDO_URL, nullptr);
    if (kodea >= 200 && kodea < 300) { return true; }
    if (kodea == HTTPS_BEGIN_HUTS) {
        Serial.println("Latidoa: HTTPClient.begin huts egin du (URL okerra). LATIDO_URL begiratu sekretuak.h-n.");
    } else if (kodea < 0) {
        Serial.printf("Latidoa: huts egin du (%d: %s). Ziurrenik TLS edo denbora-muga (%u ms).\n",
                      kodea, HTTPClient::errorToString(kodea).c_str(), (unsigned)NTFY_MAX_MS);
    } else {
        Serial.printf("Latidoa: HTTP %d (2xx espero zen). LATIDO_URL begiratu.\n", kodea);
    }
    return false;
}

// ============================================================================
// Irakurketak
// ============================================================================

int32_t rssi_dBm() {
    if (!wifi_konektatuta()) { return 0; }
    return WiFi.RSSI();   // STAClass::RSSI: 0 errorea badago (STA.cpp:717-726)
}

int64_t ordua_utc_s() {
    const int64_t orain_s = (int64_t)time(nullptr);
    return orain_s >= ORDU_BALIOZKO_MIN_S ? orain_s : -1;
}

int64_t azken_ntp_s() {
    portENTER_CRITICAL(&ntp_giltza);
    const int64_t balioa = ntp_azken_s;
    portEXIT_CRITICAL(&ntp_giltza);
    return balioa;
}

int32_t azken_wifi_eten_arrazoia() {
    return wifi_eten_arrazoia;
}

int32_t azken_mqtt_egoera() {
    return mqtt.state();
}
