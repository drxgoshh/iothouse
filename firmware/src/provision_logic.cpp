#include "provision_logic.h"
#include <cstdio>
#include <cstring>

bool credentialsValid(const char* ssid, const char* pass) {
  size_t s = strlen(ssid);
  size_t p = strlen(pass);
  if (s < 1 || s > 32) return false;
  return p == 0 || (p >= 8 && p <= 63);
}

size_t htmlEscape(const char* in, char* out, size_t cap) {
  size_t used = 0;
  for (; *in; ++in) {
    const char* rep = nullptr;
    char single[2] = {*in, 0};
    switch (*in) {
      case '&': rep = "&amp;"; break;
      case '<': rep = "&lt;"; break;
      case '>': rep = "&gt;"; break;
      case '"': rep = "&quot;"; break;
      case '\'': rep = "&#39;"; break;
      default: rep = single;
    }
    size_t n = strlen(rep);
    if (used + n + 1 > cap) return 0;
    memcpy(out + used, rep, n);
    used += n;
  }
  if (used + 1 > cap) return 0;
  out[used] = '\0';
  return used;
}

WifiAction decideWifi(bool hasSaved, bool connected, uint32_t msSinceBegin) {
  if (connected) return WifiAction::Connected;
  if (!hasSaved || msSinceBegin >= CONNECT_TIMEOUT_MS) return WifiAction::OpenPortal;
  return WifiAction::Wait;
}

bool shouldRetrySaved(bool hasSaved, uint32_t msSinceLastRetry) {
  return hasSaved && msSinceLastRetry >= RETRY_SAVED_MS;
}

void apName(uint64_t mac, char* out, size_t cap) {
  snprintf(out, cap, "IoTHouse-%04X", static_cast<unsigned>(mac & 0xFFFF));
}

uint64_t macFromEfuse(uint64_t efuse) {
  uint64_t mac = 0;
  for (int i = 0; i < 6; i++) mac = (mac << 8) | ((efuse >> (8 * i)) & 0xFF);
  return mac;
}
