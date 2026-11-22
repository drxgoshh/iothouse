#pragma once

void netBegin();                 // load saved WiFi, start joining, start NTP (TLS needs a valid clock)
void netLoop();                  // call every loop: opens the setup portal when WiFi can't be joined
bool netPost(const char* json);  // true on HTTP 2xx
