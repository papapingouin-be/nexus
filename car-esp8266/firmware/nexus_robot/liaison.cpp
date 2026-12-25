#include "liaison.h"
#include <DNSServer.h>
#include <ESP8266WiFi.h>
#include <ESP8266mDNS.h>
#include "robot.h"

static const uint32_t CONNEXION_MS = 15000;
static const uint32_t PERTE_MS = 30000;        // coupure tolérée avant de rouvrir le point d'accès
static const uint32_t AP_RESTE_MS = 180000;    // après un essai réussi : le temps de lire l'adresse

Liaison liaison;
char nomReseau[16];

static DNSServer dns;
static bool dnsActif = false, mdnsActif = false;
static uint32_t essaiDebut, fermerAp, perteDebut;
static bool apAFermer = false, perte = false;
static bool versAp = false;
static uint32_t versApQuand;
static char essaiSsid[33], essaiPasse[65];

static void ouvrir_ap(WiFiMode_t mode) {
  WiFi.mode(mode);
  // 8 appareils au plus. Sans mot de passe choisi par le professeur, le réseau est ouvert.
  WiFi.softAP(nomReseau, cfg.passeAp[0] ? cfg.passeAp : nullptr, 1, false, 8);
  dns.setErrorReplyCode(DNSReplyCode::NoError);
  dns.start(53, "*", WiFi.softAPIP());
  dnsActif = true;
  liaison.apOuvert = true;
}

static void fermer_ap() {
  dns.stop();
  dnsActif = false;
  apAFermer = false;
  liaison.apOuvert = false;
  WiFi.mode(WIFI_STA);
}

static void annoncer() {
  if (mdnsActif) {
    MDNS.notifyAPChange();
    return;
  }
  char hote[18];
  strncpy(hote, liaison.local, sizeof hote - 1);
  hote[sizeof hote - 1] = '\0';
  char* point = strchr(hote, '.');
  if (point) *point = '\0';
  if (MDNS.begin(hote)) {
    MDNS.addService("http", "tcp", 80);
    mdnsActif = true;
  }
}

static void connecter() {
  liaison.lien = L_ESSAI;
  liaison.erreur[0] = '\0';
  essaiDebut = millis();
  WiFi.begin(essaiSsid, essaiPasse[0] ? essaiPasse : nullptr);
  robot.revision++;
}

void liaison_preparer() {
  WiFi.persistent(false);  // les réglages sont dans l'EEPROM du robot
  snprintf(liaison.local, sizeof liaison.local, "robot-%s.local", nomReseau + 6);
  for (char* c = liaison.local; *c; c++) *c = (char)tolower(*c);
  if (cfg.client && cfg.ssid[0]) {
    WiFi.mode(WIFI_STA);
    WiFi.hostname(nomReseau);
    strcpy(essaiSsid, cfg.ssid);
    strcpy(essaiPasse, cfg.passe);
    connecter();
  } else {
    liaison.lien = L_AP;
    ouvrir_ap(WIFI_AP);
    annoncer();
  }
}

void liaison_essayer(const char* ssid, const char* passe) {
  strncpy(essaiSsid, ssid, sizeof essaiSsid - 1);
  strncpy(essaiPasse, passe, sizeof essaiPasse - 1);
  essaiSsid[sizeof essaiSsid - 1] = essaiPasse[sizeof essaiPasse - 1] = '\0';
  if (!liaison.apOuvert) ouvrir_ap(WIFI_AP_STA);
  else WiFi.mode(WIFI_AP_STA);
  connecter();
}

void liaison_point_acces() {
  versAp = true;
  versApQuand = millis() + 500;  // laisse partir la réponse à la page
}

static void retour_ap() {
  WiFi.disconnect();
  liaison.lien = L_AP;
  liaison.adresse[0] = '\0';
  apAFermer = false;
  perte = false;
  ouvrir_ap(WIFI_AP);
  robot.revision++;
}

void liaison_suivre() {
  if (dnsActif) dns.processNextRequest();
  if (mdnsActif) MDNS.update();
  uint32_t t = millis();

  if (versAp && (int32_t)(t - versApQuand) >= 0) {
    versAp = false;
    cfg.client = 0;
    robot_config_modifiee();
    retour_ap();
  }

  if (liaison.lien == L_ESSAI) {
    wl_status_t s = WiFi.status();
    if (s == WL_CONNECTED) {
      liaison.lien = L_CLIENT;
      IPAddress ip = WiFi.localIP();
      snprintf(liaison.adresse, sizeof liaison.adresse, "%u.%u.%u.%u", ip[0], ip[1], ip[2], ip[3]);
      cfg.client = 1;
      strcpy(cfg.ssid, essaiSsid);
      strcpy(cfg.passe, essaiPasse);
      robot_config_modifiee();
      annoncer();
      if (liaison.apOuvert) {
        apAFermer = true;
        fermerAp = t + AP_RESTE_MS;
      }
      Serial.printf("Adresse : http://%s/ ou http://%s/\n", liaison.adresse, liaison.local);
    } else if (t - essaiDebut > CONNEXION_MS) {
      const char* raison = s == WL_NO_SSID_AVAIL ? "réseau introuvable" : "connexion refusée ou trop lente";
      snprintf(liaison.erreur, sizeof liaison.erreur, "%s : %s", essaiSsid, raison);
      retour_ap();
    }
  } else if (liaison.lien == L_CLIENT) {
    if (apAFermer && (int32_t)(t - fermerAp) >= 0) {
      fermer_ap();
      robot.revision++;
    }
    if (WiFi.status() == WL_CONNECTED) {
      perte = false;
    } else if (!perte) {
      perte = true;
      perteDebut = t;
    } else if (t - perteDebut > PERTE_MS) {
      snprintf(liaison.erreur, sizeof liaison.erreur, "%s : liaison perdue", cfg.ssid);
      retour_ap();
    }
  }
}
