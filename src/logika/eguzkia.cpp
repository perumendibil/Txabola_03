// eguzkia.cpp — NOAAren «General Solar Position Calculations» ekuazioak.
// double erabiltzen da: ESP32-n softwarez egiten da (motela baina deitu bakoitza egunean behin da),
// eta float-ekin (7 digitu) Juliar mendeen koefizienteek minutu-hamarrenak galduko lituzkete.
#include "eguzkia.h"

#include <math.h>

static constexpr double PI_ = 3.14159265358979323846;
static constexpr double ZENITEA_GRAD = 90.833;   // 90° + 0,833° (errefrakzioa eta eguzki-diskoaren erradioa)
static constexpr double JD_EPOCH = 2440587.5;    // 1970-01-01 00:00 UTC, egun juliarretan
static constexpr double JD_J2000 = 2451545.0;
static constexpr int ITERAZIOAK = 2;             // eguneko erdiko balioetatik hasita, 2 nahikoa da <1 s-ra

static double rad_(double g) { return g * PI_ / 180.0; }
static double grad_(double r) { return r * 180.0 / PI_; }

// Egun-kopurua 1970-01-01-etik (Howard Hinnant-en algoritmoa).
static int64_t egunak_epochetik_(int32_t y, int32_t m, int32_t d) {
    y -= m <= 2;
    int64_t era = (y >= 0 ? y : y - 399) / 400;
    int64_t yoe = y - era * 400;
    int64_t doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1;
    int64_t doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    return era * 146097 + doe - 719468;
}

// Deklinazioa (graduak) eta denbora-ekuazioa (minutuak) jd egun juliarrerako.
static void eguzki_posizioa_(double jd, double& dekl_grad, double& denb_ekuazioa_min) {
    double t = (jd - JD_J2000) / 36525.0;
    double l0 = fmod(280.46646 + t * (36000.76983 + t * 0.0003032), 360.0);
    double m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
    double e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
    double c = sin(rad_(m)) * (1.914602 - t * (0.004817 + 0.000014 * t))
             + sin(rad_(2 * m)) * (0.019993 - 0.000101 * t)
             + sin(rad_(3 * m)) * 0.000289;
    double omega = 125.04 - 1934.136 * t;
    double lambda = l0 + c - 0.00569 - 0.00478 * sin(rad_(omega));
    double eps0 = 23.0 + (26.0 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60.0) / 60.0;
    double eps = eps0 + 0.00256 * cos(rad_(omega));
    dekl_grad = grad_(asin(sin(rad_(eps)) * sin(rad_(lambda))));
    double y = tan(rad_(eps) / 2);
    y *= y;
    denb_ekuazioa_min = 4.0 * grad_(y * sin(2 * rad_(l0)) - 2 * e * sin(rad_(m))
                                    + 4 * e * y * sin(rad_(m)) * cos(2 * rad_(l0))
                                    - 0.5 * y * y * sin(4 * rad_(l0))
                                    - 1.25 * e * e * sin(2 * rad_(m)));
}

// Gertaera baten ordua (UTC minutuak egun horren 00:00-tik). irteera: true = irteera, false = sarrera.
// false itzultzen du eguzkia ez bada ateratzen/sartzen.
static bool gertaera_min_(double jd_gaua, const Kokapena& k, bool irteera, double& min_utc) {
    double min = 720.0;   // lehen hurbilketa: eguerdia; gero ordu errealean birkalkulatzen da (dekl. aldatzen delako)
    for (int i = 0; i < ITERAZIOAK + 1; i++) {
        double dekl, denb;
        eguzki_posizioa_(jd_gaua + min / 1440.0, dekl, denb);
        double arg = cos(rad_(ZENITEA_GRAD)) / (cos(rad_(k.lat)) * cos(rad_(dekl)))
                   - tan(rad_(k.lat)) * tan(rad_(dekl));
        if (arg < -1.0 || arg > 1.0) return false;
        double ha = grad_(acos(arg));
        min = 720.0 - 4.0 * (k.lon + (irteera ? ha : -ha)) - denb;
    }
    min_utc = min;
    return true;
}

EguzkiOrduak eguzkia_kalkulatu(int32_t urtea, int32_t hila_1_12, int32_t eguna_1_31, const Kokapena& k) {
    EguzkiOrduak o = {0, 0, false};
    int64_t gaua_s = egunak_epochetik_(urtea, hila_1_12, eguna_1_31) * 86400;
    double jd_gaua = JD_EPOCH + (double)(gaua_s / 86400);
    double irt_min, sar_min;
    if (!gertaera_min_(jd_gaua, k, true, irt_min) || !gertaera_min_(jd_gaua, k, false, sar_min)) return o;
    o.irteera_s = gaua_s + (int64_t)lround(irt_min * 60.0);
    o.sarrera_s = gaua_s + (int64_t)lround(sar_min * 60.0);
    o.baliozkoa = true;
    return o;
}
