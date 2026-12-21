// Réseau de neurones entraîné (une couche cachée, tanh) reçu en texte depuis NEXUS.
// Module pur (sans Arduino) : testable sur ordinateur.
//
// Format texte (tokens séparés par des espaces ou des retours à la ligne) :
//   NX-RESEAU 1
//   entrees 2            (1 à 4)
//   cachees 4            (1 à 16)
//   sorties 3            (1 à 6)
//   mu <entrees>         moyenne de chaque entrée (lum_gauche, lum_droite)
//   sigma <entrees>      écart-type de chaque entrée (> 0)
//   w1 <cachees*entrees> poids, ligne par neurone caché : w1[j*entrees + i]
//   b1 <cachees>
//   w2 <sorties*cachees> poids, ligne par sortie : w2[k*cachees + j]
//   b2 <sorties>
//   classes <sorties>    action de chaque sortie : avancer reculer gauche droite freiner centrer stop
// Entrée du réseau : x = (valeur - mu) / sigma. Sortie : la classe au score maximal.
#pragma once
#include <stdint.h>
#include <stddef.h>
#include "codebloc.h"

#define RES_MAX_E 4
#define RES_MAX_C 16
#define RES_MAX_S 6

struct Reseau {
  bool charge;
  uint8_t ne, nc, ns;
  float mu[RES_MAX_E];
  float sigma[RES_MAX_E];
  float w1[RES_MAX_C * RES_MAX_E];
  float b1[RES_MAX_C];
  float w2[RES_MAX_S * RES_MAX_C];
  float b2[RES_MAX_S];
  Action classe[RES_MAX_S];
};

// Lit un réseau. Renvoie false et écrit la raison dans msg en cas d'erreur (r reste inchangé).
bool reseau_parse(const char* texte, Reseau& r, char* msg, size_t msgLen);

// Renvoie l'indice de la sortie choisie (0 à ns-1). x contient ne valeurs brutes.
uint8_t reseau_predit(const Reseau& r, const float x[]);
