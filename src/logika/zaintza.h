// zaintza.h — zaintza-arauak: noiz berriz saiatu, noiz berrabiarazi, noiz abisatu, eta gertaeren erregistroa RAMean.
// C++ hutsa (Arduino.h gabe). Denborak: millis() (uint32_t, buelta ematen du) edo UTC segundoak (int64_t, -1 = ordurik ez).
#pragma once

#include <stdint.h>

#include "../konfigurazioa.h"

// ---------------------------------------------------------------------------
// Erregistroa
// ---------------------------------------------------------------------------

enum class GertaeraMota : uint8_t { ABIARAZTEA, WIFI_ETENA, MQTT_ETENA, ORDUA_LORTUA, LEHENETSIA, BILTEGI_ERROREA,
                                 TENPORIZADOREA_HASI, TENPORIZADOREA_AMAITU,     // xehetasuna = errele-indizea, iraupena_s = iraupena
                                 // Errelearen aldaketak, nork egin dituen: app-ak (JARVIS barne) edo ordutegiak. xehetasuna = errele-indizea.
                                 ESKUZ_PIZTU, ESKUZ_ITZALI, ORDUTEGIAK_PIZTU, ORDUTEGIAK_ITZALI };   // NVS-n zenbakia doa: berriak beti amaieran

struct Gertaera {
    int64_t ordua_s;       // UTC; -1 = ezezaguna (ordua lortzean zuzentzen da)
    uint32_t abiaraztea;   // abiarazte-zenbakia (NVS-n)
    uint32_t piztuta_s;    // abiaraztetik igarotako segundoak, gertaera gertatu zenean
    GertaeraMota mota;
    uint8_t kopurua;       // zenbat eten bildu diren hemen (1 = bakarra). ordua_s eta piztuta_s lehenengoarenak dira
    int16_t xehetasuna;    // motaren araberakoa: ikus PLAN.md «Códigos del contrato»
    uint32_t iraupena_s;   // bildutako etenetan, guztien batura
};

// Eraztuna: hasiera = zaharrenaren indizea. Lehen-sarrerako hasieratzea: Erregistroa e = {};
struct Erregistroa {
    Gertaera gertaerak[ERREGISTRO_LUZERA];
    uint8_t kopurua;
    uint8_t hasiera;
};

// Beteta badago, zaharrena gainidazten du. Etenak (WIFI_ETENA, MQTT_ETENA): abiarazte bereko mota eta arrazoi bereko azkena
// ETEN_TALDE_S baino lehenago hasi bada, hari gehitzen zaizkio (kopurua eta iraupena), tokirik bete gabe.
void erregistroa_gehitu(Erregistroa* e, const Gertaera& g);

// Abiarazte honetako gertaerei (abiaraztea == zenbakia) ordua jartzen die, ordurik gabe zeudenei:
// ordua = orain_s - (piztuta_orain_s - gertaeraren piztuta_s). Zenbat aldatu dituen itzultzen du.
// orain_s < 0 → 0 aldaketa.
uint8_t erregistroa_orduak_zuzendu(Erregistroa* e, uint32_t abiaraztea, int64_t orain_s, uint32_t piztuta_orain_s);

// ---------------------------------------------------------------------------
// Konexioa
// ---------------------------------------------------------------------------

// Egoera: Konexioa k = {}; eta k.segidako_berrabiarazteak NVS-tik kargatu (bukleak berak ez du ezer gordetzen).
struct Konexioa {
    uint8_t segidako_berrabiarazteak;   // NVS-ko kontagailua. MQTT konektatzean 0 jartzen da hemen: deitzaileak gorde beharra du.
    uint16_t eten_laburrak;             // ETEN_LABUR_MAX_S baino laburragoko etenak (egoera-JSONean, ez NVS-n)

    // Barnekoa
    bool hasieratuta;
    bool wifi_zegoen;
    bool mqtt_zegoen;
    bool mqtt_izan_da;                  // bestela abiaraztean MQTT konektatzeko behar den denbora «eten laburra» litzateke
    bool saiakera_egina;
    bool wifi_etena_irekita;
    bool mqtt_etena_irekita;
    uint32_t wifi_itzuli_ms;
    uint32_t azken_saiakera_ms;
    uint32_t wifi_etena_hasiera_ms;
    uint32_t mqtt_etena_hasiera_ms;
    uint32_t mqtt_gabe_hasiera_ms;
};

struct KonexioErabakia {
    bool saiatu;                        // deitu konektatzen_saiatu()-ri (wifirik ez → WiFi.begin; wifia bai → MQTT)
    bool berrabiarazi;                  // MQTT gabe berrabiarazteko mugara iritsi da
    GertaeraMota amaitutako_etena;      // WIFI_ETENA edo MQTT_ETENA; etenaldia_s > 0 denean bakarrik esanguratsua
    bool mqtt_etena_hasi_da;            // MQTT oraintxe galdu da, wifia egonik: arrazoia orain irakurri behar da (konektatzean galtzen da)
    uint32_t etenaldia_s;               // 0 = ez da etenik amaitu. Gertaera bat ≥ ETEN_LABUR_MAX_S (30) denean bakarrik dago
};

// Bukleko iterazio bakoitzean behin deitu.
KonexioErabakia konexioa_eguneratu(Konexioa* k, uint32_t orain_ms, bool wifi_ok, bool ordua_ok, bool mqtt_ok);

// 30 min × 2^n, gehienez 4 h. n handiak ez du gainezkatzen.
uint32_t berrabiarazteko_muga_ms(uint8_t segidako_berrabiarazteak);

// ---------------------------------------------------------------------------
// Latidoa (healthchecks.io)
// ---------------------------------------------------------------------------

// Noiz bidali «bizirik nago» deia. MQTT gabe ez (MQTT gabe aplikazioak ez du ezer kontrolatzen: isiltasuna abisatu behar da);
// MQTT-rekin lehena berehala, gero LATIDO_TARTEA_MS-ro. Unsigned kenketa: millis()-ek buelta ematen duenean ere zuzena.
bool latidoa_behar_da(uint32_t orain_ms, uint32_t azken_ms, bool behin_bidalia, bool mqtt_ok);

// ---------------------------------------------------------------------------
// Abisuak (ntfy)
// ---------------------------------------------------------------------------

struct AbisuKontua {
    int32_t eguna_kodea;   // egun lokala, urtea*10000 + hila*100 + eguna (0 = ordurik gabe edo hasieran)
    uint8_t kopurua;
};

// true = bidali daiteke (eta kontatu egiten da). Egun lokal bakoitzeko gehienez ABISU_MAX_EGUNEKO.
bool abisua_onartu(AbisuKontua* a, int64_t orain_s);
