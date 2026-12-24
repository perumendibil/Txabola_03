// Ordezkoa: ikus Arduino.h.
#pragma once
#include "../Arduino.h"
typedef int gpio_num_t;
inline int gpio_set_level(gpio_num_t pina, uint32_t maila) { sim_pinak[pina] = static_cast<int>(maila); return 0; }
