// NEXUS robot : firmware ESP8266 (version 1).
// Wi-Fi (point d'accès ROBOT_xxxxxx ou client DHCP), page web élève/professeur,
// commandes protégées par un code à 6 caractères dérivé de la MAC,
// profils (voiture, banc, acquisition), programme codebloc, réseau entraîné.
//
// Non compilé ni testé sur carte à cette version : la logique pure (codes,
// codebloc, réseau) est testée sur ordinateur (voir car-esp8266/tests/).
//
// Sortie série 115200 bauds : nom, codes, adresse IP au démarrage.
// Mesures : GET /api/csv (CSV, même en-tête que l'étape 1).

#include <string.h>
#include <stdio.h>
#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>
#include <EEPROM.h>
#include "codes.h"
#include "codebloc.h"
#include "reseau.h"
#include "pages.h"

// ---------- Broches (étiquettes D1 mini -> GPIO) ----------
const uint8_t PIN_LDR_GAUCHE = 4;   // D2 / GPIO4
const uint8_t PIN_LDR_DROITE = 5;   // D1 / GPIO5
const uint8_t PIN_TRAC_A = 12;      // D6 / GPIO12
const uint8_t PIN_TRAC_B = 13;      // D7 / GPIO13
const uint8_t PIN_DIR_A = 14;       // D5 / GPIO14
const uint8_t PIN_DIR_B = 16;       // D0 / GPIO16

// ---------- Temporisations ----------
const uint32_t PERIODE_MESURE_MS = 50;
const uint32_t TIMEOUT_RC_US = 100000;
const uint32_t DECHARGE_US = 1000;
const uint32_t CHIEN_MS = 1500;        // arrêt si une commande manuelle n'est pas rafraîchie
const uint32_t PERIODE_AUTO_MS = 100;  // cadence du réseau entraîné
const uint32_t DUREE_MANUELLE_MAX_MS = 5000;
const uint16_t TAMPON = 512;           // ~25 s d'échantillons à 20 Hz

// ---------- Profils ----------
enum Profil : uint8_t { P_VOITURE = 0, P_BANC = 1, P_ACQUISITION = 2 };
const char* const NOM_PROFIL[] = {"voiture", "banc", "acquisition"};

// ---------- Configuration (EEPROM) ----------
struct Config {
  uint32_t magic;
  uint8_t modeClient;   // 0 = point d'accès, 1 = client DHCP
  uint8_t profil;
  char ssid[33];
  char pass[64];
};
const uint32_t CONFIG_MAGIC = 0x4E585231;  // "NXR1"
Config cfg;

// ---------- Identité ----------
uint8_t mac[6];
char codeEleve[CODE_LONGUEUR + 1];
char codeProf[CODE_LONGUEUR + 1];
char nomReseau[16];
String adresseIp;
String modeReseau;

// ---------- Moteurs ----------
int8_t tractionEtat = 0;   // -1, 0, 1
int8_t directionEtat = 0;  // -1, 0, 1
bool chienActif = false;
uint32_t chienEcheance = 0;

// ---------- Mesures ----------
struct Echantillon {
  uint32_t t;
  uint32_t gauche;
  uint32_t droite;
  int8_t traction;
  int8_t direction;
};
Echantillon tampon[TAMPON];
uint16_t tamponTete = 0;
uint16_t tamponN = 0;
uint32_t prochaineMesure = 0;
uint32_t lumGauche = 0;
uint32_t lumDroite = 0;

// ---------- Programme et réseau ----------
Pas programme[CB_MAX_PAS];
uint16_t nbPas = 0;
char texteProgramme[1200];
Execution execution;
Reseau reseau;
bool autoActif = false;
uint32_t prochainAuto = 0;

ESP8266WebServer serveur(80);
bool redemarrageDemande = false;
uint32_t redemarrageA = 0;

// ---------- Capteurs ----------
uint32_t mesureRC(uint8_t pin) {
  pinMode(pin, OUTPUT);
  digitalWrite(pin, LOW);
  delayMicroseconds(DECHARGE_US);
  pinMode(pin, INPUT);
  uint32_t t0 = micros();
  while (digitalRead(pin) == LOW) {
    if (micros() - t0 > TIMEOUT_RC_US) {
      return TIMEOUT_RC_US;
    }
  }
  return micros() - t0;
}

void mesurer(uint32_t now) {
  lumGauche = mesureRC(PIN_LDR_GAUCHE);
  lumDroite = mesureRC(PIN_LDR_DROITE);
  Echantillon& e = tampon[tamponTete];
  e.t = now;
  e.gauche = lumGauche;
  e.droite = lumDroite;
  e.traction = tractionEtat;
  e.direction = directionEtat;
  tamponTete = (tamponTete + 1) % TAMPON;
  if (tamponN < TAMPON) tamponN++;
}

// ---------- Moteurs ----------
// Sens +1 : A=1, B=0. Sens -1 : A=0, B=1. Zéro : A=0, B=0 (freinage).
void appliquerMoteurs() {
  digitalWrite(PIN_TRAC_A, tractionEtat > 0);
  digitalWrite(PIN_TRAC_B, tractionEtat < 0);
  digitalWrite(PIN_DIR_A, directionEtat > 0);
  digitalWrite(PIN_DIR_B, directionEtat < 0);
}

void arreterMoteurs() {
  tractionEtat = 0;
  directionEtat = 0;
  chienActif = false;
  appliquerMoteurs();
}

void arreterTout() {
  execution.actif = false;
  autoActif = false;
  arreterMoteurs();
}

void appliquerPas(const Pas& p) {
  if (p.action == A_AUTO) {
    autoActif = true;
    prochainAuto = 0;
    return;
  }
  autoActif = false;
  if (p.action == A_ATTENDRE) return;
  action_appliquer(p.action, tractionEtat, directionEtat);
  appliquerMoteurs();
}

// ---------- Profils et codes ----------
// 0 = aucun, 1 = élève, 2 = professeur.
int roleDeLaSaisie() {
  String c = serveur.arg("c");
  if (code_egal(c.c_str(), codeProf)) return 2;
  if (code_egal(c.c_str(), codeEleve)) return 1;
  return 0;
}

bool moteursPermis() {
  return cfg.profil != P_ACQUISITION;
}

void envoyerErreur(int statut, const char* msg) {
  String corps = String("{\"ok\":false,\"erreur\":\"") + msg + "\"}";
  serveur.send(statut, "application/json", corps);
}

// ---------- Wi-Fi ----------
void demarrerReseau() {
  if (cfg.modeClient == 1 && cfg.ssid[0] != '\0') {
    WiFi.mode(WIFI_STA);
    WiFi.begin(cfg.ssid, cfg.pass);
    uint32_t t0 = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - t0 < 15000) {
      delay(200);
    }
    if (WiFi.status() == WL_CONNECTED) {
      modeReseau = "client DHCP";
      adresseIp = WiFi.localIP().toString();
      return;
    }
    Serial.println("Connexion client impossible : retour au point d'acces");
  }
  WiFi.mode(WIFI_AP);
  WiFi.softAP(nomReseau);  // point d'accès ouvert : la protection est le code
  modeReseau = "point d'acces";
  adresseIp = WiFi.softAPIP().toString();
}

// ---------- Configuration ----------
void chargerConfig() {
  EEPROM.begin(sizeof(Config));
  EEPROM.get(0, cfg);
  if (cfg.magic != CONFIG_MAGIC) {
    memset(&cfg, 0, sizeof cfg);
    cfg.magic = CONFIG_MAGIC;
    cfg.modeClient = 0;
    cfg.profil = P_VOITURE;
  }
  cfg.ssid[sizeof cfg.ssid - 1] = '\0';
  cfg.pass[sizeof cfg.pass - 1] = '\0';
}

void sauverConfig() {
  cfg.magic = CONFIG_MAGIC;
  EEPROM.put(0, cfg);
  EEPROM.commit();
}

// ---------- Réponses JSON ----------
String jsonEtat() {
  String s = "{";
  s += "\"nom\":\"" + String(nomReseau) + "\",";
  s += "\"reseau\":\"" + modeReseau + "\",";
  s += "\"ip\":\"" + adresseIp + "\",";
  s += "\"profil\":\"" + String(NOM_PROFIL[cfg.profil]) + "\",";
  s += "\"reseauCharge\":" + String(reseau.charge ? "true" : "false") + ",";
  s += "\"programmePas\":" + String(nbPas);
  s += "}";
  return s;
}

// ---------- Routes ----------
void routes() {
  serveur.on("/", HTTP_GET, []() {
    serveur.send_P(200, "text/html; charset=utf-8", PAGE_HTML);
  });

  serveur.on("/api/info", HTTP_GET, []() {
    serveur.send(200, "application/json", jsonEtat());
  });

  serveur.on("/api/mesures", HTTP_GET, []() {
    String s = "{";
    s += "\"t\":" + String(millis()) + ",";
    s += "\"gauche\":" + String(lumGauche) + ",";
    s += "\"droite\":" + String(lumDroite) + ",";
    s += "\"traction\":" + String(tractionEtat) + ",";
    s += "\"direction\":" + String(directionEtat) + ",";
    s += "\"execution\":" + String(execution.actif ? "true" : "false") + ",";
    s += "\"pas\":" + String(execution.actif ? execution.i + 1 : 0) + ",";
    s += "\"pasTotal\":" + String(nbPas) + ",";
    s += "\"auto\":" + String(autoActif ? "true" : "false") + ",";
    s += "\"role\":" + String(roleDeLaSaisie()) + ",";
    s += "\"profil\":\"" + String(NOM_PROFIL[cfg.profil]) + "\"";
    s += "}";
    serveur.send(200, "application/json", s);
  });

  // Commande manuelle : a = avancer|reculer|gauche|droite|freiner|centrer|stop, ms = durée optionnelle.
  serveur.on("/api/cmd", HTTP_GET, []() {
    if (roleDeLaSaisie() < 1) return envoyerErreur(403, "code non reconnu");
    if (!moteursPermis()) return envoyerErreur(403, "profil acquisition : moteurs desactives");
    if (execution.actif || autoActif) return envoyerErreur(409, "programme ou pilotage automatique en cours");

    Action a = action_depuis_nom(serveur.arg("a").c_str());
    if (a == A_AUCUNE || a == A_ATTENDRE || a == A_AUTO) return envoyerErreur(400, "commande inconnue");
    uint32_t ms = (uint32_t)serveur.arg("ms").toInt();
    if (cfg.profil == P_BANC && ms == 0 && a != A_STOP) return envoyerErreur(400, "banc : duree en ms obligatoire");
    if (ms > DUREE_MANUELLE_MAX_MS) ms = DUREE_MANUELLE_MAX_MS;

    if (a == A_STOP) {
      arreterMoteurs();
    } else {
      action_appliquer(a, tractionEtat, directionEtat);
      appliquerMoteurs();
      chienActif = true;
      chienEcheance = millis() + (ms > 0 ? ms : CHIEN_MS);
    }
    serveur.send(200, "application/json", "{\"ok\":true}");
  });

  serveur.on("/api/stop", HTTP_GET, []() {
    if (roleDeLaSaisie() < 1) return envoyerErreur(403, "code non reconnu");
    arreterTout();
    serveur.send(200, "application/json", "{\"ok\":true}");
  });

  // Programme codebloc : POST = téléverser le texte, lancer / arrêter.
  serveur.on("/api/programme", HTTP_POST, []() {
    if (roleDeLaSaisie() < 1) return envoyerErreur(403, "code non reconnu");
    if (execution.actif) return envoyerErreur(409, "un programme est deja en cours");
    String texte = serveur.arg("plain");
    if (texte.length() >= sizeof texteProgramme) return envoyerErreur(413, "programme trop long");
    static Pas nouveau[CB_MAX_PAS];
    char msg[80];
    int n = cb_parse(texte.c_str(), nouveau, CB_MAX_PAS, msg, sizeof msg);
    if (n < 0) return envoyerErreur(400, msg);
    memcpy(programme, nouveau, n * sizeof(Pas));
    nbPas = n;
    strncpy(texteProgramme, texte.c_str(), sizeof texteProgramme - 1);
    texteProgramme[sizeof texteProgramme - 1] = '\0';
    serveur.send(200, "application/json", "{\"ok\":true,\"pas\":" + String(n) + "}");
  });

  serveur.on("/api/programme/lancer", HTTP_GET, []() {
    if (roleDeLaSaisie() < 1) return envoyerErreur(403, "code non reconnu");
    if (!moteursPermis()) return envoyerErreur(403, "profil acquisition : pas de programme moteur");
    if (execution.actif) return envoyerErreur(409, "un programme est deja en cours");
    if (nbPas == 0) return envoyerErreur(400, "programme vide");
    for (uint16_t i = 0; i < nbPas; i++) {
      if (programme[i].action == A_AUTO && !reseau.charge) {
        return envoyerErreur(400, "instruction auto : aucun reseau entraine charge");
      }
    }
    chienActif = false;
    autoActif = false;
    exec_demarrer(execution, programme, nbPas, millis());
    appliquerPas(programme[0]);
    serveur.send(200, "application/json", "{\"ok\":true}");
  });

  serveur.on("/api/programme/arreter", HTTP_GET, []() {
    if (roleDeLaSaisie() < 1) return envoyerErreur(403, "code non reconnu");
    arreterTout();
    serveur.send(200, "application/json", "{\"ok\":true}");
  });

  // Réseau entraîné : téléversement (professeur) et pilotage automatique (élève).
  serveur.on("/api/reseau", HTTP_POST, []() {
    if (roleDeLaSaisie() != 2) return envoyerErreur(403, "reserve au professeur");
    char msg[80];
    String texte = serveur.arg("plain");
    if (!reseau_parse(texte.c_str(), reseau, msg, sizeof msg)) return envoyerErreur(400, msg);
    serveur.send(200, "application/json", "{\"ok\":true}");
  });

  serveur.on("/api/reseau/auto", HTTP_GET, []() {
    if (roleDeLaSaisie() < 1) return envoyerErreur(403, "code non reconnu");
    if (!moteursPermis()) return envoyerErreur(403, "profil acquisition : moteurs desactives");
    bool on = serveur.arg("on") == "1";
    if (on) {
      if (!reseau.charge) return envoyerErreur(400, "aucun reseau entraine charge");
      if (execution.actif) return envoyerErreur(409, "un programme est deja en cours");
      chienActif = false;
      autoActif = true;
      prochainAuto = 0;
    } else {
      autoActif = false;
      arreterMoteurs();
    }
    serveur.send(200, "application/json", "{\"ok\":true}");
  });

  // Profil et réglages réseau : professeur uniquement.
  serveur.on("/api/profil", HTTP_GET, []() {
    if (roleDeLaSaisie() != 2) return envoyerErreur(403, "reserve au professeur");
    String v = serveur.arg("v");
    uint8_t p;
    if (v == "voiture") p = P_VOITURE;
    else if (v == "banc") p = P_BANC;
    else if (v == "acquisition") p = P_ACQUISITION;
    else return envoyerErreur(400, "profil inconnu");
    arreterTout();
    cfg.profil = p;
    sauverConfig();
    serveur.send(200, "application/json", jsonEtat());
  });

  serveur.on("/api/wifi", HTTP_POST, []() {
    if (roleDeLaSaisie() != 2) return envoyerErreur(403, "reserve au professeur");
    String mode = serveur.arg("mode");
    String ssid = serveur.arg("ssid");
    String pass = serveur.arg("pass");
    if (mode != "ap" && mode != "client") return envoyerErreur(400, "mode : ap ou client");
    if (mode == "client" && ssid.length() == 0) return envoyerErreur(400, "nom du reseau manquant");
    if (ssid.length() > 32 || pass.length() > 63) return envoyerErreur(400, "nom ou mot de passe trop long");
    cfg.modeClient = (mode == "client") ? 1 : 0;
    strncpy(cfg.ssid, ssid.c_str(), sizeof cfg.ssid - 1);
    cfg.ssid[sizeof cfg.ssid - 1] = '\0';
    strncpy(cfg.pass, pass.c_str(), sizeof cfg.pass - 1);
    cfg.pass[sizeof cfg.pass - 1] = '\0';
    sauverConfig();
    serveur.send(200, "application/json", "{\"ok\":true,\"redemarrage\":true}");
    redemarrageDemande = true;
    redemarrageA = millis() + 1000;
  });

  // Données : CSV des derniers échantillons (même en-tête que l'étape 1).
  serveur.on("/api/csv", HTTP_GET, []() {
    serveur.sendHeader("Content-Disposition", "attachment; filename=mesures.csv");
    serveur.setContentLength(CONTENT_LENGTH_UNKNOWN);
    serveur.send(200, "text/csv", "");
    serveur.sendContent("t_ms,lum_gauche,lum_droite,commande_direction,commande_traction\n");
    uint16_t debut = (tamponN < TAMPON) ? 0 : tamponTete;
    char ligne[80];
    for (uint16_t i = 0; i < tamponN; i++) {
      const Echantillon& e = tampon[(debut + i) % TAMPON];
      snprintf(ligne, sizeof ligne, "%lu,%lu,%lu,%d,%d\n",
               (unsigned long)e.t, (unsigned long)e.gauche, (unsigned long)e.droite,
               (int)e.direction, (int)e.traction);
      serveur.sendContent(ligne);
    }
    serveur.sendContent("");
  });

  serveur.on("/api/csv/effacer", HTTP_GET, []() {
    if (roleDeLaSaisie() < 1) return envoyerErreur(403, "code non reconnu");
    tamponN = 0;
    tamponTete = 0;
    serveur.send(200, "application/json", "{\"ok\":true}");
  });

  serveur.onNotFound([]() {
    envoyerErreur(404, "page introuvable");
  });
}

// ---------- Arduino ----------
void setup() {
  Serial.begin(115200);
  delay(50);

  pinMode(PIN_TRAC_A, OUTPUT);
  pinMode(PIN_TRAC_B, OUTPUT);
  pinMode(PIN_DIR_A, OUTPUT);
  pinMode(PIN_DIR_B, OUTPUT);
  arreterMoteurs();

  chargerConfig();

  WiFi.macAddress(mac);
  nom_reseau_defaut(mac, nomReseau);
  code_derive(mac, "eleve", codeEleve);
  code_derive(mac, "prof", codeProf);

  demarrerReseau();
  routes();
  serveur.begin();

  Serial.println();
  Serial.printf("Robot %s (%s) profil %s\n", nomReseau, modeReseau.c_str(), NOM_PROFIL[cfg.profil]);
  Serial.printf("Adresse : http://%s/\n", adresseIp.c_str());
  Serial.printf("Code eleve : %s\n", codeEleve);
  Serial.printf("Code professeur : %s\n", codeProf);
  prochaineMesure = millis();
}

void loop() {
  serveur.handleClient();
  uint32_t now = millis();

  if (redemarrageDemande && (int32_t)(now - redemarrageA) >= 0) {
    ESP.restart();
  }

  if ((int32_t)(now - prochaineMesure) >= 0) {
    prochaineMesure = now + PERIODE_MESURE_MS;
    mesurer(now);
  }

  if (execution.actif) {
    ExecEtat e = exec_tick(execution, now);
    if (e == EXEC_NOUVEAU_PAS) {
      appliquerPas(execution.pas[execution.i]);
    } else if (e == EXEC_FIN) {
      arreterTout();
    }
  }

  if (autoActif && (int32_t)(now - prochainAuto) >= 0) {
    prochainAuto = now + PERIODE_AUTO_MS;
    float x[2] = {(float)lumGauche, (float)lumDroite};
    uint8_t k = reseau_predit(reseau, x);
    action_appliquer(reseau.classe[k], tractionEtat, directionEtat);
    appliquerMoteurs();
  }

  if (chienActif && (int32_t)(now - chienEcheance) >= 0) {
    arreterMoteurs();
  }
}
