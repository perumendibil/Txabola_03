// sarea.h — wifia, ordua (NTP), MQTT TLS-rekin eta ntfy abisuak.
// Hau da sarea ukitzen duen modulu bakarra. Bukleak (Txabola_03.ino) deitzen du; ez du ezer itxaroten
// denbora-muga gabe, baina deitzen duen funtzio batzuek blokeatu dezakete (ikus bakoitzaren iruzkina).
#pragma once

#include <stddef.h>
#include <stdint.h>

#include "../konfigurazioa.h"

// MQTT aginduen ilarako sarrera. Ilara hau sarea-rena da (PLAN.md-ko MezuDeia ordez).
struct JasotakoMezua {
    char gaia[GAI_MAX_BYTE + 1];   // '\0'-rekin amaitua. Hutsik = gaia GAI_MAX_BYTE baino luzeagoa zen
                                   // (agindua_irakurri-k GAI_EZEZAGUNA emango du).
    char edukia[AGINDU_MAX_BYTE];  // EZ da '\0'-rekin amaitzen; luzera: min(luzera_byte, AGINDU_MAX_BYTE)
    size_t luzera_byte;            // jatorrizko luzera, AGINDU_MAX_BYTE baino handiagoa izan arren:
                                   // agindua_irakurri-k handiegia baztertzen du edukia irakurri gabe
};

// Wifia (autoreconnect gabe) eta MQTT bufferra prestatzen ditu. Ez du sarera konektatzen.
void sarea_hasieratu();

// mqtt.loop(): jasotako aginduak ilaran uzten ditu (ez ditu exekutatzen). Blokeatzen du, gehienez
// MQTT_KONEXIO_MAX_S segundo, paketea erdi iritsita geratzen bada.
void sarea_begiztatu();

// Ilaratik agindu bat ateratzen du. false = ilara hutsik. Bukleak deitzen du, sarea_begiztatu-ren
// hari berean (PubSubClient-ek deia loop()-etik egiten du), beraz ez du blokeorik behar.
bool mezua_atera(JasotakoMezua* irteera);

// Wifirik ez → WiFi.begin (ez du itxaroten). Wifia bai eta MQTT ez → konektatu (gehienez ≈ MQTT_KONEXIO_MAX_S
// segundo TLS barne; DNS-a ez dago kontatuta), agindua/# QoS 1-ekin harpidetu eta konektatuta="1" argitaratu.
void konektatzen_saiatu();

bool wifi_konektatuta();
bool mqtt_konektatuta();

// false = konexiorik ez, edukia ez da sartzen bufferrean edo bidalketak huts egin du.
bool argitaratu(const char* gaia, const char* edukia, bool atxikia);

// POST HTTPS ntfy-ra, gehienez ≈ NTFY_MAX_MS. true = 2xx. Blokeatzen du.
bool abisua_bidali(const char* testua);

// GET HTTPS healthchecks.io-ra (LATIDO_URL), ntfy-ren denbora-aurrekontuarekin. true = 2xx. false = wifirik ez,
// LATIDO_URL BETETZEKO dago (saretik ezer ukitu gabe) edo huts egin du. Blokeatzen du. URL-a ez da serieratzen.
bool latidoa_bidali();

int32_t rssi_dBm();          // 0 = wifirik ez (konektatuta RSSI beti negatiboa da)
int64_t ordua_utc_s();       // -1 = ordurik ez (ORDU_BALIOZKO_MIN_S baino lehenagokoa)
int64_t azken_ntp_s();       // azken NTP sinkronizazio zuzenaren UTC segundoak; -1 = ez da bat ere izan abiarazte honetan
int32_t azken_wifi_eten_arrazoia();  // wifi_err_reason_t; 0 = ez da etenik izan
int32_t azken_mqtt_egoera();         // PubSubClient::state()
