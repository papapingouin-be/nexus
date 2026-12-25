// Programme par blocs de RobotLab, relu à chaque cycle de 50 ms.
// La page traduit le fichier de RobotLab (robot-program-v3.json) en texte compact :
//
//   NX-BLOCS 1
//   ( si 2 < g 45 ( m 55 -100 )  < d 45 ( m 55 100 )  ( m 60 0 ) )
//
//   instructions : m <propulsion> <direction>   stop
//                  si <n> <condition> ( ... ) ... ( sinon )
//   expressions  : nombre | g (LDR gauche %) | d (LDR droite %) | v (vitesse %)
//                  vrai | faux | non <e> | <op> <e> <e>
//   opérateurs   : < <= > >= = != et ou + - * / ^
//
// Le calcul suit RobotBlocks.evaluate() : moteurs à 0 au début de chaque cycle,
// la dernière instruction exécutée l'emporte, résultat borné à ±100 %.
#pragma once
#include "commun.h"

const uint16_t PROG_CODE_MAX = 1024;
const uint8_t PROG_PROFONDEUR_MAX = 20;

struct Programme {
  bool charge;
  uint16_t taille;
  uint8_t code[PROG_CODE_MAX];
};

// Lit un programme. En cas d'erreur, renvoie false, explique dans msg et laisse p inchangé.
bool programme_lire(const char* texte, Programme& p, char* msg, size_t msgLen);

// Capteurs en pourcentage (0 à 100).
Commande programme_executer(const Programme& p, float gauche, float droite, float vitesse);
