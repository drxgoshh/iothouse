#pragma once
#include <cmath>
#include <cstddef>
#include <cstdint>

struct Reading {
  float temp_c;
  float humidity;
  float pressure_pa;
  int air_raw;
  int rain_raw;
  bool air_warming;
};

size_t buildPayload(const Reading& r, char* buf, size_t cap);
bool isAirWarming(uint32_t uptime_ms);
