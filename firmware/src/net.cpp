#include "net.h"
#include <Arduino.h>
#include <HTTPClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <time.h>
#include "config.h"
#include "provision.h"
#include "provision_logic.h"

static bool clockSet() { return time(nullptr) > 1700000000; }

static char savedSsid[33];
static char savedPass[65];
static bool hasSaved = false;
static bool portalOpen = false;
static uint32_t lastConnectedMs = 0;  // last time WiFi was up (boot time until first join)
static uint32_t lastRetryMs = 0;

void netBegin() {
  hasSaved = provisionLoad(savedSsid, sizeof savedSsid, savedPass, sizeof savedPass);
  WiFi.mode(WIFI_STA);
  if (hasSaved) {
    WiFi.begin(savedSsid, savedPass);
    Serial.printf("WiFi: joining saved network \"%s\"\n", savedSsid);
  } else {
    Serial.println("WiFi: no saved network");
  }
  lastConnectedMs = millis();
  configTime(0, 0, "pool.ntp.org", "time.google.com");
}

void netLoop() {
  uint32_t now = millis();
  bool connected = WiFi.status() == WL_CONNECTED;
  if (connected) lastConnectedMs = now;

  if (!portalOpen) {
    if (decideWifi(hasSaved, connected, now - lastConnectedMs) == WifiAction::OpenPortal) {
      portalOpen = true;
      lastRetryMs = now;
      portalStart();
    }
    return;
  }
  portalLoop();
  if (connected) {
    Serial.println("WiFi: saved network is back, restarting to close the portal");
    delay(200);
    ESP.restart();
  }
  if (shouldRetrySaved(hasSaved, now - lastRetryMs)) {
    lastRetryMs = now;
    WiFi.begin(savedSsid, savedPass);
  }
}

bool netPost(const char* json) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("wifi down");
    return false;
  }
  if (!clockSet()) {
    Serial.println("waiting for NTP");
    return false;
  }
  WiFiClientSecure client;
  client.useBuiltinCACertBundle();
  client.setHandshakeTimeout(10);  // seconds; the default is 120 and would freeze the loop
  HTTPClient http;
  http.setConnectTimeout(5000);
  http.setTimeout(8000);
  http.begin(client, String(SUPABASE_URL) + "/rest/v1/readings_live");
  http.addHeader("apikey", SUPABASE_ANON_KEY);
  http.addHeader("Authorization", String("Bearer ") + SUPABASE_ANON_KEY);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Prefer", "return=minimal");
  int code = http.POST(String(json));
  http.end();
  Serial.printf("POST %s -> HTTP %d\n", json, code);
  return code >= 200 && code < 300;
}
