// ESP virtuel : temps, broches et réseau simulés, commandés depuis JavaScript.
// Le firmware inclus plus bas est le vrai sketch, sans modification.
#include <Arduino.h>
#include <DNSServer.h>
#include <EEPROM.h>
#include <ESP8266WebServer.h>
#include <ESP8266WiFi.h>
#include <ESP8266mDNS.h>
#include <LittleFS.h>
#include <Schedule.h>
#include <emscripten.h>

HardwareSerial Serial;
EspClass ESP;
EEPROMClass EEPROM;
FS LittleFS;
std::map<std::string, std::string> fichiersVirtuels;
ESP8266WiFiClass WiFi;
MDNSResponder MDNS;
ESP8266WebServer* serveurVirtuel;
void ESP8266WebServer::inscrire() { serveurVirtuel = this; }

static uint64_t temps;                        // µs depuis le démarrage
static uint8_t macVirtuelle[6];
static std::function<bool(void)> tache;
static bool redemarrage;

struct Broche { uint8_t mode; int pwm; void (*isr)(void); uint64_t front; float charge; };
static Broche broches[18];
static uint32_t echelle = 255;

EM_JS(int, lire_a0, (double ms), { return Module.a0 ? Module.a0(ms) | 0 : 0; });

unsigned long micros() { return (uint32_t)temps; }
unsigned long millis() { return (uint32_t)(temps / 1000); }

static void aller_a(uint64_t fin) {
  for (;;) {
    int k = -1;
    for (int i = 0; i < 16; i++) {
      if (broches[i].front && broches[i].front <= fin && (k < 0 || broches[i].front < broches[k].front)) k = i;
    }
    if (k < 0) break;
    temps = broches[k].front;
    broches[k].front = 0;
    if (broches[k].isr) broches[k].isr();
  }
  temps = fin;
}

void delayMicroseconds(unsigned int us) { aller_a(temps + us); }

void pinMode(uint8_t b, uint8_t mode) {
  // Une broche de LDR relâchée : son condensateur se charge en « charge » µs.
  broches[b].front = mode == INPUT && broches[b].isr ? temps + (uint64_t)broches[b].charge + 1 : 0;
  broches[b].mode = mode;
}
void digitalWrite(uint8_t b, uint8_t v) { broches[b].pwm = v ? 100 : 0; }
int digitalRead(uint8_t) { return HIGH; }
int analogRead(uint8_t) { return lire_a0(temps / 1000.0); }
void analogWriteFreq(uint32_t) {}
void analogWriteRange(uint32_t e) { echelle = e; }
void analogWrite(uint8_t b, int v) { broches[b].pwm = v * 100 / (int)echelle; }
void attachInterrupt(uint8_t b, void (*f)(void), int) { broches[b].isr = f; }
bool schedule_recurrent_function_us(const std::function<bool(void)>& f, uint32_t, const std::function<bool(void)>&) { tache = f; return true; }
uint8_t* ESP8266WiFiClass::macAddress(uint8_t* m) { memcpy(m, macVirtuelle, 6); return m; }
void EspClass::restart() { redemarrage = true; }

void ESP8266WebServer::traiter(bool post, const char* uri, std::map<std::string, String> args) {
  args_ = args;
  uri_ = String(uri);
  reponse.clear();
  statut = 0;
  for (auto& r : routes_) {
    if (r.uri == uri && r.m == (post ? HTTP_POST : HTTP_GET)) return r.f();
  }
  absent_();
}

#include "nexus_robot.ino"

extern "C" {
EMSCRIPTEN_KEEPALIVE void esp_demarrer(int a, int b, int c) {
  const uint8_t m[6] = {0x5C, 0xCF, 0x7F, (uint8_t)a, (uint8_t)b, (uint8_t)c};
  memcpy(macVirtuelle, m, 6);
  broches[4].charge = broches[5].charge = 300;
  setup();
}
EMSCRIPTEN_KEEPALIVE void esp_avancer(int ms) {
  static uint64_t cible = 0;
  if (cible < temps) cible = temps;
  for (cible += (uint64_t)ms * 1000; temps < cible;) {
    aller_a((temps / 1000 + 1) * 1000);
    if (tache) tache();
    loop();
  }
}
EMSCRIPTEN_KEEPALIVE double esp_temps() { return temps / 1000.0; }
EMSCRIPTEN_KEEPALIVE void esp_ldr(float gauche, float droite) { broches[4].charge = gauche; broches[5].charge = droite; }
EMSCRIPTEN_KEEPALIVE int esp_broche(int b) { return broches[b].pwm; }
EMSCRIPTEN_KEEPALIVE int esp_redemarre() { return redemarrage; }

// args : paires nom\0valeur\0, terminées par un nom vide.
EMSCRIPTEN_KEEPALIVE int esp_requete(int post, const char* uri, const char* args) {
  std::map<std::string, String> m;
  while (*args) {
    std::string n = args;
    args += n.size() + 1;
    m[n] = String(args);
    args += strlen(args) + 1;
  }
  serveurVirtuel->traiter(post, uri, m);
  return serveurVirtuel->statut;
}
EMSCRIPTEN_KEEPALIVE const char* esp_type() { return serveurVirtuel->typeCorps.c_str(); }
EMSCRIPTEN_KEEPALIVE const char* esp_corps() { return serveurVirtuel->reponse.data(); }
EMSCRIPTEN_KEEPALIVE int esp_taille() { return (int)serveurVirtuel->reponse.size(); }
}
