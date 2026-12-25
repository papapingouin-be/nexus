#include "stockage.h"
#include <EEPROM.h>
#include <LittleFS.h>

static const uint32_t MAGIE = 0x4E585232;  // "NXR2"
static const uint32_t MAGIE_LECON = 0x4C454332;

Config cfg;
static bool fichiers = false;

void config_defaut() {
  memset(&cfg, 0, sizeof cfg);
  cfg.magie = MAGIE;
  cfg.puissanceMax = 100;
  cfg.directionMax = 100;
  cfg.reperes = 4;
  cfg.diametreRoue = 30;
  cfg.fe = 200;
  cfg.periodeAcq = 1000;
  cfg.seuil = 40;
  etalonnage_defaut(cfg.etal);
}

void config_charger() {
  EEPROM.begin(sizeof(Config));
  EEPROM.get(0, cfg);
  if (cfg.magie != MAGIE || cfg.profil >= NB_PROFILS) config_defaut();
}

void config_garder() {
  EEPROM.put(0, cfg);
  EEPROM.commit();
}

bool fichiers_ouvrir() {
  fichiers = LittleFS.begin();
  return fichiers;
}

bool texte_garder(const char* chemin, const String& texte) {
  if (!fichiers) return false;
  File f = LittleFS.open(chemin, "w");
  if (!f) return false;
  size_t n = f.write((const uint8_t*)texte.c_str(), texte.length());
  f.close();
  return n == texte.length();
}

String texte_charger(const char* chemin) {
  if (!fichiers || !LittleFS.exists(chemin)) return String();
  File f = LittleFS.open(chemin, "r");
  if (!f) return String();
  String s = f.readString();
  f.close();
  return s;
}

void fichier_oublier(const char* chemin) {
  if (fichiers && LittleFS.exists(chemin)) LittleFS.remove(chemin);
}

static const char* chemin_lecon(Profil p) {
  return p == PR_BANC ? "/exemples-banc.bin" : "/exemples-voiture.bin";
}

// Contenu : marque, leçon, exemples. Le petit réseau n'est gardé que s'il est à jour.
void lecon_garder(Profil p, const Ia& ia, const Lecon& l) {
  if (!fichiers) return;
  File f = LittleFS.open(chemin_lecon(p), "w");
  if (!f) return;
  f.write((const uint8_t*)&MAGIE_LECON, sizeof MAGIE_LECON);
  f.write((const uint8_t*)&l, sizeof l);
  f.write((const uint8_t*)&ia, sizeof ia);
  f.close();
}

bool lecon_charger(Profil p, Ia& ia, Lecon& l) {
  ia_vider(ia);
  memset(&l, 0, sizeof l);
  if (!fichiers || !LittleFS.exists(chemin_lecon(p))) return false;
  File f = LittleFS.open(chemin_lecon(p), "r");
  if (!f) return false;
  uint32_t marque = 0;
  bool ok = f.size() == sizeof marque + sizeof l + sizeof ia &&
            f.read((uint8_t*)&marque, sizeof marque) == (int)sizeof marque && marque == MAGIE_LECON &&
            f.read((uint8_t*)&l, sizeof l) == (int)sizeof l &&
            f.read((uint8_t*)&ia, sizeof ia) == (int)sizeof ia;
  f.close();
  if (!ok || ia.n > IA_EXEMPLES_MAX || ia.tete >= IA_EXEMPLES_MAX) {
    ia_vider(ia);
    memset(&l, 0, sizeof l);
    return false;
  }
  ia.enCours = false;
  return true;
}

void lecon_oublier(Profil p) {
  fichier_oublier(chemin_lecon(p));
}

void tout_effacer() {
  config_defaut();
  config_garder();
  if (fichiers) LittleFS.format();
}
