#pragma once
#include <Arduino.h>
class IPAddress {
 public:
  IPAddress(uint8_t a = 0, uint8_t b = 0, uint8_t c = 0, uint8_t d = 0) { o_[0] = a; o_[1] = b; o_[2] = c; o_[3] = d; }
  uint8_t operator[](int i) const { return o_[i]; }
  String toString() const {
    char t[16];
    snprintf(t, sizeof t, "%u.%u.%u.%u", o_[0], o_[1], o_[2], o_[3]);
    return String(t);
  }
 private:
  uint8_t o_[4];
};
typedef enum WiFiMode { WIFI_OFF = 0, WIFI_STA = 1, WIFI_AP = 2, WIFI_AP_STA = 3 } WiFiMode_t;
typedef enum { WL_IDLE_STATUS = 0, WL_NO_SSID_AVAIL = 1, WL_CONNECTED = 3, WL_CONNECT_FAILED = 4, WL_WRONG_PASSWORD = 6, WL_DISCONNECTED = 7 } wl_status_t;
enum wl_enc_type { ENC_TYPE_CCMP = 4, ENC_TYPE_NONE = 7 };
// Un seul réseau existe : « Atelier », mot de passe « nexus-atelier ».
struct ESP8266WiFiClass {
  std::string ssid, passe;
  unsigned long debut = 0;
  bool scanne = false, demande = false;
  void persistent(bool) {}
  bool mode(WiFiMode_t) { return true; }
  bool hostname(const char*) { return true; }
  bool softAP(const char*, const char* = nullptr, int = 1, int = 0, int = 4) { return true; }
  IPAddress softAPIP() { return IPAddress(192, 168, 4, 1); }
  IPAddress localIP() { return IPAddress(192, 168, 1, 37); }
  uint8_t* macAddress(uint8_t* mac);
  wl_status_t begin(const char* s, const char* p = nullptr) { ssid = s; passe = p ? p : ""; debut = millis(); demande = true; return WL_DISCONNECTED; }
  bool disconnect(bool = false) { demande = false; return true; }
  wl_status_t status() {
    if (!demande || millis() - debut < 2500) return WL_DISCONNECTED;
    if (ssid != "Atelier") return WL_NO_SSID_AVAIL;
    return passe == "nexus-atelier" ? WL_CONNECTED : WL_WRONG_PASSWORD;
  }
  int8_t scanNetworks(bool = false, bool = false) { scanne = true; return -1; }
  int8_t scanComplete() { return scanne ? 1 : -2; }
  void scanDelete() { scanne = false; }
  String SSID(uint8_t) { return String("Atelier"); }
  int32_t RSSI(uint8_t) { return -58; }
  uint8_t encryptionType(uint8_t) { return ENC_TYPE_CCMP; }
};
extern ESP8266WiFiClass WiFi;
