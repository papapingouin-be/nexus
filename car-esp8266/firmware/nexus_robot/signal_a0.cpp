#include "signal_a0.h"
#include <math.h>
#include <string.h>

void rafale_mesurer(const uint16_t brut[RAFALE], float pleineEchelle, float fe, Mesure& m) {
  const float mv = pleineEchelle / 1023.0f;
  uint32_t somme = 0;
  uint16_t bas = 65535, haut = 0;
  for (uint16_t i = 0; i < RAFALE; i++) {
    somme += brut[i];
    if (brut[i] < bas) bas = brut[i];
    if (brut[i] > haut) haut = brut[i];
  }
  float centre = (float)somme / RAFALE;
  float carres = 0.0f;
  for (uint16_t i = 0; i < RAFALE; i++) {
    float d = brut[i] - centre;
    carres += d * d;
  }
  float eff = sqrtf(carres / RAFALE);
  float pointe = haut - centre > centre - bas ? haut - centre : centre - bas;

  // Fréquence : temps entre le premier et le dernier passage montant, avec hystérésis contre le bruit.
  float marge = 0.15f * (float)(haut - bas);
  if (marge < 3.0f) marge = 3.0f;
  bool sous = false;
  float premier = -1.0f, dernier = -1.0f;
  uint16_t passages = 0;
  for (uint16_t i = 1; i < RAFALE; i++) {
    if (brut[i] < centre - marge) sous = true;
    if (sous && brut[i] > centre + marge) {
      sous = false;
      // Instant du croisement avec la moyenne, interpolé entre deux échantillons.
      uint16_t j = i;
      while (j > 1 && brut[j - 1] > centre) j--;
      float ecart = (float)brut[j] - (float)brut[j - 1];
      float t = ecart > 0.0f ? j - ((float)brut[j] - centre) / ecart : (float)j;
      if (premier < 0.0f) premier = t;
      dernier = t;
      passages++;
    }
  }

  m.moyenne = centre * mv;
  m.efficace = eff * mv;
  m.crete = (haut - bas) * mv;
  m.frequence = passages >= 2 && dernier > premier ? (passages - 1) * fe / (dernier - premier) : 0.0f;
  m.facteur = eff > 0.5f ? pointe / eff : 0.0f;
}

void mesure_traits(const Mesure& m, float pleineEchelle, float fe, float x[SIG_TRAITS]) {
  x[0] = borne(m.moyenne / pleineEchelle, 0.0f, 1.0f);
  // Racine carrée : les petits niveaux restent lisibles à côté des grands.
  x[1] = borne(sqrtf(m.efficace / (0.5f * pleineEchelle)), 0.0f, 1.0f);
  x[2] = borne(m.frequence / (0.5f * fe), 0.0f, 1.0f);
  x[3] = borne(m.facteur / 8.0f, 0.0f, 1.0f);
}

void normal_vider(Normal& d) {
  memset(&d, 0, sizeof d);
}

// Moyenne et variance mises à jour exemple par exemple (méthode de Welford).
void normal_apprendre(Normal& d, const float x[SIG_TRAITS]) {
  if (d.n == 65535) return;
  d.n++;
  for (uint8_t i = 0; i < SIG_TRAITS; i++) {
    float e = x[i] - d.moyenne[i];
    d.moyenne[i] += e / d.n;
    d.carres[i] += e * (x[i] - d.moyenne[i]);
  }
}

bool normal_pret(const Normal& d) {
  return d.n >= NORMAL_MIN;
}

float normal_score(const Normal& d, const float x[SIG_TRAITS], float ecarts[SIG_TRAITS]) {
  float s = 0.0f;
  for (uint8_t i = 0; i < SIG_TRAITS; i++) {
    float sigma = d.n > 1 ? sqrtf(d.carres[i] / (d.n - 1)) : 0.0f;
    if (sigma < 0.01f) sigma = 0.01f;  // un signal parfaitement stable garde une tolérance de 1 %
    ecarts[i] = (x[i] - d.moyenne[i]) / sigma;
    s += ecarts[i] * ecarts[i];
  }
  return sqrtf(s / SIG_TRAITS);
}
