// Ce que le robot garde après une coupure : réglages (EEPROM) et fichiers (LittleFS).
#pragma once
#include <Arduino.h>
#include "etalonnage.h"
#include "ia.h"

enum Profil : uint8_t { PR_VOITURE, PR_BANC, PR_ACQUISITION, NB_PROFILS };

struct Config {
  uint32_t magie;
  uint8_t client;         // 0 : point d'accès, 1 : client DHCP
  uint8_t profil;
  uint8_t inverse;        // bit 0 : propulsion, bit 1 : direction
  uint8_t puissanceMax;   // % appliqué à la propulsion
  uint8_t directionMax;   // % appliqué à la direction (limite le courant en butée)
  uint8_t verrou;         // commandes des élèves bloquées par le professeur
  uint8_t codesNotes;     // les codes ne s'affichent plus d'eux-mêmes
  uint8_t capteurRoue;    // LDR de roue sur A0
  uint8_t reperes;        // repères par tour de roue
  uint8_t diametreRoue;   // mm
  uint8_t prudence;       // l'IA ralentit quand elle hésite
  uint16_t fe;            // banc : échantillons par seconde
  uint32_t periodeAcq;    // acquisition : ms entre deux lignes
  uint16_t seuil;         // anomalie : dixièmes d'écart-type
  Etalonnage etal;
  char ssid[33];
  char passe[65];
  char passeAp[65];       // vide : point d'accès ouvert
  char codeProf[7];       // vide : code dérivé de la MAC
  char consigne[161];
};

extern Config cfg;

void config_defaut();
void config_charger();
void config_garder();

const uint8_t NOM_CLASSE = 14;

// Exemples montrés au robot et noms donnés aux classes du banc.
struct Lecon {
  float puissance;                       // propulsion moyenne pendant les démonstrations, en %
  uint16_t nbPuissance;
  char noms[IA_CLASSES][NOM_CLASSE];
};

bool fichiers_ouvrir();
bool texte_garder(const char* chemin, const String& texte);
String texte_charger(const char* chemin);
void fichier_oublier(const char* chemin);

// Un jeu d'exemples par usage : voiture et banc.
void lecon_garder(Profil p, const Ia& ia, const Lecon& l);
bool lecon_charger(Profil p, Ia& ia, Lecon& l);
void lecon_oublier(Profil p);

void tout_effacer();
