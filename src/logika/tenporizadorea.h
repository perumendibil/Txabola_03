// tenporizadorea.h — «piztu/itzali denbora batez»: amaitzean erreleak «tenporizadorerik gabe egongo litzatekeen» egoerara itzultzen da.
// C++ hutsa: Arduino.h gabe, ordenagailuan probatzen da (probak/tenporizadorea_proba.cpp).
// Egitura osoa NVS-n gordetzen da (argirik gabe geratuz gero jarraitzeko); `Tenporizadorea t = {};` = aktibo ez.
#pragma once

#include <stdint.h>

#include "eguzkia.h"
#include "ordutegia.h"

// Amaiera baino 300 s lehenago (5 min) abisatzen da, erreleak berriz pizteko bada (PLAN-fase2.md, 4. puntua).
constexpr int64_t TENPORIZADOREA_ABISU_AURRETIK_S = 300;

struct Tenporizadorea {
    bool aktiboa;
    int64_t amaiera_s;             // UTC segundotan
    bool piztuta;                  // tenporizadoreak ezartzen duen egoera
    bool aurreko_piztuta;          // hasi aurreko egoera (eskuzkoa edo ordutegiarena)
    int64_t aurreko_aldaketa_s;    // hasi aurreko «azken aldaketa»
    bool abisua_bidalita;          // 5 min lehenagoko abisua atera da (berrabiaraztean ez errepikatzeko)
};

enum class TenporizadoreEkintza { EZER_EZ, ABISATU_AURRETIK, AMAITU };

// Tenporizadorea hasi: *piztuta eta *azken_aldaketa_s eguneratzen ditu. Jada aktibo bazegoan, lehenengoaren
// «aurreko_*» mantentzen da (bigarrenak ez du tarteko egoera «aurreko» gisa gordetzen).
void tenporizadorea_hasi(Tenporizadorea* t, bool* piztuta, int64_t* azken_aldaketa_s, bool piztu, int64_t orain_s, uint32_t iraupena_s);

// Aktibo ez edo orain_s < 0 (ordurik gabe) → EZER_EZ: erreleak dagoen bezala geratzen da.
// AMAITU: *piztuta eta *azken_aldaketa_s «aurreko» balioetara itzultzen dira eta tenporizadorea desaktibatzen da;
//   deitzaileak ondoren ordutegia ebaluatu behar du, ohi bezala.
// ABISATU_AURRETIK: behin bakarrik, tenporizadoreak erreleak itzalita dauka, amaieran pizten bada (ondoren_piztuta)
//   eta 300 s edo gutxiago falta badira. Abisua informatzeko bakarrik da: AMAITU berdin gertatzen da.
TenporizadoreEkintza tenporizadorea_ebaluatu(Tenporizadorea* t, bool* piztuta, int64_t* azken_aldaketa_s, bool ondoren_piztuta, int64_t orain_s);

// Amaieran izango den egoera: aurrekoa, eta ordutegiak amaiera_s arte aldaketaren bat egin badu, hura.
bool tenporizadorea_ondoren(const Tenporizadorea& t, const Ordutegia& o, const Kokapena& k);

// Ordutegia ordezkatzen du. Lehenengo, ordutegi ZAHARRAK orain arte egin beharreko azken aldaketa jasotzen da (tenporizadore batek
// ezkutatuta egon daiteke): bestela galdu egingo litzateke. Gero dena «orain» apuntatzen da: bestela, ordutegi berriaren iraganeko
// aldaketa bat beteko litzateke. Bietan hesia orduak itzalita gera liteke. Tenporizadorea martxan badago, «aurreko_*» aldatzen dira.
void ordutegi_berria_ezarri(Tenporizadorea* t, Ordutegia* o, bool* piztuta, int64_t* azken_aldaketa_s, const Ordutegia& berria,
                            int64_t orain_s, const Kokapena& k);

// true = errele itzali bat inork ez du berez piztuko laster: ez dago tenporizadorerik, eta ordutegiak ez du itzalita nahi
// (ordutegirik gabe, edo piztuta egon beharko lukeen orduan eskuz itzalita). Deitzaileak ziurtatzen du itzalita dagoela.
bool itzalita_ahaztuta(const Tenporizadorea& t, const Ordutegia& o, int64_t orain_s, const Kokapena& k);

// Tenporizadorea bertan behera uzten du (eskuzko egoera-agindu batek). Deitzaileak ezartzen du eskatutako egoera.
void tenporizadorea_utzi(Tenporizadorea* t);
