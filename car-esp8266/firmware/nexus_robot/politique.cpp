#include "politique.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static bool blanc(char c) {
  return c == ' ' || c == '\t' || c == '\r' || c == '\n';
}

static int hexa(char c) {
  if (c >= '0' && c <= '9') return c - '0';
  if (c >= 'a' && c <= 'f') return c - 'a' + 10;
  if (c >= 'A' && c <= 'F') return c - 'A' + 10;
  return -1;
}

// 1 : poids lu, 0 : fin du texte, -1 : texte invalide.
static int lire_poids(const char*& p, float& v) {
  while (blanc(*p)) p++;
  if (!*p) return 0;
  uint32_t bits = 0;
  for (uint8_t i = 0; i < 8; i++) {
    int h = hexa(*p);
    if (h < 0) return -1;
    bits = (bits << 4) | (uint32_t)h;
    p++;
  }
  memcpy(&v, &bits, 4);
  return isfinite(v) && fabsf(v) <= 100.0f ? 1 : -1;
}

static bool lire_entier(const char*& p, long mini, long maxi, uint8_t& v) {
  char* fin = nullptr;
  long x = strtol(p, &fin, 10);
  if (fin == p || x < mini || x > maxi) return false;
  p = fin;
  v = (uint8_t)x;
  return true;
}

static bool refuser(char* msg, size_t msgLen, const char* raison) {
  snprintf(msg, msgLen, "%s", raison);
  return false;
}

bool politique_lire(const char* texte, Politique& p, char* msg, size_t msgLen) {
  static const char ENTETE[] = "NX-POLITIQUE 2";
  if (strncmp(texte, ENTETE, sizeof ENTETE - 1)) {
    return refuser(msg, msgLen, "en-tete NX-POLITIQUE 2 attendu");
  }
  const char* c = texte + sizeof ENTETE - 1;

  uint8_t mode, historique, caches, sorties;
  if (!lire_entier(c, 2, 3, mode)) return refuser(msg, msgLen, "capteurs : 2 ou 3 attendus");
  if (!lire_entier(c, 0, POL_HISTORIQUE_MAX, historique)) return refuser(msg, msgLen, "historique de 0 a 4 attendu");
  if (!lire_entier(c, 1, POL_CACHES_MAX, caches)) return refuser(msg, msgLen, "32 neurones caches au plus");
  if (!lire_entier(c, NB_ACTIONS, POL_SORTIES_MAX, sorties)) return refuser(msg, msgLen, "9 ou 10 sorties attendues");
  char* fin = nullptr;
  float vitesseMax = (float)strtod(c, &fin);
  if (fin == c || !(vitesseMax > 0.0f && vitesseMax < 10.0f)) return refuser(msg, msgLen, "vitesse max invalide");
  c = fin;
  while (*c == ' ' || *c == '\r') c++;
  if (*c != '\n') return refuser(msg, msgLen, "nom du reseau attendu");
  c++;

  const char* nom = c;
  while (*c && *c != '\n') c++;
  size_t longueurNom = (size_t)(c - nom);
  if (longueurNom && nom[longueurNom - 1] == '\r') longueurNom--;
  if (longueurNom >= sizeof p.nom) return refuser(msg, msgLen, "nom du reseau trop long");

  uint8_t entrees = (uint8_t)(mode * (historique + 1) + 2);
  uint16_t attendus = (uint16_t)(caches * (entrees + 1) + sorties * (caches + 1));

  // Premier passage : tout vérifier avant de remplacer le réseau en place.
  const char* debutPoids = c;
  uint16_t lus = 0;
  float v;
  int etat;
  while ((etat = lire_poids(c, v)) == 1) lus++;
  if (etat < 0) return refuser(msg, msgLen, "poids illisible ou hors limites");
  if (lus != attendus) {
    snprintf(msg, msgLen, "%u poids recus, %u attendus", (unsigned)lus, (unsigned)attendus);
    return false;
  }

  p.chargee = false;
  c = debutPoids;
  for (uint16_t i = 0; i < attendus; i++) lire_poids(c, p.poids[i]);
  p.mode = mode;
  p.historique = historique;
  p.entrees = entrees;
  p.caches = caches;
  p.sorties = sorties;
  p.nbPoids = attendus;
  p.vitesseMax = vitesseMax;
  memcpy(p.nom, nom, longueurNom);
  p.nom[longueurNom] = '\0';
  p.chargee = true;
  if (msg && msgLen) msg[0] = '\0';
  return true;
}

void memoire_vider(Memoire& m) {
  memset(&m, 0, sizeof m);
}

void memoire_pousser(Memoire& m, float gauche, float droite, float vitesse, Commande c) {
  for (uint8_t i = POL_HISTORIQUE_MAX - 1; i > 0; i--) {
    memcpy(m.passe[i], m.passe[i - 1], sizeof m.passe[0]);
  }
  m.passe[0][0] = 2.0f * gauche - 1.0f;
  m.passe[0][1] = 2.0f * droite - 1.0f;
  m.passe[0][2] = vitesse;
  if (m.nb < POL_HISTORIQUE_MAX) m.nb++;
  m.commande[0] = c.m1 / 100.0f;
  m.commande[1] = c.m2 / 100.0f;
}

uint8_t politique_choisir(const Politique& p, const Memoire& m,
                          float gauche, float droite, float vitesse, float* confiance) {
  // Entrées, dans l'ordre de RobotLab.obs().
  float x[POL_ENTREES_MAX];
  float present[3] = {2.0f * gauche - 1.0f, 2.0f * droite - 1.0f, borne(vitesse, -1.0f, 1.0f)};
  uint8_t n = 0;
  for (uint8_t j = 0; j < p.mode; j++) x[n++] = present[j];
  for (uint8_t i = 0; i < p.historique; i++) {
    const float* q = i < m.nb ? m.passe[i] : present;
    for (uint8_t j = 0; j < p.mode; j++) x[n++] = q[j];
  }
  x[n++] = m.commande[0];
  x[n++] = m.commande[1];

  // Couche cachée puis sorties : biais en tête de chaque ligne de poids.
  float h[POL_CACHES_MAX];
  const float* w = p.poids;
  for (uint8_t j = 0; j < p.caches; j++) {
    float s = *w++;
    for (uint8_t i = 0; i < n; i++) s += *w++ * x[i];
    h[j] = tanhf(s);
  }
  float y[NB_ACTIONS];
  uint8_t choix = 0;
  for (uint8_t k = 0; k < NB_ACTIONS; k++) {
    float s = *w++;
    for (uint8_t i = 0; i < p.caches; i++) s += *w++ * h[i];
    y[k] = s;
    if (s > y[choix]) choix = k;
  }
  if (confiance) {
    float somme = 0.0f;
    for (uint8_t k = 0; k < NB_ACTIONS; k++) somme += expf(y[k] - y[choix]);
    *confiance = 1.0f / somme;
  }
  return choix;
}
