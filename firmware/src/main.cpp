#include <Arduino.h>
#ifdef SENSORS_ONLY
#include <Wire.h>
#endif
#ifndef SENSORS_ONLY
#include "net.h"
#endif
#include "payload.h"
#include "sensors.h"

constexpr uint32_t TICK_MS = 3000;
static uint32_t lastTick = 0;

void setup() {
  Serial.begin(115200);
  sensorsBegin();
#ifdef SENSORS_ONLY
  Serial.print("I2C scan:");
  int found = 0;
  for (uint8_t a = 1; a < 127; a++) {
    Wire.beginTransmission(a);
    if (Wire.endTransmission() == 0) {
      Serial.printf(" 0x%02X", a);
      found++;
    }
  }
  Serial.println(found ? "  (BMP180 is 0x77)" : " none");
#endif
#ifndef SENSORS_ONLY
  netBegin();
#endif
}

void loop() {
#ifndef SENSORS_ONLY
  netLoop();
#endif
  uint32_t now = millis();
  if (now - lastTick < TICK_MS) {
    delay(2);
    return;
  }
  lastTick = now;

  Reading r = sensorsRead(now);
  char json[192];
  if (buildPayload(r, json, sizeof json) == 0) {
    Serial.println("payload too large");
    return;
  }
#ifdef SENSORS_ONLY
  Serial.printf("T=%.1fC H=%.1f%% P=%.0fPa air=%d rain=%d warming=%d\n", r.temp_c, r.humidity,
                r.pressure_pa, r.air_raw, r.rain_raw, r.air_warming);
#else
  netPost(json);
#endif
}
