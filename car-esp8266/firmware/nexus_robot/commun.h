// Types partagés par tous les modules. Pur C++, sans Arduino.
//
// Convention de RobotLab (robot-lab/) : propulsion m1 et direction m2, en pourcentage.
//   m1 > 0 avance, m1 < 0 recule ; m2 < 0 braque à gauche, m2 > 0 braque à droite.
// La luminosité d'un capteur va de 0,06 (ligne noire) à 0,94 (sol clair).
#pragma once
#include <stdint.h>
#include <stddef.h>

struct Commande {
  int8_t m1;
  int8_t m2;
};

// Les 9 actions de RobotLab : indice = (propulsion + 1) * 3 + (direction + 1).
const uint8_t NB_ACTIONS = 9;

inline Commande commande_de_action(uint8_t action, uint8_t puissance) {
  Commande c;
  c.m1 = (int8_t)((action / 3 - 1) * (int)puissance);
  c.m2 = (int8_t)((action % 3 - 1) * 100);
  return c;
}

// Action la plus proche d'une commande : une valeur compte à partir de 20 %.
inline uint8_t action_de_commande(Commande c) {
  int a = c.m1 >= 20 ? 1 : (c.m1 <= -20 ? -1 : 0);
  int b = c.m2 >= 20 ? 1 : (c.m2 <= -20 ? -1 : 0);
  return (uint8_t)((a + 1) * 3 + (b + 1));
}

inline float borne(float v, float mini, float maxi) {
  return v < mini ? mini : (v > maxi ? maxi : v);
}

inline int8_t pourcent(float v) {
  if (!(v == v)) return 0;  // NaN
  v = borne(v, -100.0f, 100.0f);
  return (int8_t)(v < 0 ? v - 0.5f : v + 0.5f);
}
