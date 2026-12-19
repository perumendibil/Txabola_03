// mezuak.h — mezuen formatua: JSON idaztea (egoera, erregistroa, erantzuna), aginduak irakurtzea
// eta erreleen egoera NVS-rako byteetan gordetzea. C++ hutsa (Arduino.h gabe).
// Kontratua PLAN.md-n; probak/datuak/ fitxategiek zehazten dute testu zehatza.
// Bufferren tamaina (tamaina_byte) '\0' amaierakoa barne dago; ez bada sartzen, 0 itzultzen da.
#pragma once

#include <stddef.h>
#include <stdint.h>

#include "../konfigurazioa.h"
#include "ordutegia.h"
#include "tenporizadorea.h"
#include "zaintza.h"

// ---------------------------------------------------------------------------
// Kontratuko kodeak (PLAN.md, «Códigos del contrato»)
// ---------------------------------------------------------------------------

// «abiaraztea» gertaeraren xehetasuna.
enum class AbiarazteMotiboa : int16_t { EZEZAGUNA = 0, ARGIA, SOFTWAREA, PANIKOA, WATCHDOG, TENTSIO_BAXUA, KONEXIORIK_EZ };

const char* gertaera_mota_testua(GertaeraMota mota);                 // «abiaraztea», «wifi_etena»...
const char* abiarazte_motiboa_testua(int16_t xehetasuna);            // «argia», «watchdog»...; ezezaguna → «ezezaguna»

// ---------------------------------------------------------------------------
// JSON mezuak (MQTT-ra)
// ---------------------------------------------------------------------------

struct EgoeraDatuak {
    const ReleDeskribapena* releak;
    uint8_t rele_kopurua;                       // <= RELE_MAX
    bool piztuta[RELE_MAX];
    Ordutegia ordutegiak[RELE_MAX];
    // v2: errele bakoitzaren gaurko leihoak (gaurko_leihoak), tenporizadorea eta amaieran izango duen egoera
    // (tenporizadorea_ondoren; tenporizadoreak[k].aktiboa denean bakarrik idazten da).
    Tartea gaur[RELE_MAX][GAUR_LEIHO_MAX];
    uint8_t gaur_kopurua[RELE_MAX];             // <= ORDUTEGI_TARTE_MAX
    Tenporizadorea tenporizadoreak[RELE_MAX];
    bool ondoren[RELE_MAX];
    const SentsoreDeskribapena* sentsoreak;
    uint8_t sentsore_kopurua;                   // <= SENTSORE_MAX
    float balioak[SENTSORE_MAX];
    int64_t ordua_s;                            // UTC; -1 = ordurik ez (JSON-ean null)
    int64_t ntp_s;                              // azken NTP sinkronizazio zuzena; -1 = ez da egon
    uint32_t piztuta_s;
    uint16_t eten_laburrak;
    bool biltegi_errorea;
};

// ORDURIK_EZ: ESP32-k ez du ordurik, eta ezin du jakin agindua zaharra den (2026-12-18, segurtasun-berrikuspena).
enum class AginduErrorea { ONDO, GAI_EZEZAGUNA, RELE_EZEZAGUNA, EDUKI_OKERRA, ORDUTEGI_OKERRA, ZAHARREGIA, ORDURIK_EZ };

// Idazten duten byteak itzultzen dute; 0 = ez da sartzen (edo datu okerrak): ez argitaratu, eta serieari esan.
// Sentsore baten balioa NaN, infinitu edo 10 karaktere baino luzeagoa bada, null idazten da (isilik: logika ez du serierik).
size_t egoera_json_idatzi(char* bufferra, size_t tamaina_byte, const EgoeraDatuak& d);
size_t erregistroa_json_idatzi(char* bufferra, size_t tamaina_byte, const Erregistroa& e);
// gaia kanpotik dator: GAI_MAX_BYTE baino luzeagoa, ASCII ez-inprimagarria, " edo \ badu, "gaia":null idazten da.
// AginduErrorea::ONDO ematen bada → 0 (ez dago zer erantzunik).
size_t erantzuna_json_idatzi(char* bufferra, size_t tamaina_byte, const char* gaia, AginduErrorea e);

// ---------------------------------------------------------------------------
// Aginduak (appetik)
// ---------------------------------------------------------------------------

enum class AginduMota { EGOERA, ORDUTEGIA };

struct Agindua {
    uint8_t rele_indizea;       // releak[] taulan
    AginduMota mota;
    bool piztu;                 // EGOERA aginduan: nahi den egoera
    Ordutegia ordutegia;        // ORDUTEGIA aginduan: ordutegia.gaituta barne
    int64_t mugikor_ordua_s;    // mugikorraren ordua (UTC s)
    uint32_t iraupena_s;        // EGOERA aginduan: 0 = tenporizadorerik ez; bestela 60..86400 s (piztu egoera hainbeste denboraz)
};

// gaia: '\0' amaierakoa. edukia: EZ du '\0' amaierarik (PubSubClient-ek horrela ematen du); luzera_byte-rekin irakurtzen da.
// Formatua zorrotza (v2), espazio bakarrekin:
//   egoera gaia:    «<0|1> <segundoak>» edo tenporizadorea «<0|1> <segundoak> <iraupena_s>» (60..86400, bestela EDUKI_OKERRA).
//   ordutegi gaia:  «<0|1> <segundoak>( HH:MM-HH:MM[/ddddddd]){0,4}» (7 zifra 0/1, astelehena lehena; «/» gabe = egun guztiak)
//                   edo «<0|1> <segundoak> AHH:MM» (argi orduak; ezin da tarteekin nahastu).
// Ordena: gaia → erlea → luzera (> AGINDU_MAX_BYTE) → formatua → zaharra → ordutegia. irteera ONDO denean bakarrik idazten da.
// «7:00» (bi digitu ez), egunak 6 edo 8 zifra edo 0/1 ez den zifra, A + tarteak → EDUKI_OKERRA;
// «24:00», «07:00-07:00», solapatuak, 5 tarte, «/0000000», argi orduak 01:00..20:00 kanpo → ORDUTEGI_OKERRA.
// orain_s < 0 (ordurik ez) → ORDURIK_EZ: bestela, abiarazi ondoren NTP iritsi arte, egun batzuetako agindu
// atxiki edo errepikatu batek pastorea itzal lezake. Salbuespena: iraupenik gabeko «piztu» beti onartzen da (H1, 2026-12-19).
AginduErrorea agindua_irakurri(const char* gaia, const char* edukia, size_t luzera_byte,
                               const ReleDeskribapena* releak, uint8_t kopurua, int64_t orain_s, Agindua* irteera);

// ---------------------------------------------------------------------------
// NVS-n gordetzeko erreleen egoera
// ---------------------------------------------------------------------------

constexpr uint8_t RELE_GORDEA_BERTSIOA = 2;
// Byteetako formatua (v2), little-endian, eremuz eremu (ez struct-aren memcpy: betegarria konpilatzailearen araberakoa da):
//    0 bertsioa | 1 piztuta | 2 gaituta | 3 kopurua | 4 mota (0 FRANJAK, 1 ARGIA) | 5..6 argi_orduak_min u16
//    7..26 lau tarte, bakoitza 5 byte (piztu_min u16, itzali_min u16, egunak u8) | 27..34 azken_aldaketa_s i64
//   35 tenporizadorea.aktiboa | 36 piztuta | 37 aurreko_piztuta | 38 abisua_bidalita
//   39..46 amaiera_s i64 | 47..54 aurreko_aldaketa_s i64
// Guztira 55 byte. v1 (28 byte, lehen fasea): 0 bertsioa | 1 piztuta | 2 gaituta | 3 kopurua | 4..19 lau tarte (piztu u16, itzali u16)
// | 20..27 azken_aldaketa_s i64. v1 irakurtzen da eta v2-ra itzultzen da (egun guztiak, FRANJAK, tenporizadorerik gabe).
constexpr size_t RELE_GORDEA_BYTE = 55;

struct ReleGordea {
    uint8_t bertsioa;
    bool piztuta;
    Ordutegia ordutegia;
    int64_t azken_aldaketa_s;
    Tenporizadorea tenporizadorea;
};

enum class GordeEmaitza { ONDO, MIGRATUTA, ILEGIBLEA, BERTSIO_EZEZAGUNA };

// MIGRATUTA: v1 irakurri da eta v2-ra itzuli da (probak/datuak/rele_gordea_v1.hex-ekin probatua). Hurrengo bertsioak
// v1 eta v2 irakurtzen jarraitu behar du, eta proba berri bat gehitu (PLAN.md).
GordeEmaitza rele_gordea_irakurri_bytetatik(const uint8_t* datuak, size_t luzera_byte, ReleGordea* irteera);
// Idatzitako byteak (RELE_GORDEA_BYTE); 0 = ez da sartzen edo ordutegiaren kopurua okerra. Beti bertsio berrian idazten du.
size_t rele_gordea_idatzi_bytetara(const ReleGordea& r, uint8_t* bufferra, size_t tamaina_byte);
