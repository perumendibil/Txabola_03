// biltegia.cpp — ikus biltegia.h. Preferences (Arduino-ESP32 3.3.12) erabiltzen du, "txabola" izen-espazioan.
#include "biltegia.h"

#include <Arduino.h>
#include <Preferences.h>
#include <string.h>

// ---------------------------------------------------------------------------
// Konstanteak
// ---------------------------------------------------------------------------

constexpr const char* NVS_IZEN_ESPAZIOA = "txabola";
constexpr size_t NVS_GAKO_MAX_BYTE = 15;                 // NVSren muga (Preferences.cpp:getType: strlen > 15 → baliogabea)

constexpr const char* GAKOA_ERREGISTROA = "erregistroa"; // erreleen id-ek ez dute izan behar (beheko static_assert)
// Letra larriz: releen id-ek (a-z, 0-9, _) ezin dute gako hauekin talka egin.
constexpr const char* GAKOA_ZENBAKIA = "A_zenbakia";
constexpr const char* GAKOA_SEGIDAKOAK = "A_segidakoak";
constexpr const char* GAKOA_MOTIBOA = "A_motiboa";

// Erregistroaren blob-a: [bertsioa][Erregistroa struct-a byteetan]. struct-a aldatzen bada, tamainak
// edo bertsioak ez du bat egingo eta erregistroa hutsik hasiko da (informazioa da, ez da kritikoa).
// v2: Gertaera.kopurua, v1-eko struct-aren byte huts batean. Beraz v1 irakur daiteke, kopurua = 1 jarrita (erregistroa_irakurri).
constexpr uint8_t ERREGISTRO_GORDEA_BERTSIOA = 2;
static_assert(sizeof(Gertaera) == 24, "Gertaera-ren tamaina aldatu da: v1 eta v2-ko erregistroak ezin dira memcpy-z irakurri");
constexpr size_t ERREGISTRO_GORDEA_BYTE = 1 + sizeof(Erregistroa);

// Erreleko blob-aren irakurketa-bufferra: RELE_GORDEA_BYTE (v2: 55; v1: 28, ere irakurtzen da) baino handiagoa, bertsio berriagoak ere sartzeko
// eta «ilegiblea» esateko, ez «ezin da irakurri» esateko.
constexpr size_t RELE_BUFFER_BYTE = 64;
static_assert(RELE_GORDEA_BYTE <= RELE_BUFFER_BYTE, "RELE_BUFFER_BYTE txikiegia da");

constexpr bool gakoekin_talkarik_ez() {
    for (uint8_t i = 0; i < RELE_KOPURUA; i++) {
        if (testu_berdinak(RELEAK[i].id, GAKOA_ERREGISTROA)) { return false; }
    }
    return true;
}
static_assert(gakoekin_talkarik_ez(), "Errele baten id-a «erregistroa» da: NVSko erregistroaren gakoarekin talka egiten du");

static Preferences nvs;
static bool irekita = false;

// ---------------------------------------------------------------------------
// Hasieraketa
// ---------------------------------------------------------------------------

bool biltegia_hasieratu() {
    // Preferences::begin false itzultzen du ireki ezin bada (nvs_open huts) edo jada irekita badago.
    irekita = nvs.begin(NVS_IZEN_ESPAZIOA, false);
    if (!irekita) {
        Serial.println("BILTEGIA: ezin da NVS ireki. Begiratu: plakaren partizio-taulan «nvs» partizioa dagoen; "
                       "huts egiten badu, Arduino IDEn «Erase All Flash» aukeraz grabatu.");
    }
    return irekita;
}

static bool prest(const char* zeregina) {
    if (!irekita) {
        Serial.printf("BILTEGIA: %s: NVS ez dago irekita. Begiratu: biltegia_hasieratu() setup()-en deitu den.\n", zeregina);
    }
    return irekita;
}

// ---------------------------------------------------------------------------
// Erreleak
// ---------------------------------------------------------------------------

static bool gako_baliozkoa(const char* gakoa) {
    return gakoa != nullptr && gakoa[0] != '\0' && strlen(gakoa) <= NVS_GAKO_MAX_BYTE;
}

IrakurketaEmaitza rele_gordea_irakurri(const char* rele_id, ReleGordea* irteera) {
    if (!prest("rele_gordea_irakurri") || !gako_baliozkoa(rele_id)) {
        Serial.println("BILTEGIA: rele_gordea_irakurri: id baliogabea edo NVS itxita. Begiratu: RELEAK taulako id-ak.");
        return IrakurketaEmaitza::ILEGIBLEA;
    }
    // isKey lehenik: getBytesLength-ek gakorik ezean errore-logea idazten du (log_e) eta 0 itzultzen du,
    // «gakorik ez» eta «huts egin du» bereizi gabe.
    if (!nvs.isKey(rele_id)) {
        return IrakurketaEmaitza::HUTSIK;
    }
    uint8_t byteak[RELE_BUFFER_BYTE];
    size_t luzera = nvs.getBytesLength(rele_id);
    // getBytes-ek 0 itzultzen du bufferra txikiegia bada edo irakurketak huts egiten badu.
    if (luzera == 0 || luzera > sizeof(byteak) || nvs.getBytes(rele_id, byteak, sizeof(byteak)) != luzera) {
        Serial.printf("BILTEGIA: «%s» errelearen datuak ezin dira irakurri (luzera %u). Gordetako balioa hautsita dago "
                      "edo beste mota batekoa; lehenetsia erabiliko da.\n", rele_id, (unsigned)luzera);
        return IrakurketaEmaitza::ILEGIBLEA;
    }
    switch (rele_gordea_irakurri_bytetatik(byteak, luzera, irteera)) {
        case GordeEmaitza::ONDO:
            return IrakurketaEmaitza::ONDO;
        case GordeEmaitza::MIGRATUTA:
            return IrakurketaEmaitza::MIGRATUTA;
        case GordeEmaitza::ILEGIBLEA:
            Serial.printf("BILTEGIA: «%s» errelearen datuak hautsita daude (tamaina edo ordutegia okerra). "
                          "Lehenetsia erabiliko da.\n", rele_id);
            return IrakurketaEmaitza::ILEGIBLEA;
        case GordeEmaitza::BERTSIO_EZEZAGUNA:
            Serial.printf("BILTEGIA: «%s» errelearen datuak bertsio ezezagunekoak dira (firmware zaharrago bat grabatu da?). "
                          "Lehenetsia erabiliko da.\n", rele_id);
            return IrakurketaEmaitza::ILEGIBLEA;
    }
    return IrakurketaEmaitza::ILEGIBLEA;   // enum-aren balio guztiak gainean daude; hau babesa da
}

bool rele_gordea_idatzi(const char* rele_id, const ReleGordea& r) {
    if (!prest("rele_gordea_idatzi") || !gako_baliozkoa(rele_id)) {
        Serial.println("BILTEGIA: rele_gordea_idatzi: id baliogabea edo NVS itxita. Begiratu: RELEAK taulako id-ak.");
        return false;
    }
    uint8_t berria[RELE_BUFFER_BYTE];
    size_t luzera = rele_gordea_idatzi_bytetara(r, berria, sizeof(berria));
    if (luzera == 0) {
        Serial.printf("BILTEGIA: «%s» errelearen egoera ez da gorde: ordutegiaren kopurua okerra da.\n", rele_id);
        return false;
    }
    // Byte berdinak badaude, ez da ezer idazten: flashak idazketa-ziklo mugatuak ditu.
    uint8_t zaharra[RELE_BUFFER_BYTE];
    if (nvs.isKey(rele_id) && nvs.getBytesLength(rele_id) == luzera
        && nvs.getBytes(rele_id, zaharra, sizeof(zaharra)) == luzera
        && memcmp(zaharra, berria, luzera) == 0) {
        return true;
    }
    if (nvs.putBytes(rele_id, berria, luzera) != luzera) {
        Serial.printf("BILTEGIA: «%s» errelearen egoera ezin izan da idatzi. Begiratu: NVS beteta dagoen edo flasha hautsita.\n", rele_id);
        return false;
    }
    return true;
}

// ---------------------------------------------------------------------------
// Erregistroa
// ---------------------------------------------------------------------------

bool erregistroa_irakurri(Erregistroa* irteera) {
    if (!prest("erregistroa_irakurri")) { return false; }
    *irteera = Erregistroa{};
    if (!nvs.isKey(GAKOA_ERREGISTROA)) {
        return true;   // lehen abiaraztea: erregistro hutsa
    }
    uint8_t byteak[ERREGISTRO_GORDEA_BYTE];
    size_t luzera = nvs.getBytesLength(GAKOA_ERREGISTROA);
    if (luzera != ERREGISTRO_GORDEA_BYTE) {
        // Firmwarea aldatu ondoren gertatzen da (struct-aren tamaina aldatu da): ez da errorea.
        Serial.printf("BILTEGIA: gordetako erregistroaren tamaina (%u) ez dator bat (%u). Erregistro hutsarekin hasten da.\n",
                      (unsigned)luzera, (unsigned)ERREGISTRO_GORDEA_BYTE);
        return true;
    }
    if (nvs.getBytes(GAKOA_ERREGISTROA, byteak, sizeof(byteak)) != luzera) {
        Serial.println("BILTEGIA: ezin da erregistroa irakurri. Begiratu: flasha. Erregistro hutsarekin jarraitzen da.");
        return false;
    }
    if (byteak[0] != 1 && byteak[0] != ERREGISTRO_GORDEA_BERTSIOA) {
        Serial.printf("BILTEGIA: gordetako erregistroaren bertsioa (%u) ez da %u. Erregistro hutsarekin hasten da.\n",
                      (unsigned)byteak[0], (unsigned)ERREGISTRO_GORDEA_BERTSIOA);
        return true;
    }
    memcpy(irteera, byteak + 1, sizeof(Erregistroa));
    // Byteak hautsita badaude, indize okerrek erregistro-eraztunetik kanpo idatziko lukete.
    if (irteera->kopurua > ERREGISTRO_LUZERA || irteera->hasiera >= ERREGISTRO_LUZERA) {
        Serial.println("BILTEGIA: gordetako erregistroa hautsita dago (indize okerrak). Erregistro hutsarekin hasten da.");
        *irteera = Erregistroa{};
    }
    if (byteak[0] == 1) {
        for (Gertaera& g : irteera->gertaerak) { g.kopurua = 1; }   // v1-ean byte hori zaborra izan daiteke
    }
    return true;
}

bool erregistroa_idatzi(const Erregistroa& e) {
    if (!prest("erregistroa_idatzi")) { return false; }
    uint8_t byteak[ERREGISTRO_GORDEA_BYTE];
    byteak[0] = ERREGISTRO_GORDEA_BERTSIOA;
    memcpy(byteak + 1, &e, sizeof(Erregistroa));
    if (nvs.putBytes(GAKOA_ERREGISTROA, byteak, sizeof(byteak)) != sizeof(byteak)) {
        Serial.println("BILTEGIA: ezin da erregistroa idatzi. Begiratu: NVS beteta dagoen edo flasha hautsita.");
        return false;
    }
    return true;
}

// ---------------------------------------------------------------------------
// Abiarazteak
// ---------------------------------------------------------------------------

bool abiarazteak_irakurri(Abiarazteak* a) {
    if (!prest("abiarazteak_irakurri")) { return false; }
    // Gako bakoitza bere motako getter-rekin; gakorik ez badago, 0 (lehen abiaraztea).
    a->zenbakia = nvs.isKey(GAKOA_ZENBAKIA) ? nvs.getUInt(GAKOA_ZENBAKIA, 0) : 0;
    a->segidako_berrabiarazteak = nvs.isKey(GAKOA_SEGIDAKOAK) ? nvs.getUChar(GAKOA_SEGIDAKOAK, 0) : 0;
    a->hurrengo_motiboa = nvs.isKey(GAKOA_MOTIBOA) ? nvs.getShort(GAKOA_MOTIBOA, 0) : 0;
    return true;
}

bool abiarazteak_idatzi(const Abiarazteak& a) {
    if (!prest("abiarazteak_idatzi")) { return false; }
    bool ondo = nvs.putUInt(GAKOA_ZENBAKIA, a.zenbakia) == sizeof(uint32_t)
             && nvs.putUChar(GAKOA_SEGIDAKOAK, a.segidako_berrabiarazteak) == sizeof(uint8_t)
             && nvs.putShort(GAKOA_MOTIBOA, a.hurrengo_motiboa) == sizeof(int16_t);
    if (!ondo) {
        Serial.println("BILTEGIA: ezin dira abiarazte-kontagailuak idatzi. Begiratu: NVS beteta dagoen edo flasha hautsita.");
    }
    return ondo;
}
