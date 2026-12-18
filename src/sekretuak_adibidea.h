// sekretuak_adibidea.h — kopiatu src/sekretuak.h izenarekin eta bete.
// sekretuak.h ez da gitera igotzen (.gitignore): biltegia publikoa da.
#pragma once

constexpr const char* WIFI_SSID = "BETETZEKO";
constexpr const char* WIFI_PASAHITZA = "BETETZEKO";
constexpr const char* MQTT_ERABILTZAILEA = "txabola-esp32";
constexpr const char* MQTT_PASAHITZA = "BETETZEKO";
// Gaia dakienak abisuak irakurtzen ditu: luzea eta ausazkoa izan behar du (24 karaktere gutxienez).
constexpr const char* NTFY_GAIA = "BETETZEKO";
// healthchecks.io-ko «ping URL»: https://hc-ping.com/<uuid>. Sekretua da (nork daki URL-a, «bizirik nago» faltsua bidal dezake).
// Egiteko: healthchecks.io-n check bat sortu (period 5 min, grace 25 min), ntfy integrazioa gehitu, eta URL-a hemen jarri.
constexpr const char* LATIDO_URL = "BETETZEKO";
// BETETZEKO: cuadra-ren koordenatuak 0,1°-ra biribilduta (biltegi publikoan ez jarri zehatzak). Oilategiko argiaren
// ordutegiak (ARGIA modua) eguzkiaren irteera/sarrera kalkulatzeko erabiltzen ditu. 0 eta 0 → ez dago kokapenik.
constexpr double KOKAPENA_LAT = 0.0;
constexpr double KOKAPENA_LON = 0.0;
