// Tests de la logique pure du robot (codes, codebloc, réseau).
// Compilation et lancement : voir car-esp8266/tests/nexus_robot/README.md
#include <stdio.h>
#include <string.h>
#include "codes.h"
#include "codebloc.h"
#include "reseau.h"

static int echecs = 0;
static int total = 0;

#define VERIF(cond) do { total++; if (!(cond)) { echecs++; printf("ECHEC ligne %d : %s\n", __LINE__, #cond); } } while (0)

// ---------- Codes ----------
static void tests_codes() {
  uint8_t mac1[6] = {0x5C, 0xCF, 0x7F, 0x12, 0x34, 0x56};
  uint8_t mac2[6] = {0x5C, 0xCF, 0x7F, 0x12, 0x34, 0x57};
  char e1[7], p1[7], e1b[7], e2[7];
  code_derive(mac1, "eleve", e1);
  code_derive(mac1, "prof", p1);
  code_derive(mac1, "eleve", e1b);
  code_derive(mac2, "eleve", e2);

  VERIF(strlen(e1) == 6);
  VERIF(strlen(p1) == 6);
  VERIF(strcmp(e1, e1b) == 0);          // déterministe
  VERIF(strcmp(e1, e2) != 0);           // dépend de la MAC
  VERIF(strcmp(e1, p1) != 0);           // élève et professeur différents

  const char* alph = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (int i = 0; i < 6; i++) VERIF(strchr(alph, e1[i]) != nullptr);
  VERIF(strchr(e1, '0') == nullptr && strchr(e1, 'O') == nullptr);
  VERIF(strchr(e1, 'I') == nullptr && strchr(e1, '1') == nullptr);

  VERIF(code_egal(e1, e1));
  VERIF(code_egal(e1, e1b));
  char minuscules[7];
  for (int i = 0; i < 7; i++) minuscules[i] = (e1[i] >= 'A' && e1[i] <= 'Z') ? (char)(e1[i] - 'A' + 'a') : e1[i];
  VERIF(code_egal(minuscules, e1));
  VERIF(!code_egal(p1, e1));
  VERIF(!code_egal("", e1));
  VERIF(!code_egal("ABC", e1));
  VERIF(!code_egal(nullptr, e1));

  char nom[16];
  nom_reseau_defaut(mac1, nom);
  VERIF(strcmp(nom, "ROBOT_123456") == 0);
}

// ---------- Codebloc : lecture ----------
static int lire(const char* texte, Pas* p, uint16_t max, char* msg) {
  return cb_parse(texte, p, max, msg, 96);
}

static void tests_codebloc_parse() {
  Pas p[CB_MAX_PAS];
  char msg[96];

  int n = lire("avancer 500\nattendre 200\n# commentaire\n\nfreiner\n", p, CB_MAX_PAS, msg);
  VERIF(n == 3);
  VERIF(p[0].action == A_AVANCER && p[0].ms == 500);
  VERIF(p[1].action == A_ATTENDRE && p[1].ms == 200);
  VERIF(p[2].action == A_FREINER && p[2].ms == 0);

  // Majuscules acceptées, espaces de fin tolérés
  n = lire("  GAUCHE 300  \r\nDroite 300\r\n", p, CB_MAX_PAS, msg);
  VERIF(n == 2 && p[0].action == A_GAUCHE && p[1].action == A_DROITE);

  // Répétition : 2 fois [gauche 100, centrer]
  n = lire("repeter 2\ngauche 100\ncentrer\nfin\nstop\n", p, CB_MAX_PAS, msg);
  VERIF(n == 5);
  VERIF(p[0].action == A_GAUCHE && p[1].action == A_CENTRER);
  VERIF(p[2].action == A_GAUCHE && p[3].action == A_CENTRER);
  VERIF(p[4].action == A_STOP);

  // Imbrication : repeter 2 { repeter 3 { avancer 10 } } = 6 pas
  n = lire("repeter 2\nrepeter 3\navancer 10\nfin\nfin\n", p, CB_MAX_PAS, msg);
  VERIF(n == 6);

  // Erreurs
  VERIF(lire("voler 3\n", p, CB_MAX_PAS, msg) == -1);
  VERIF(strstr(msg, "inconnue") != nullptr);
  VERIF(lire("fin\n", p, CB_MAX_PAS, msg) == -1);
  VERIF(lire("repeter 2\navancer 5\n", p, CB_MAX_PAS, msg) == -1);   // repeter sans fin
  VERIF(lire("repeter 0\nfin\n", p, CB_MAX_PAS, msg) == -1);
  VERIF(lire("repeter 51\nfin\n", p, CB_MAX_PAS, msg) == -1);
  VERIF(lire("avancer 60001\n", p, CB_MAX_PAS, msg) == -1);
  VERIF(lire("avancer 10 20\n", p, CB_MAX_PAS, msg) == -1);
  VERIF(lire("avancer 1000000\n", p, CB_MAX_PAS, msg) == -1);
  // Quatre niveaux d'imbrication refusés
  VERIF(lire("repeter 2\nrepeter 2\nrepeter 2\nrepeter 2\nfin\nfin\nfin\nfin\n", p, CB_MAX_PAS, msg) == -1);

  // Programme trop long pour le tampon
  VERIF(lire("repeter 50\nrepeter 50\navancer 1\nfin\nfin\n", p, 100, msg) == -1);

  // Programme vide : accepté, zéro pas
  VERIF(lire("", p, CB_MAX_PAS, msg) == 0);
  VERIF(lire("# rien\n", p, CB_MAX_PAS, msg) == 0);
}

static void tests_actions() {
  int8_t tr = 0, di = 0;
  action_appliquer(A_AVANCER, tr, di);
  VERIF(tr == 1 && di == 0);
  action_appliquer(A_GAUCHE, tr, di);
  VERIF(tr == 1 && di == -1);       // le mouvement de traction persiste
  action_appliquer(A_CENTRER, tr, di);
  VERIF(di == 0 && tr == 1);
  action_appliquer(A_FREINER, tr, di);
  VERIF(tr == 0);
  action_appliquer(A_RECULER, tr, di);
  action_appliquer(A_STOP, tr, di);
  VERIF(tr == 0 && di == 0);
  VERIF(action_depuis_nom("auto") == A_AUTO);
  VERIF(action_depuis_nom("voler") == A_AUCUNE);
}

// ---------- Codebloc : exécution ----------
static void tests_execution() {
  Pas p[4] = {{A_AVANCER, 100}, {A_ATTENDRE, 50}, {A_GAUCHE, 0}, {A_STOP, 10}};
  Execution e;
  exec_demarrer(e, p, 4, 1000);
  VERIF(e.actif && e.i == 0);
  VERIF(exec_tick(e, 1050) == EXEC_RIEN);     // pas 0 dure 100 ms
  VERIF(exec_tick(e, 1100) == EXEC_NOUVEAU_PAS && e.i == 1);
  VERIF(exec_tick(e, 1149) == EXEC_RIEN);
  VERIF(exec_tick(e, 1150) == EXEC_NOUVEAU_PAS && e.i == 2);
  VERIF(exec_tick(e, 1150) == EXEC_NOUVEAU_PAS && e.i == 3);  // pas de 0 ms
  VERIF(exec_tick(e, 1160) == EXEC_FIN);
  VERIF(!e.actif);
  VERIF(exec_tick(e, 2000) == EXEC_RIEN);

  // Arrêt manuel
  exec_demarrer(e, p, 4, 0);
  exec_arreter(e);
  VERIF(!e.actif);

  // Programme vide : inactif
  exec_demarrer(e, p, 0, 0);
  VERIF(!e.actif);

  // Compteur millis proche du débordement (uint32)
  Pas q[2] = {{A_AVANCER, 100}, {A_STOP, 0}};
  uint32_t t0 = 0xFFFFFF00u;
  exec_demarrer(e, q, 2, t0);
  VERIF(exec_tick(e, t0 + 50) == EXEC_RIEN);
  VERIF(exec_tick(e, t0 + 100) == EXEC_NOUVEAU_PAS);
  VERIF(exec_tick(e, t0 + 100 + 0) == EXEC_FIN);
}

// ---------- Réseau ----------
static const char* RESEAU_OK =
    "NX-RESEAU 1\n"
    "entrees 2\ncachees 2\nsorties 3\n"
    "mu 500 500\n"
    "sigma 200 200\n"
    "w1 1 0  0 1\n"
    "b1 0 0\n"
    "w2 1 0  0 1  -1 -1\n"
    "b2 0 0 0\n"
    "classes avancer gauche droite\n";

static void tests_reseau() {
  Reseau r;
  char msg[96];
  VERIF(reseau_parse(RESEAU_OK, r, msg, sizeof msg));
  VERIF(r.charge && r.ne == 2 && r.nc == 2 && r.ns == 3);
  VERIF(r.classe[0] == A_AVANCER && r.classe[1] == A_GAUCHE && r.classe[2] == A_DROITE);

  // Entrée (700, 500) : xn = (1, 0) -> h = tanh(1), tanh(0)
  // sorties : y0 = tanh(1) ; y1 = 0 ; y2 = -tanh(1)  -> classe 0 (avancer)
  float x1[2] = {700.0f, 500.0f};
  VERIF(reseau_predit(r, x1) == 0);

  // Entrée (500, 700) : xn = (0, 1) -> h = (0, tanh(1))
  // y0 = 0 ; y1 = tanh(1) ; y2 = -tanh(1) -> classe 1 (gauche)
  float x2[2] = {500.0f, 700.0f};
  VERIF(reseau_predit(r, x2) == 1);

  // Sortie 2 gagnante : w2 ligne 2 = (-1,-1), h négatif requis.
  float x3[2] = {300.0f, 300.0f};   // xn = (-1, -1) -> h = (tanh(-1), tanh(-1))
  // y0 = -tanh(1)*... ; y2 = -(h0+h1) = 2 tanh(1) > 0 ; y0 = h0 = -tanh(1) ; y1 = h1 = -tanh(1)
  VERIF(reseau_predit(r, x3) == 2);

  // Erreurs de format
  VERIF(!reseau_parse("PAS-UN-RESEAU\n", r, msg, sizeof msg));
  VERIF(!reseau_parse("NX-RESEAU 2\nentrees 2\n", r, msg, sizeof msg));
  VERIF(!reseau_parse("NX-RESEAU 1\nentrees 5\n", r, msg, sizeof msg));       // trop d'entrées
  VERIF(!reseau_parse("NX-RESEAU 1\nentrees 2\ncachees 2\nsorties 3\nmu 1 2\n", r, msg, sizeof msg));
  VERIF(!reseau_parse("NX-RESEAU 1\nentrees 2\ncachees 2\nsorties 3\nmu 1 1\nsigma 1 0\n", r, msg, sizeof msg));
  VERIF(!reseau_parse("NX-RESEAU 1\nentrees 2\ncachees 2\nsorties 3\nmu 1 1\nsigma 1 1\nw1 1 1 1 1\nb1 0 0\nw2 1 1 1 1 1 1\nb2 0 0 0\nclasses avancer voler droite\n", r, msg, sizeof msg));
  VERIF(!reseau_parse("NX-RESEAU 1\nentrees 2\ncachees 2\nsorties 3\nmu 1 1\nsigma 1 1\nw1 1 1 1 1\nb1 0 0\nw2 1 1 1 1 1 1\nb2 0 0 0\nclasses avancer attendre droite\n", r, msg, sizeof msg));
  VERIF(!reseau_parse("PAS-UN-RESEAU\n", r, msg, 4));  // msg trop court : tronqué, pas de dépassement
  // Fichier incomplet (pas de biais)
  VERIF(!reseau_parse("NX-RESEAU 1\nentrees 2\ncachees 2\nsorties 3\nmu 1 1\nsigma 1 1\nw1 1 1 1 1\nb1 0 0\nw2 1 1 1 1 1 1\nclasses avancer gauche droite\n", r, msg, sizeof msg));
  VERIF(strlen(msg) > 0);
}

int main() {
  tests_codes();
  tests_codebloc_parse();
  tests_actions();
  tests_execution();
  tests_reseau();
  printf("%d/%d vérifications réussies\n", total - echecs, total);
  return echecs == 0 ? 0 : 1;
}
