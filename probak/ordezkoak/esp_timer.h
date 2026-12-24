// Ordezkoa: ikus Arduino.h.
#pragma once
#include "Arduino.h"
inline int64_t esp_timer_get_time() { return static_cast<int64_t>(sim_abiaraztetik_ms) * 1000; }
