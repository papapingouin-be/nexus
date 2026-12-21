#include "reseau.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

// Renvoie 1 (token lu), 0 (fin du texte), -1 (token trop long).
static int suivant(const char*& p, char* tok, size_t n) {
  while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') p++;
  if (!*p) return 0;
  size_t k = 0;
  while (*p && !(*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n')) {
    if (k + 1 >= n) return -1;
    tok[k++] = *p++;
  }
  tok[k] = '\0';
  return 1;
}

static bool nombre(const char* tok, float& f) {
  char* fin = nullptr;
  double d = strtod(tok, &fin);
  if (fin == tok || *fin != '\0' || !isfinite(d)) return false;
  f = (float)d;
  return true;
}

static bool entier(const char* tok, uint8_t& v, uint8_t min, uint8_t max) {
  float f;
  if (!nombre(tok, f)) return false;
  if (f < min || f > max || f != (float)(int)f) return false;
  v = (uint8_t)f;
  return true;
}

static bool action_classe(const char* tok, Action& a) {
  a = action_depuis_nom(tok);
  switch (a) {
    case A_AVANCER: case A_RECULER: case A_GAUCHE: case A_DROITE:
    case A_FREINER: case A_CENTRER: case A_STOP:
      return true;
    default:
      return false;
  }
}

#define ERREUR(txt) do { snprintf(msg, msgLen, "%s", txt); return false; } while (0)

bool reseau_parse(const char* texte, Reseau& r, char* msg, size_t msgLen) {
  Reseau t;
  memset(&t, 0, sizeof t);
  const char* p = texte;
  char tok[32];

  if (suivant(p, tok, sizeof tok) != 1 || strcmp(tok, "NX-RESEAU")) ERREUR("en-tete NX-RESEAU attendu");
  if (suivant(p, tok, sizeof tok) != 1 || strcmp(tok, "1")) ERREUR("version 1 attendue");

  // Bits des sections lues. Dimensions : 1 entrees, 2 cachees, 4 sorties.
  // Tableaux : 8 mu, 16 sigma, 32 w1, 64 b1, 128 w2, 256 b2, 512 classes.
  const uint16_t TOUT = 1 | 2 | 4 | 8 | 16 | 32 | 64 | 128 | 256 | 512;
  uint16_t vus = 0;
  while (true) {
    int st = suivant(p, tok, sizeof tok);
    if (st < 0) ERREUR("mot trop long");
    if (st == 0) break;

    if (!strcmp(tok, "entrees")) {
      if (suivant(p, tok, sizeof tok) != 1 || !entier(tok, t.ne, 1, RES_MAX_E)) ERREUR("entrees : de 1 a 4");
      vus |= 1;
    } else if (!strcmp(tok, "cachees")) {
      if (suivant(p, tok, sizeof tok) != 1 || !entier(tok, t.nc, 1, RES_MAX_C)) ERREUR("cachees : de 1 a 16");
      vus |= 2;
    } else if (!strcmp(tok, "sorties")) {
      if (suivant(p, tok, sizeof tok) != 1 || !entier(tok, t.ns, 1, RES_MAX_S)) ERREUR("sorties : de 1 a 6");
      vus |= 4;
    } else if (!strcmp(tok, "mu") || !strcmp(tok, "sigma") || !strcmp(tok, "w1") ||
               !strcmp(tok, "b1") || !strcmp(tok, "w2") || !strcmp(tok, "b2")) {
      if ((vus & 7) != 7) ERREUR("entrees, cachees et sorties doivent venir avant les poids");
      float* dst;
      uint16_t n;
      uint16_t bit;
      if (!strcmp(tok, "mu")) { dst = t.mu; n = t.ne; bit = 8; }
      else if (!strcmp(tok, "sigma")) { dst = t.sigma; n = t.ne; bit = 16; }
      else if (!strcmp(tok, "w1")) { dst = t.w1; n = t.nc * t.ne; bit = 32; }
      else if (!strcmp(tok, "b1")) { dst = t.b1; n = t.nc; bit = 64; }
      else if (!strcmp(tok, "w2")) { dst = t.w2; n = t.ns * t.nc; bit = 128; }
      else { dst = t.b2; n = t.ns; bit = 256; }
      if (bit == 256 && !(vus & 128)) ERREUR("b2 doit suivre w2");
      for (uint16_t i = 0; i < n; i++) {
        if (suivant(p, tok, sizeof tok) != 1 || !nombre(tok, dst[i])) ERREUR("valeur numerique invalide");
      }
      if (bit == 16) {
        for (uint8_t i = 0; i < t.ne; i++) {
          if (t.sigma[i] <= 0.0f) ERREUR("sigma doit etre strictement positif");
        }
      }
      vus |= bit;
    } else if (!strcmp(tok, "classes")) {
      if (!(vus & 4)) ERREUR("classes doit suivre sorties");
      for (uint8_t k = 0; k < t.ns; k++) {
        if (suivant(p, tok, sizeof tok) != 1 || !action_classe(tok, t.classe[k])) {
          ERREUR("classe inconnue (avancer, reculer, gauche, droite, freiner, centrer, stop)");
        }
      }
      vus |= 512;
    } else {
      ERREUR("mot inconnu dans le fichier");
    }
  }
  if (vus != TOUT) ERREUR("fichier incomplet : une section manque (voir le format)");
  r = t;
  r.charge = true;
  return true;
}

uint8_t reseau_predit(const Reseau& r, const float x[]) {
  float xn[RES_MAX_E];
  for (uint8_t i = 0; i < r.ne; i++) {
    float s = r.sigma[i];
    if (s < 1e-6f) s = 1e-6f;
    xn[i] = (x[i] - r.mu[i]) / s;
  }
  float h[RES_MAX_C];
  for (uint8_t j = 0; j < r.nc; j++) {
    float a = r.b1[j];
    for (uint8_t i = 0; i < r.ne; i++) {
      a += r.w1[j * r.ne + i] * xn[i];
    }
    h[j] = tanhf(a);
  }
  uint8_t meilleure = 0;
  float score = 0.0f;
  for (uint8_t k = 0; k < r.ns; k++) {
    float a = r.b2[k];
    for (uint8_t j = 0; j < r.nc; j++) {
      a += r.w2[k * r.nc + j] * h[j];
    }
    if (k == 0 || a > score) {
      score = a;
      meilleure = k;
    }
  }
  return meilleure;
}
