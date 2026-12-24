// tenporizadorea.cpp — ikus tenporizadorea.h.
#include "tenporizadorea.h"

void tenporizadorea_hasi(Tenporizadorea* t, bool* piztuta, int64_t* azken_aldaketa_s, bool piztu, int64_t orain_s, uint32_t iraupena_s) {
    if (!t->aktiboa) {
        t->aurreko_piztuta = *piztuta;
        t->aurreko_aldaketa_s = *azken_aldaketa_s;
    }
    t->aktiboa = true;
    t->amaiera_s = orain_s + iraupena_s;
    t->piztuta = piztu;
    t->abisua_bidalita = false;
    *piztuta = piztu;
    *azken_aldaketa_s = orain_s;
}

TenporizadoreEkintza tenporizadorea_ebaluatu(Tenporizadorea* t, bool* piztuta, int64_t* azken_aldaketa_s, bool ondoren_piztuta, int64_t orain_s) {
    if (!t->aktiboa || orain_s < 0) { return TenporizadoreEkintza::EZER_EZ; }

    if (orain_s >= t->amaiera_s) {
        *piztuta = t->aurreko_piztuta;
        *azken_aldaketa_s = t->aurreko_aldaketa_s;
        t->aktiboa = false;
        return TenporizadoreEkintza::AMAITU;
    }

    // Abisua soilik erreleak berriz piztuko bada: «piztu 1 h» ez du abisurik behar.
    if (!t->piztuta && ondoren_piztuta && !t->abisua_bidalita && t->amaiera_s - orain_s <= TENPORIZADOREA_ABISU_AURRETIK_S) {
        t->abisua_bidalita = true;
        return TenporizadoreEkintza::ABISATU_AURRETIK;
    }
    return TenporizadoreEkintza::EZER_EZ;
}

bool tenporizadorea_ondoren(const Tenporizadorea& t, const Ordutegia& o, const Kokapena& k) {
    // Ordutegiak «aurreko azken aldaketa» baino berriagoa den aldaketa bat egin badu amaiera arte, hark agintzen du.
    switch (ordutegia_ebaluatu(o, t.amaiera_s, t.aurreko_aldaketa_s, k)) {
        case Ekintza::PIZTU: return true;
        case Ekintza::ITZALI: return false;
        case Ekintza::EZER_EZ: break;
    }
    return t.aurreko_piztuta;
}

void ordutegi_berria_ezarri(Tenporizadorea* t, Ordutegia* o, bool* piztuta, int64_t* azken_aldaketa_s, const Ordutegia& berria,
                            int64_t orain_s, const Kokapena& k) {
    bool* egoera = t->aktiboa ? &t->aurreko_piztuta : piztuta;
    const Ekintza zaharrarena = ordutegia_ebaluatu(*o, orain_s, t->aktiboa ? t->aurreko_aldaketa_s : *azken_aldaketa_s, k);
    if (zaharrarena != Ekintza::EZER_EZ) { *egoera = (zaharrarena == Ekintza::PIZTU); }
    *o = berria;
    *azken_aldaketa_s = orain_s;
    if (t->aktiboa) { t->aurreko_aldaketa_s = orain_s; }
}

bool itzalita_ahaztuta(const Tenporizadorea& t, const Ordutegia& o, int64_t orain_s, const Kokapena& k) {
    if (t.aktiboa) { return false; }
    // ALDAKETA_EZEZAGUNA-rekin ordutegiaren azken aldaketa itzultzen du beti: ordutegiak orain nahi duena.
    return ordutegia_ebaluatu(o, orain_s, ALDAKETA_EZEZAGUNA, k) != Ekintza::ITZALI;
}

void tenporizadorea_utzi(Tenporizadorea* t) {
    t->aktiboa = false;
}
