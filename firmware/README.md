# Firmware

PlatformIO + Arduino for a classic ESP32 DevKit (WROOM).

1. `cp src/config.example.h src/config.h` and fill in the Supabase URL and key (`config.h` is git-ignored). WiFi is not set here.
2. `pio run -e esp32dev -t upload`, then `pio device monitor`.
3. **WiFi setup:** with no saved network (or when the saved one can't be joined for 20 s) the board opens an **open** WiFi network named `IoTHouse-XXXX`. Join it from a phone, a setup page opens (or browse to `http://192.168.4.1`), pick your network, enter the password, Save. The board restarts and joins. If your router is gone for good it keeps the portal open and retries the saved network every minute.
4. Expect one line per 3 s ending `HTTP 201`.
5. Sensor-only bring-up (no WiFi): `pio run -e sensors -t upload`.
6. Unit tests (no board needed): `pio test -e native`.

## Pins

| ESP32 | Sensor |
|---|---|
| GPIO21 / GPIO22 | BMP180 SDA / SCL (I2C) |
| GPIO4 | DHT11 DATA |
| GPIO34 | MQ-135 AO through a 10k (series) / 15k (to GND) divider |
| GPIO35 | Rain sensor AO |
| GPIO27 | Rain sensor VCC (HIGH only while sampling) |
| GPIO25 | BMP180 VCC |
| GPIO26 | DHT11 VCC |
| VIN (5V) | MQ-135 VCC |
| GND | all sensor grounds |

MQ-135 AO can reach 5V; without the divider it can damage GPIO34. Analog sensors stay on ADC1 (GPIO32-39) because ADC2 does not work while WiFi is on.
