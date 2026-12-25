// Réseau de pilotage entraîné dans RobotLab (PPO ou neuroévolution, robot-policy-v2.json).
// Une couche cachée tanh, 9 actions ; le score le plus haut est choisi, comme RobotLab.choose().
//
// Entrées (RobotLab.obs) : les capteurs du cycle, ceux des cycles précédents, puis la dernière commande.
//   capteurs = 2 LDR ramenées dans [-1, 1], plus la vitesse de roue si mode = 3.
//
// La page traduit le fichier JSON en texte compact :
//   NX-POLITIQUE 2
//   <mode> <historique> <caches> <sorties> <vitesse max en m/s>
//   <nom>
//   <poids en hexadécimal, 8 caractères par nombre à virgule flottante IEEE 754>
#pragma once
#include "commun.h"

const uint8_t POL_HISTORIQUE_MAX = 4;
const uint8_t POL_ENTREES_MAX = 3 * (POL_HISTORIQUE_MAX + 1) + 2;
const uint8_t POL_CACHES_MAX = 32;
const uint8_t POL_SORTIES_MAX = 10;
const uint16_t POL_POIDS_MAX =
    POL_CACHES_MAX * (POL_ENTREES_MAX + 1) + POL_SORTIES_MAX * (POL_CACHES_MAX + 1);

struct Politique {
  bool chargee;
  uint8_t mode;        // 2 : deux LDR. 3 : deux LDR et la vitesse de roue
  uint8_t historique;
  uint8_t entrees, caches, sorties;
  uint16_t nbPoids;
  float vitesseMax;
  char nom[40];
  float poids[POL_POIDS_MAX];
};

// Ce que le réseau a vu et commandé aux cycles précédents.
struct Memoire {
  float passe[POL_HISTORIQUE_MAX][3];
  uint8_t nb;
  float commande[2];
};

// Lit un réseau. En cas d'erreur, renvoie false, explique dans msg et laisse p inchangée.
bool politique_lire(const char* texte, Politique& p, char* msg, size_t msgLen);

void memoire_vider(Memoire& m);
// À appeler une fois par cycle, après la décision : mesure du cycle et commande donnée.
void memoire_pousser(Memoire& m, float gauche, float droite, float vitesse, Commande c);

// Choisit une action (0 à 8). gauche, droite : 0 à 1. vitesse : -1 à 1. confiance : 0 à 1.
uint8_t politique_choisir(const Politique& p, const Memoire& m,
                          float gauche, float droite, float vitesse, float* confiance);
