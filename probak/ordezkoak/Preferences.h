// Preferences-en ordezkoa: NVS-a memorian. Berrabiarazteen artean irauten du (probak nahita ezabatu ezean).
#pragma once
#include <stdint.h>
#include <string.h>
#include <map>
#include <string>
#include <vector>
inline std::map<std::string, std::vector<uint8_t>> sim_nvs;
struct Preferences {
    bool begin(const char*, bool) { return true; }
    bool isKey(const char* g) { return sim_nvs.count(g) > 0; }
    size_t getBytesLength(const char* g) { return isKey(g) ? sim_nvs[g].size() : 0; }
    size_t getBytes(const char* g, void* b, size_t max) {
        const size_t n = getBytesLength(g);
        if (n == 0 || n > max) { return 0; }
        memcpy(b, sim_nvs[g].data(), n);
        return n;
    }
    size_t putBytes(const char* g, const void* b, size_t n) {
        const uint8_t* p = static_cast<const uint8_t*>(b);
        sim_nvs[g].assign(p, p + n);
        return n;
    }
    template <typename T> T irakurri(const char* g, T lehenetsia) { T v = lehenetsia; getBytes(g, &v, sizeof(v)); return v; }
    uint32_t getUInt(const char* g, uint32_t l) { return irakurri(g, l); }
    uint8_t getUChar(const char* g, uint8_t l) { return irakurri(g, l); }
    int16_t getShort(const char* g, int16_t l) { return irakurri(g, l); }
    size_t putUInt(const char* g, uint32_t v) { return putBytes(g, &v, sizeof(v)); }
    size_t putUChar(const char* g, uint8_t v) { return putBytes(g, &v, sizeof(v)); }
    size_t putShort(const char* g, int16_t v) { return putBytes(g, &v, sizeof(v)); }
};
