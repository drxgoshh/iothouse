#include "payload.h"
#include <cstdarg>
#include <cstdio>

namespace {
struct Out {
  char* buf;
  size_t cap;
  size_t used;
  bool ok;
};

void put(Out& o, const char* fmt, ...) {
  if (!o.ok) return;
  va_list ap;
  va_start(ap, fmt);
  int w = vsnprintf(o.buf + o.used, o.cap - o.used, fmt, ap);
  va_end(ap);
  if (w < 0 || static_cast<size_t>(w) >= o.cap - o.used) o.ok = false;
  else o.used += static_cast<size_t>(w);
}

void putFloat(Out& o, const char* key, float v, bool& first) {
  if (std::isnan(v)) return;
  put(o, first ? "\"%s\":%.1f" : ",\"%s\":%.1f", key, static_cast<double>(v));
  first = false;
}
}  // namespace

size_t buildPayload(const Reading& r, char* buf, size_t cap) {
  if (cap == 0) return 0;
  Out o{buf, cap, 0, true};
  bool first = true;
  put(o, "{");
  putFloat(o, "temp_c", r.temp_c, first);
  putFloat(o, "humidity", r.humidity, first);
  putFloat(o, "pressure_pa", r.pressure_pa, first);
  put(o, "%s\"air_raw\":%d,\"rain_raw\":%d,\"air_warming\":%s}", first ? "" : ",", r.air_raw,
      r.rain_raw, r.air_warming ? "true" : "false");
  return o.ok ? o.used : 0;
}

bool isAirWarming(uint32_t uptime_ms) { return uptime_ms < 60000; }

SanitizeResult sanitize(Reading& r) {
  SanitizeResult res{false};
  if (!std::isnan(r.pressure_pa) && (r.pressure_pa < 30000.0f || r.pressure_pa > 110000.0f)) {
    r.pressure_pa = NAN;
    res.pressureBad = true;
  }
  if (!std::isnan(r.humidity) && r.humidity == 0.0f) {
    r.temp_c = NAN;
    r.humidity = NAN;
  }
  if (!std::isnan(r.temp_c) && (r.temp_c < -40.0f || r.temp_c > 85.0f)) r.temp_c = NAN;
  if (!std::isnan(r.humidity) && (r.humidity < 0.0f || r.humidity > 100.0f)) r.humidity = NAN;
  return res;
}

int medianOf(int* values, size_t n) {
  if (n == 0) return 0;
  for (size_t i = 1; i < n; i++) {  // insertion sort: n is tiny
    int key = values[i];
    size_t j = i;
    while (j > 0 && values[j - 1] > key) {
      values[j] = values[j - 1];
      j--;
    }
    values[j] = key;
  }
  return values[n / 2];
}
