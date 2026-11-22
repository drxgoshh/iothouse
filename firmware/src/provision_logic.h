#pragma once
#include <cstddef>
#include <cstdint>

constexpr uint32_t CONNECT_TIMEOUT_MS = 20000;  // saved network must join within this
constexpr uint32_t RETRY_SAVED_MS = 60000;      // while the portal is open, retry the saved network this often

enum class WifiAction { Wait, Connected, OpenPortal };

// SSID 1..32 bytes; password empty (open network) or 8..63 characters.
bool credentialsValid(const char* ssid, const char* pass);
// Escapes & < > " ' into out. Returns bytes written, or 0 if cap is too small.
size_t htmlEscape(const char* in, char* out, size_t cap);
WifiAction decideWifi(bool hasSaved, bool connected, uint32_t msSinceBegin);
bool shouldRetrySaved(bool hasSaved, uint32_t msSinceLastRetry);
// ESP.getEfuseMac() stores the first MAC byte in the lowest bits; this returns the usual display order.
uint64_t macFromEfuse(uint64_t efuse);
// "IoTHouse-XXXX" from the low 16 bits of the MAC.
void apName(uint64_t mac, char* out, size_t cap);
