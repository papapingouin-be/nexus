// Étalonnage des LDR : du temps de charge RC (µs) à la luminosité de RobotLab.
//
// Le temps est proportionnel à la résistance de la LDR, qui suit une loi de puissance de l'éclairement :
// l'échelle est donc logarithmique. 0,94 = sol clair, 0,06 = ligne noire, comme dans RobotLab.
#pragma once
#include "commun.h"

struct Etalonnage {
  bool fait;         // false : valeurs de départ, à remplacer par un vrai étalonnage
  float clair[2];    // µs sur le sol clair (gauche, droite)
  float sombre[2];   // µs sur la ligne noire
};

// Relevé pendant que les capteurs passent plusieurs fois au-dessus de la ligne.
struct Balayage {
  uint16_t avant[2][2];  // deux dernières mesures de chaque voie, pour le filtre médian
  uint8_t nb;
  float mini[2], maxi[2];
};

const float LUM_SOMBRE = 0.06f;
const float LUM_CLAIR = 0.94f;

void etalonnage_defaut(Etalonnage& e);
float luminosite(const Etalonnage& e, uint8_t voie, float us);

void balayage_commencer(Balayage& b);
void balayage_ajouter(Balayage& b, uint16_t gauche, uint16_t droite);
// Renvoie false si une voie n'a pas vu assez de contraste (rapport sombre/clair inférieur à 1,3).
bool balayage_terminer(const Balayage& b, Etalonnage& e);
