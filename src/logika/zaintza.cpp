// zaintza.cpp — ikus zaintza.h.
#include "zaintza.h"

#include "ordutegia.h"

namespace {

constexpr uint32_t MS_SEGUNDOKO = 1000;

// Etena itxi: laburra bada kontagailuari gehitzen zaio; bestela erabakian gertaera bat uzten da.
// Denborak unsigned kenketaz: millis()-ek buelta ematen duenean ere zuzena da.
void etena_itxi(bool* irekita, uint32_t hasiera_ms, uint32_t orain_ms, GertaeraMota mota,
                uint16_t* eten_laburrak, KonexioErabakia* erabakia) {
    if (!*irekita) { return; }
    *irekita = false;
    uint32_t iraupena_s = (orain_ms - hasiera_ms) / MS_SEGUNDOKO;
    if (iraupena_s < ETEN_LABUR_MAX_S) {
        if (*eten_laburrak < UINT16_MAX) { (*eten_laburrak)++; }
        return;
    }
    erabakia->amaitutako_etena = mota;
    erabakia->etenaldia_s = iraupena_s;
}

}  // namespace

void erregistroa_gehitu(Erregistroa* e, const Gertaera& g) {
    if (g.mota == GertaeraMota::WIFI_ETENA || g.mota == GertaeraMota::MQTT_ETENA) {
        for (uint8_t i = e->kopurua; i > 0; i--) {   // berrienetik zaharrenera
            Gertaera& z = e->gertaerak[(e->hasiera + i - 1) % ERREGISTRO_LUZERA];
            if (z.abiaraztea != g.abiaraztea || g.piztuta_s - z.piztuta_s >= ETEN_TALDE_S) { break; }
            if (z.mota != g.mota || z.xehetasuna != g.xehetasuna) { continue; }
            if (z.kopurua < UINT8_MAX) { z.kopurua++; }
            z.iraupena_s += g.iraupena_s;
            return;
        }
    }
    if (e->kopurua < ERREGISTRO_LUZERA) {
        e->gertaerak[(e->hasiera + e->kopurua) % ERREGISTRO_LUZERA] = g;
        e->kopurua++;
        return;
    }
    e->gertaerak[e->hasiera] = g;
    e->hasiera = (e->hasiera + 1) % ERREGISTRO_LUZERA;
}

uint8_t erregistroa_orduak_zuzendu(Erregistroa* e, uint32_t abiaraztea, int64_t orain_s, uint32_t piztuta_orain_s) {
    if (orain_s < 0) { return 0; }
    uint8_t aldatuak = 0;
    for (uint8_t i = 0; i < e->kopurua; i++) {
        Gertaera& g = e->gertaerak[(e->hasiera + i) % ERREGISTRO_LUZERA];
        if (g.abiaraztea != abiaraztea || g.ordua_s >= 0 || g.piztuta_s > piztuta_orain_s) { continue; }
        g.ordua_s = orain_s - static_cast<int64_t>(piztuta_orain_s - g.piztuta_s);
        aldatuak++;
    }
    return aldatuak;
}

uint32_t berrabiarazteko_muga_ms(uint8_t segidako_berrabiarazteak) {
    // Bider bi egiten da muga gainditu arte; desplazamendua erabiliz 2^255 kalkulatzeak gainezka egingo luke.
    uint32_t muga_ms = BERRABIARAZTE_OINARRIA_MS;
    for (uint8_t i = 0; i < segidako_berrabiarazteak && muga_ms < BERRABIARAZTE_MAX_MS; i++) {
        muga_ms *= 2;
    }
    return muga_ms < BERRABIARAZTE_MAX_MS ? muga_ms : BERRABIARAZTE_MAX_MS;
}

KonexioErabakia konexioa_eguneratu(Konexioa* k, uint32_t orain_ms, bool wifi_ok, bool ordua_ok, bool mqtt_ok) {
    KonexioErabakia erabakia = {false, false, GertaeraMota::WIFI_ETENA, false, 0};
    if (!wifi_ok) { mqtt_ok = false; }   // wifirik gabe ez dago MQTT

    if (!k->hasieratuta) {
        k->hasieratuta = true;
        k->mqtt_gabe_hasiera_ms = orain_ms;   // abiaraztetik hasita kontatzen da
    }

    // Wifia: itzuli da edo galdu da
    if (wifi_ok && !k->wifi_zegoen) {
        etena_itxi(&k->wifi_etena_irekita, k->wifi_etena_hasiera_ms, orain_ms, GertaeraMota::WIFI_ETENA,
                   &k->eten_laburrak, &erabakia);
        k->wifi_itzuli_ms = orain_ms;
        k->saiakera_egina = false;            // «wifia itzuli bezain laster» saiatzeko
    }
    if (!wifi_ok && k->wifi_zegoen) {
        etena_itxi(&k->mqtt_etena_irekita, k->mqtt_etena_hasiera_ms, orain_ms, GertaeraMota::MQTT_ETENA,
                   &k->eten_laburrak, &erabakia);
        k->wifi_etena_irekita = true;
        k->wifi_etena_hasiera_ms = orain_ms;
        k->saiakera_egina = false;            // WiFi.begin berehala
    }

    // MQTT: wifia dagoenean galtzen bada, etena da; wifia galtzen bada, wifi-etena da (ez da bitan kontatzen)
    if (mqtt_ok) {
        k->mqtt_izan_da = true;
        etena_itxi(&k->mqtt_etena_irekita, k->mqtt_etena_hasiera_ms, orain_ms, GertaeraMota::MQTT_ETENA,
                   &k->eten_laburrak, &erabakia);
        k->segidako_berrabiarazteak = 0;
    } else if (wifi_ok && k->mqtt_izan_da && !k->mqtt_etena_irekita) {
        k->mqtt_etena_irekita = true;
        k->mqtt_etena_hasiera_ms = orain_ms;
        erabakia.mqtt_etena_hasi_da = true;
    }
    if (!mqtt_ok && k->mqtt_zegoen) { k->mqtt_gabe_hasiera_ms = orain_ms; }

    if (!mqtt_ok) {
        // TLS-ak ordua behar badu ere, NTP hautsi batek ez du MQTT gabe uzten: NTP_ITXARON_MAX_MS ondoren saiatzen da hala ere.
        bool atea_zabalik = !wifi_ok || ordua_ok || (orain_ms - k->wifi_itzuli_ms) >= NTP_ITXARON_MAX_MS;
        bool garaia_da = !k->saiakera_egina || (orain_ms - k->azken_saiakera_ms) >= KONEXIO_SAIAKERA_TARTE_MS;
        if (atea_zabalik && garaia_da) {
            erabakia.saiatu = true;
            k->saiakera_egina = true;
            k->azken_saiakera_ms = orain_ms;
        }
        erabakia.berrabiarazi = (orain_ms - k->mqtt_gabe_hasiera_ms) >= berrabiarazteko_muga_ms(k->segidako_berrabiarazteak);
    }

    k->wifi_zegoen = wifi_ok;
    k->mqtt_zegoen = mqtt_ok;
    return erabakia;
}

bool abisua_onartu(AbisuKontua* a, int64_t orain_s) {
    // Ordurik gabe (-1) uneko egunaren kontuan jarraitzen da: bestela ordurik gabe abiarazten den
    // berrabiarazte-begizta batek kontua zeroratuko luke abiarazte bakoitzean.
    if (orain_s >= 0) {
        OrduLokala o = utc_lokalera(orain_s);
        const int32_t eguna_kodea = o.urtea * 10000 + o.hila_1_12 * 100 + o.eguna_1_31;
        if (eguna_kodea != a->eguna_kodea) {
            a->eguna_kodea = eguna_kodea;
            a->kopurua = 0;
        }
    }
    if (a->kopurua >= ABISU_MAX_EGUNEKO) { return false; }
    a->kopurua++;
    return true;
}

bool latidoa_behar_da(uint32_t orain_ms, uint32_t azken_ms, bool behin_bidalia, bool mqtt_ok) {
    if (!mqtt_ok) { return false; }
    return !behin_bidalia || (orain_ms - azken_ms) >= LATIDO_TARTEA_MS;
}
