// Banc de mesure : une rafale de A0 devient quelques grandeurs, puis un score d'anomalie.
#pragma once
#include "commun.h"

const uint16_t RAFALE = 128;  // échantillons par rafale
const uint8_t SIG_TRAITS = 4;

struct Mesure {
  float moyenne;      // mV
  float efficace;     // mV, valeur efficace de la partie alternative
  float crete;        // mV, crête à crête
  float frequence;    // Hz, 0 si aucun passage net
  float facteur;      // facteur de crête : crête / valeur efficace
};

// brut : 0 à 1023. pleineEchelle : tension en mV pour 1023. fe : échantillons par seconde.
void rafale_mesurer(const uint16_t brut[RAFALE], float pleineEchelle, float fe, Mesure& m);
// Les mêmes grandeurs ramenées entre 0 et 1, pour l'IA : moyenne, niveau alternatif, fréquence, facteur de crête.
void mesure_traits(const Mesure& m, float pleineEchelle, float fe, float x[SIG_TRAITS]);

// Détecteur d'anomalie : apprend moyenne et écart-type de chaque grandeur en fonctionnement normal,
// puis mesure l'écart moyen en nombre d'écarts-types.
struct Normal {
  uint16_t n;
  float moyenne[SIG_TRAITS];
  float carres[SIG_TRAITS];
};
const uint16_t NORMAL_MIN = 12;

void normal_vider(Normal& d);
void normal_apprendre(Normal& d, const float x[SIG_TRAITS]);
bool normal_pret(const Normal& d);
// ecarts : écart signé de chaque grandeur, en écarts-types.
float normal_score(const Normal& d, const float x[SIG_TRAITS], float ecarts[SIG_TRAITS]);
