#pragma once
#include <cstddef>

bool provisionLoad(char* ssid, size_t ssidCap, char* pass, size_t passCap);  // false when nothing is saved
void provisionSave(const char* ssid, const char* pass);
void portalStart();  // open AP "IoTHouse-XXXX" + captive portal on 192.168.4.1
void portalLoop();   // call every loop while the portal is open
