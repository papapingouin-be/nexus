// Actions du robot et programme "codebloc" (texte, une instruction par ligne).
// Module pur (sans Arduino) : testable sur ordinateur.
//
// Syntaxe :
//   avancer [ms]   reculer [ms]   gauche [ms]   droite [ms]
//   freiner [ms]   centrer [ms]   stop [ms]     attendre [ms]
//   auto [ms]      (pilotage par le réseau entraîné, pendant ms)
//   repeter N ... fin   (N de 1 à 50, imbrication jusqu'à 3 niveaux)
//   # commentaire
// Les mouvements gardent leur effet jusqu'à la prochaine instruction qui le change.
// Fin de programme = arrêt des moteurs. Un mouvement sans durée (ms absent) ne dure pas.
#pragma once
#include <stdint.h>
#include <stddef.h>

enum Action : uint8_t {
  A_AVANCER,   // traction +1
  A_RECULER,   // traction -1
  A_GAUCHE,    // direction -1
  A_DROITE,    // direction +1
  A_FREINER,   // traction 0 (freinage)
  A_CENTRER,   // direction 0 (freinage du train avant, ressort de rappel)
  A_STOP,      // traction 0 et direction 0
  A_ATTENDRE,  // aucun changement
  A_AUTO,      // pilotage par le réseau
  A_AUCUNE     // mot inconnu
};

const uint16_t CB_MAX_PAS = 256;
const uint16_t CB_MS_MAX = 60000;

struct Pas {
  Action action;
  uint16_t ms;
};

// Mot clé -> action (minuscules). Renvoie A_AUCUNE si inconnu.
Action action_depuis_nom(const char* nom);

// Met à jour l'état moteur (traction, direction) pour une action de mouvement.
void action_appliquer(Action a, int8_t& traction, int8_t& direction);

// Lit un programme. Renvoie le nombre de pas (>= 0), ou -1 en cas d'erreur
// (msg reçoit la raison, en français, sans guillemets).
int cb_parse(const char* texte, Pas* out, uint16_t max, char* msg, size_t msgLen);

enum ExecEtat : uint8_t { EXEC_RIEN, EXEC_NOUVEAU_PAS, EXEC_FIN };

struct Execution {
  const Pas* pas;
  uint16_t n;
  uint16_t i;
  uint32_t fin;   // instant (ms) de fin du pas courant
  bool actif;
};

// Démarre un programme. Le premier pas (indice 0) est à appliquer par l'appelant.
void exec_demarrer(Execution& e, const Pas* pas, uint16_t n, uint32_t now);

// À appeler régulièrement. EXEC_NOUVEAU_PAS : appliquer e.pas[e.i]. EXEC_FIN : programme terminé.
ExecEtat exec_tick(Execution& e, uint32_t now);

void exec_arreter(Execution& e);
