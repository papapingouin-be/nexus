#include "etalonnage.h"
#include <math.h>
#include <string.h>

void etalonnage_defaut(Etalonnage& e) {
  e.fait = false;
  for (uint8_t v = 0; v < 2; v++) {
    e.clair[v] = 300.0f;
    e.sombre[v] = 6000.0f;
  }
}

float luminosite(const Etalonnage& e, uint8_t voie, float us) {
  if (us < 1.0f) us = 1.0f;
  float z = logf(e.sombre[voie] / us) / logf(e.sombre[voie] / e.clair[voie]);
  return LUM_SOMBRE + (LUM_CLAIR - LUM_SOMBRE) * borne(z, 0.0f, 1.0f);
}

void balayage_commencer(Balayage& b) {
  memset(&b, 0, sizeof b);
  for (uint8_t v = 0; v < 2; v++) {
    b.mini[v] = 1e9f;
    b.maxi[v] = 0.0f;
  }
}

static uint16_t mediane(uint16_t a, uint16_t b, uint16_t c) {
  uint16_t bas = a < b ? a : b;
  uint16_t haut = a < b ? b : a;
  return c < bas ? bas : (c > haut ? haut : c);
}

void balayage_ajouter(Balayage& b, uint16_t gauche, uint16_t droite) {
  const uint16_t neuf[2] = {gauche, droite};
  for (uint8_t v = 0; v < 2; v++) {
    if (b.nb >= 2) {
      float m = mediane(b.avant[v][0], b.avant[v][1], neuf[v]);
      if (m < b.mini[v]) b.mini[v] = m;
      if (m > b.maxi[v]) b.maxi[v] = m;
    }
    b.avant[v][0] = b.avant[v][1];
    b.avant[v][1] = neuf[v];
  }
  if (b.nb < 2) b.nb++;
}

bool balayage_terminer(const Balayage& b, Etalonnage& e) {
  for (uint8_t v = 0; v < 2; v++) {
    if (b.maxi[v] < 1.0f || b.maxi[v] < 1.3f * b.mini[v]) return false;
  }
  for (uint8_t v = 0; v < 2; v++) {
    e.clair[v] = b.mini[v] < 1.0f ? 1.0f : b.mini[v];
    e.sombre[v] = b.maxi[v];
  }
  e.fait = true;
  return true;
}
