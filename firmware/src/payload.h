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

struct SanitizeResult {
  bool pressureBad;  // the BMP180 returned an impossible value: re-initialise it
};
// Replaces readings the database would reject (or that cannot be real) with NAN so the
// rest of the row still posts. An all-zero DHT11 frame (0 degrees, 0 %RH) counts as a failed read.
SanitizeResult sanitize(Reading& r);

// Median of n samples (sorts values in place). 0 for n == 0. Rejects short ADC glitches.
int medianOf(int* values, size_t n);

size_t buildPayload(const Reading& r, char* buf, size_t cap);
bool isAirWarming(uint32_t uptime_ms);
