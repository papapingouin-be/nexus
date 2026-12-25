// Séquence pas à pas : une instruction par ligne, exécutées dans l'ordre.
//
//   avancer 800 60      durée en ms, puissance en % (100 si absente)
//   reculer 500         gauche 300      droite 300
//   centrer             freiner 200     stop      attendre 400
//   blocs 3000          reseau 4000     voisins 4000    appris 4000
//                       (laisse conduire ce cerveau pendant la durée)
//   repeter 3 ... fin   (1 à 50 fois, 3 niveaux au plus)
//   # commentaire
//
// Un mouvement garde son effet jusqu'à l'instruction qui le change :
// "avancer 0" puis "gauche 500" avance en tournant. Fin de séquence = arrêt.
#pragma once
#include "commun.h"

enum Geste : uint8_t {
  G_AVANCER, G_RECULER, G_GAUCHE, G_DROITE, G_CENTRER, G_FREINER, G_STOP, G_ATTENDRE,
  G_BLOCS, G_RESEAU, G_VOISINS, G_APPRIS,
  G_INCONNU
};

const uint16_t SEQ_MAX_PAS = 200;
const uint32_t SEQ_MS_MAX = 60000;

struct Pas {
  Geste geste;
  uint8_t puissance;
  uint16_t ms;
};

Geste geste_depuis_nom(const char* nom);
bool geste_est_cerveau(Geste g);

// Change la commande courante selon le geste.
void geste_appliquer(const Pas& p, Commande& c);

// Renvoie le nombre de pas, ou -1 (msg explique, avec le numéro de ligne).
int sequence_lire(const char* texte, Pas* pas, uint16_t max, char* msg, size_t msgLen);

enum ExecEtat : uint8_t { EXEC_RIEN, EXEC_NOUVEAU_PAS, EXEC_FIN };

struct Execution {
  const Pas* pas;
  uint16_t n;
  uint16_t i;
  uint32_t debut;  // début du pas courant (ms)
  bool actif;
};

void execution_demarrer(Execution& e, const Pas* pas, uint16_t n, uint32_t maintenant);
// EXEC_NOUVEAU_PAS : appliquer e.pas[e.i]. EXEC_FIN : la séquence vient de se terminer.
ExecEtat execution_avancer(Execution& e, uint32_t maintenant);
void execution_arreter(Execution& e);
