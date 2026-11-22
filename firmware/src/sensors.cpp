#include "sensors.h"
#include <Adafruit_BMP085.h>
#include <Arduino.h>
#include <DHT.h>
#include <Wire.h>

// Pins (classic ESP32 DevKit). Analog sensors must stay on ADC1.
constexpr uint8_t PIN_SDA = 21;       // BMP180 SDA
constexpr uint8_t PIN_SCL = 22;       // BMP180 SCL
constexpr uint8_t PIN_DHT = 4;        // DHT11 DATA
constexpr uint8_t PIN_AIR = 34;       // MQ-135 AO via 10k/15k divider (ADC1)
constexpr uint8_t PIN_RAIN = 35;      // rain sensor AO (ADC1)
constexpr uint8_t PIN_RAIN_PWR = 27;  // rain sensor VCC, HIGH only while sampling
constexpr uint8_t PIN_BMP_PWR = 25;   // BMP180 VCC (about 1 mA, safe from a GPIO)
constexpr uint8_t PIN_DHT_PWR = 26;   // DHT11 VCC (a few mA, safe from a GPIO)

static DHT dht(PIN_DHT, DHT11);
static Adafruit_BMP085 bmp;
static bool bmpOk = false;

// Median of 15 reads spread over ~22 ms: the ESP32 ADC drops to 0 for a moment while WiFi
// transmits, and a median ignores those samples where a mean would be dragged down.
static int readAnalogMedian(uint8_t pin) {
  int samples[15];
  for (int i = 0; i < 15; i++) {
    samples[i] = analogRead(pin);
    delayMicroseconds(1500);
  }
  return medianOf(samples, 15);
}

void sensorsBegin() {
  pinMode(PIN_BMP_PWR, OUTPUT);
  pinMode(PIN_DHT_PWR, OUTPUT);
  digitalWrite(PIN_BMP_PWR, HIGH);
  digitalWrite(PIN_DHT_PWR, HIGH);
  delay(300);  // let the sensors power up before begin()
  Wire.begin(PIN_SDA, PIN_SCL);
  bmpOk = bmp.begin();
  dht.begin();
  pinMode(PIN_RAIN_PWR, OUTPUT);
  digitalWrite(PIN_RAIN_PWR, LOW);
  analogReadResolution(12);
  analogSetAttenuation(ADC_11db);  // all ADC pins: 0 to about 3.1 V
}

Reading sensorsRead(uint32_t uptime_ms) {
  Reading r;
  r.temp_c = dht.readTemperature();  // NAN on failure
  r.humidity = dht.readHumidity();   // NAN on failure
  if (!bmpOk) bmpOk = bmp.begin();  // retry: the sensor may not have been ready at boot
  r.pressure_pa = bmpOk ? static_cast<float>(bmp.readPressure()) : NAN;
  r.air_raw = readAnalogMedian(PIN_AIR);
  digitalWrite(PIN_RAIN_PWR, HIGH);
  delay(100);  // the module needs time to settle after power-up
  r.rain_raw = readAnalogMedian(PIN_RAIN);
  digitalWrite(PIN_RAIN_PWR, LOW);
  r.air_warming = isAirWarming(uptime_ms);
  if (sanitize(r).pressureBad) bmpOk = false;  // the library returns garbage on I2C errors: re-check the chip next tick
  return r;
}
