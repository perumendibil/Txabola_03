// biltegia.h — NVS-a (flash) irakurtzen eta idazten duen modulu bakarra: erreleen egoera, erregistroa eta abiarazte-kontagailuak.
// Funtzio guztiek NVSak behar duen denbora bakarrik hartzen dute; ez dago itxaronaldirik.
// Edozein bool-ek false itzultzen badu, deitzaileak BILTEGI_ERROREA apuntatu eta egoera-mezuan jarri behar du.
#pragma once

#include <stdint.h>

#include "../konfigurazioa.h"
#include "../logika/mezuak.h"
#include "../logika/zaintza.h"

// NVSko bizitza-iraupen luzeko kontagailuak. Bakoitza bere gakoan gordetzen da (ez struct osoa): horrela
// konpilatzaileak struct-ean sartzen duen betegarriak ez du formatua aldatzen.
struct Abiarazteak {
    uint32_t zenbakia;                  // abiarazte-zenbakia (gertaeren «abiaraztea» eremua)
    uint8_t segidako_berrabiarazteak;   // MQTT gabe egindako berrabiarazte jarraiak; Konexioa-n kargatzen da
    int16_t hurrengo_motiboa;           // AbiarazteMotiboa: .ino-k ESP.restart() propio baten aurretik apuntatzen du
};

enum class IrakurketaEmaitza { ONDO, MIGRATUTA, HUTSIK, ILEGIBLEA };

// false = NVS ez da ireki. Lehen funtzioa, beste edozeinen aurretik.
bool biltegia_hasieratu();

// HUTSIK: gakoa ez dago (lehen abiaraztea). BERTSIO_EZEZAGUNA ere ILEGIBLEA da.
// MIGRATUTA: deitzaileak bertsio berrian berriz gorde behar du.
IrakurketaEmaitza rele_gordea_irakurri(const char* rele_id, ReleGordea* irteera);
// Byteak aldatu badira bakarrik idazten du (flasha ez higatzeko). false = idazketak huts egin du.
bool rele_gordea_idatzi(const char* rele_id, const ReleGordea& r);

// Erregistroa informazioa da, ez kritikoa: bertsioa edo tamaina desberdina bada (firmwarea aldatu ondoren),
// erregistro hutsa itzultzen du eta true. false = NVSak huts egin du benetan.
bool erregistroa_irakurri(Erregistroa* irteera);
bool erregistroa_idatzi(const Erregistroa& e);

// Gakorik ez badago (lehen abiaraztea): zeroak eta true.
bool abiarazteak_irakurri(Abiarazteak* a);
bool abiarazteak_idatzi(const Abiarazteak& a);
