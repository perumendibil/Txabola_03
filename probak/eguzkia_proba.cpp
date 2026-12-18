// eguzkia_proba.cpp — src/logika/eguzkia.cpp-ren proba, ordenagailuan (plakarik gabe).
//
// Konpilatu eta exekutatu (Txabola_03/ karpetatik):
//   C:\mingw64\bin\g++.exe -std=c++17 -Wall -Wextra -Werror -I src src/logika/eguzkia.cpp probak/eguzkia_proba.cpp -o probak/eguzkia_proba.exe
//   probak/eguzkia_proba.exe
//
// Erreferentziak: timeanddate.com, Bilbo (43,26 N 2,93 W), kontsultatua 2026-12-18. Orrien URLak:
//   https://www.timeanddate.com/sun/spain/bilbao?month=M&year=2026   (M = 3, 6, 10, 12)
// Ordu lokala minutu osoetan dago (iturriak ez du segundorik ematen) → ±60 s errore naturala;
// probako kokapena 43,3 N 2,9 W da (Bilbotik ~5 km): tolerantzia ±120 s.
// NOAAren kalkulagailua (gml.noaa.gov/grad/solcalc) interaktiboa da: ezin izan da hemendik irakurri.
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

#include "logika/eguzkia.h"

static void egiaztatu_(bool ondo, const char* testua, int lerroa) {
    if (!ondo) {
        printf("HUTSEGITEA, %d. lerroa: %s\n", lerroa, testua);
        exit(1);
    }
}
#define EGIAZTATU(x) egiaztatu_((x), #x, __LINE__)

constexpr int64_t TOLERANTZIA_S = 120;

// UTC gaueko 00:00 → epoch segundoak (Howard Hinnant-en algoritmoa; proba hau funtzioarekiko independentea da).
static int64_t eguna_epoch_s(int64_t y, int64_t m, int64_t d) {
    y -= m <= 2;
    int64_t era = (y >= 0 ? y : y - 399) / 400;
    int64_t yoe = y - era * 400;
    int64_t doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1;
    int64_t doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    return (era * 146097 + doe - 719468) * 86400;
}

struct Erreferentzia {
    int32_t hila, eguna;
    int32_t desfasea_h;                       // UTC+1 (CET) edo UTC+2 (CEST) data horretan
    int32_t irt_h, irt_m, sar_h, sar_m;       // ordu lokala, iturritik kopiatua
    const char* iturria;
};

static const Erreferentzia ERREFERENTZIAK[] = {
    {6, 21, 2, 6, 31, 21, 55, "timeanddate ?month=6, 21. errenkada: 6:31 / 21:55 (CEST)"},
    {12, 21, 1, 8, 40, 17, 39, "timeanddate ?month=12, 21. errenkada: 8:40 / 17:39 (CET)"},
    {3, 20, 1, 7, 15, 19, 23, "timeanddate ?month=3, 20. errenkada: 7:15 / 19:23 (CET)"},
    {3, 29, 2, 7, 59, 20, 34, "timeanddate ?month=3, 29. errenkada: 7:59 / 20:34 (CEST, aldaketa-eguna)"},
    {10, 25, 1, 7, 37, 18, 13, "timeanddate ?month=10, 25. errenkada: 7:37 / 18:13 (CET, aldaketa-eguna)"},
};

int main() {
    const Kokapena bilbo = {43.3, -2.9};
    int64_t gehienezkoa_s = 0;
    for (const Erreferentzia& e : ERREFERENTZIAK) {
        EguzkiOrduak o = eguzkia_kalkulatu(2026, e.hila, e.eguna, bilbo);
        int64_t gaua = eguna_epoch_s(2026, e.hila, e.eguna);
        int64_t irt_espero = gaua + ((e.irt_h - e.desfasea_h) * 60 + e.irt_m) * 60;
        int64_t sar_espero = gaua + ((e.sar_h - e.desfasea_h) * 60 + e.sar_m) * 60;
        int64_t d1 = o.irteera_s - irt_espero, d2 = o.sarrera_s - sar_espero;
        printf("%s\n   irteera %+lld s, sarrera %+lld s\n", e.iturria, (long long)d1, (long long)d2);
        EGIAZTATU(o.baliozkoa);
        EGIAZTATU(llabs(d1) <= TOLERANTZIA_S);
        EGIAZTATU(llabs(d2) <= TOLERANTZIA_S);
        if (llabs(d1) > gehienezkoa_s) gehienezkoa_s = llabs(d1);
        if (llabs(d2) > gehienezkoa_s) gehienezkoa_s = llabs(d2);
    }
    printf("Gehienezko diferentzia: %lld s\n", (long long)gehienezkoa_s);

    // Poloa, udako solstizioa: eguzkia ez da sartzen → ez baliozkoa (zaborrik ez).
    EGIAZTATU(!eguzkia_kalkulatu(2026, 6, 21, {80.0, 0.0}).baliozkoa);
    // Poloa, neguko solstizioa: ez da ateratzen.
    EGIAZTATU(!eguzkia_kalkulatu(2026, 12, 21, {80.0, 0.0}).baliozkoa);

    printf("eguzkia_proba: ondo\n");
    return 0;
}
