#include "provision.h"
#include <Arduino.h>
#include <DNSServer.h>
#include <Preferences.h>
#include <WebServer.h>
#include <WiFi.h>
#include "provision_logic.h"

static WebServer server(80);
static DNSServer dns;
static String networkOptions;

bool provisionLoad(char* ssid, size_t ssidCap, char* pass, size_t passCap) {
  Preferences prefs;
  prefs.begin("wifi", true);
  String s = prefs.getString("ssid", "");
  String p = prefs.getString("pass", "");
  prefs.end();
  if (s.length() == 0 || s.length() >= ssidCap || p.length() >= passCap) return false;
  strcpy(ssid, s.c_str());
  strcpy(pass, p.c_str());
  return true;
}

void provisionSave(const char* ssid, const char* pass) {
  Preferences prefs;
  prefs.begin("wifi", false);
  prefs.putString("ssid", ssid);
  prefs.putString("pass", pass);
  prefs.end();
}

static const char PAGE_HEAD[] =
    "<!doctype html><html lang=en><meta charset=utf-8>"
    "<meta name=viewport content='width=device-width,initial-scale=1'><title>IoT House setup</title>"
    "<style>body{font:16px system-ui,sans-serif;background:#1b2224;color:#e9ece7;margin:0;padding:24px;max-width:420px}"
    "h1{font-size:22px;margin:0 0 4px}p{color:#98a4a1}label{display:block;margin:16px 0 4px}"
    "input{width:100%;box-sizing:border-box;font:inherit;padding:12px;border:1px solid #475356;border-radius:6px;"
    "background:#222b2d;color:#e9ece7}button{margin-top:20px;width:100%;font:inherit;font-weight:600;padding:14px;"
    "border:0;border-radius:6px;background:#d6e58a;color:#1b2224}</style>";

static void sendPage(int code, const String& body) {
  server.send(code, "text/html", String(PAGE_HEAD) + body);
}

static void handleRoot() {
  String body = "<h1>IoT House WiFi</h1><p>Choose the network the house should use.</p>"
                "<form method=post action=/save><label>Network name"
                "<input name=ssid list=nets required maxlength=32 autocomplete=off autocapitalize=none></label>"
                "<datalist id=nets>" + networkOptions + "</datalist>"
                "<label>Password<input name=pass type=password maxlength=63 autocomplete=off></label>"
                "<p>Leave the password empty for an open network.</p>"
                "<button>Save and connect</button></form>";
  sendPage(200, body);
}

static void handleSave() {
  String ssid = server.arg("ssid");
  String pass = server.arg("pass");
  if (!credentialsValid(ssid.c_str(), pass.c_str())) {
    sendPage(400, "<h1>Check the details</h1><p>The network name must be 1 to 32 characters. "
                  "The password must be empty or 8 to 63 characters.</p><p><a href=/ style=color:#d6e58a>Back</a></p>");
    return;
  }
  provisionSave(ssid.c_str(), pass.c_str());
  sendPage(200, "<h1>Saved</h1><p>The house is restarting and will join the network. "
                "You can close this page.</p>");
  delay(800);
  ESP.restart();
}

static void redirectToRoot() {
  server.sendHeader("Location", "http://" + WiFi.softAPIP().toString() + "/");
  server.send(302, "text/plain", "");
}

void portalStart() {
  WiFi.mode(WIFI_AP_STA);
  int found = WiFi.scanNetworks();
  networkOptions = "";
  for (int i = 0; i < found && i < 20; i++) {
    String name = WiFi.SSID(i);
    char esc[160];
    if (name.length() && htmlEscape(name.c_str(), esc, sizeof esc)) {
      networkOptions += "<option value='";
      networkOptions += esc;
      networkOptions += "'>";
    }
  }
  WiFi.scanDelete();

  char name[24];
  apName(macFromEfuse(ESP.getEfuseMac()), name, sizeof name);
  WiFi.softAP(name);  // open on purpose: the portal only runs while no WiFi is available
  dns.start(53, "*", WiFi.softAPIP());
  server.on("/", HTTP_GET, handleRoot);
  server.on("/save", HTTP_POST, handleSave);
  server.onNotFound(redirectToRoot);  // phones probe odd URLs to detect a captive portal
  server.begin();
  Serial.printf("Setup network \"%s\" is open: join it, then browse to http://%s\n", name,
                WiFi.softAPIP().toString().c_str());
}

void portalLoop() {
  dns.processNextRequest();
  server.handleClient();
}
