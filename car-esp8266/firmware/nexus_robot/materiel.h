// Broches, capteurs et moteurs. Câblage : car-esp8266/conception/conception-breadboard.md
#pragma once
#include <Arduino.h>
#include "commun.h"

// Étiquettes D1 mini -> GPIO
const uint8_t BROCHE_LDR_GAUCHE = 4;   // D2
const uint8_t BROCHE_LDR_DROITE = 5;   // D1
const uint8_t BROCHE_TRAC_A = 12;      // D6
const uint8_t BROCHE_TRAC_B = 13;      // D7
const uint8_t BROCHE_DIR_A = 14;       // D5
const uint8_t BROCHE_DIR_B = 16;       // D0
const uint8_t BROCHE_REINIT = 0;       // D3 : à relier à GND 5 s pour revenir aux réglages d'usine
const uint8_t BROCHE_LED = 2;          // D4 : LED de la carte, allumée à l'état bas

const uint8_t NB_SORTIES = 4;          // D6, D7, D5, D0, dans cet ordre
const float A0_PLEINE_ECHELLE = 3300;  // mV pour 1023 : D1 mini et NodeMCU (pont diviseur de la carte)
const uint16_t LDR_SATURATION = 24000; // µs : trop sombre pour charger le condensateur à temps

void materiel_preparer();

// Les deux LDR sont chronométrées par interruption pendant que le reste du programme tourne.
// ldr_lancer() décharge les condensateurs et démarre le chronomètre ; ldr_lire() relève les temps.
void ldr_lancer();
bool ldr_pretes();  // les deux temps sont connus, ou la durée maximale est atteinte
void ldr_lire(uint16_t& gauche, uint16_t& droite);

// Une sortie du pont en H, de 0 à 100 %.
void sortie_ecrire(uint8_t n, uint8_t pourcent);
// Commande des deux moteurs ; inverse : bit 0 propulsion, bit 1 direction. (0, 0) freine.
void moteurs_ecrire(Commande c, uint8_t inverse);

// Tension sur A0. Avec le Wi-Fi actif, l'ESP8266 ne renouvelle la mesure que toutes les 5 ms :
// lire plus vite que 200 fois par seconde répéterait la même valeur.
const uint16_t A0_FE_MAX = 200;
uint16_t a0_brut();

void led_ecrire(bool allumee);
bool broche_reinit_a_la_masse();
