// Arduino.h-ren ordezkoa, ordenagailuan Txabola_03.ino bera exekutatzeko (probak/ino_proba.cpp). Benetako nukleotik erabiltzen dena bakarrik.
#pragma once
#include <math.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#define HIGH 1
#define LOW 0
#define OUTPUT 3
#define RTC_NOINIT_ATTR

// Erloju birtuala: probak aurreratzen du. Abiaraztetik igarotakoa; delay()-k ere aurrera eramaten du.
extern uint64_t sim_abiaraztetik_ms;
extern uint32_t sim_urratsa_ms;     // delay() bakoitzak zenbat aurreratzen duen: orduak segundo gutxitan probatzeko
extern bool sim_seriea;             // true = serieko mezuak pantailan (proba bat aztertzeko)
extern int sim_pinak[40];

inline uint32_t millis() { return static_cast<uint32_t>(sim_abiaraztetik_ms); }
inline uint32_t micros() { return static_cast<uint32_t>(sim_abiaraztetik_ms * 1000); }
inline void delay(uint32_t) { sim_abiaraztetik_ms += sim_urratsa_ms; }
inline void pinMode(uint8_t, uint8_t) {}
inline void digitalWrite(uint8_t pina, uint8_t maila) { sim_pinak[pina] = maila; }

struct SerialOrdezkoa {
    void begin(uint32_t) {}
    void flush() {}
    void println(const char* t = "") { if (sim_seriea) { puts(t); } }
    void printf(const char* f, ...) {
        if (!sim_seriea) { return; }
        va_list a; va_start(a, f); vprintf(f, a); va_end(a);
    }
};
inline SerialOrdezkoa Serial;

struct EspOrdezkoa { void restart() { sim_berrabiarazi_eskatua = true; } static inline bool sim_berrabiarazi_eskatua = false; };
inline EspOrdezkoa ESP;
