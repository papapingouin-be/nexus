#include "materiel.h"

#ifndef IRAM_ATTR
#define IRAM_ATTR ICACHE_RAM_ATTR  // coeur ESP8266 antérieur à 3.0
#endif

static const uint8_t SORTIES[NB_SORTIES] = {BROCHE_TRAC_A, BROCHE_TRAC_B, BROCHE_DIR_A, BROCHE_DIR_B};
static const uint16_t PWM_ECHELLE = 1000;
// Fréquence basse : les grilles des MOSFET montent à travers 10 kΩ (environ 15 µs par front).
static const uint16_t PWM_HZ = 200;

// ---------- LDR ----------

static volatile uint32_t montee[2];
static volatile bool montee_vue[2];
static uint32_t depart[2];

// Seul le premier front compte : près du seuil, une rampe lente en produit plusieurs.
static void IRAM_ATTR front_gauche() {
  if (!montee_vue[0]) {
    montee[0] = micros();
    montee_vue[0] = true;
  }
}

static void IRAM_ATTR front_droite() {
  if (!montee_vue[1]) {
    montee[1] = micros();
    montee_vue[1] = true;
  }
}

void ldr_lancer() {
  pinMode(BROCHE_LDR_GAUCHE, OUTPUT);
  pinMode(BROCHE_LDR_DROITE, OUTPUT);
  digitalWrite(BROCHE_LDR_GAUCHE, LOW);
  digitalWrite(BROCHE_LDR_DROITE, LOW);
  delayMicroseconds(1000);  // 10 constantes de temps à travers 1 kΩ
  montee_vue[0] = montee_vue[1] = false;
  depart[0] = micros();
  pinMode(BROCHE_LDR_GAUCHE, INPUT);
  depart[1] = micros();
  pinMode(BROCHE_LDR_DROITE, INPUT);
}

static uint16_t duree_charge(uint8_t voie) {
  if (!montee_vue[voie]) return LDR_SATURATION;
  uint32_t us = montee[voie] - depart[voie];
  return us > LDR_SATURATION ? LDR_SATURATION : (uint16_t)us;
}

bool ldr_pretes() {
  return (montee_vue[0] && montee_vue[1]) || micros() - depart[0] > LDR_SATURATION;
}

void ldr_lire(uint16_t& gauche, uint16_t& droite) {
  gauche = duree_charge(0);
  droite = duree_charge(1);
}

// ---------- Moteurs ----------

void sortie_ecrire(uint8_t n, uint8_t pourcent) {
  if (n >= NB_SORTIES) return;
  if (pourcent > 100) pourcent = 100;
  analogWrite(SORTIES[n], (int)pourcent * (PWM_ECHELLE / 100));
}

static void pont(uint8_t a, uint8_t b, int8_t v) {
  // Jamais les deux demi-ponts à la fois : la sortie inutilisée reste à la masse.
  if (v >= 0) {
    sortie_ecrire(b, 0);
    sortie_ecrire(a, (uint8_t)v);
  } else {
    sortie_ecrire(a, 0);
    sortie_ecrire(b, (uint8_t)-v);
  }
}

void moteurs_ecrire(Commande c, uint8_t inverse) {
  pont(0, 1, (inverse & 1) ? (int8_t)-c.m1 : c.m1);
  // Direction : m2 positif braque à droite, comme dans RobotLab.
  pont(2, 3, (inverse & 2) ? (int8_t)-c.m2 : c.m2);
}

// ---------- A0, LED, réinitialisation ----------

uint16_t a0_brut() {
  return (uint16_t)analogRead(A0);
}

void led_ecrire(bool allumee) {
  digitalWrite(BROCHE_LED, allumee ? LOW : HIGH);
}

bool broche_reinit_a_la_masse() {
  return digitalRead(BROCHE_REINIT) == LOW;
}

void materiel_preparer() {
  // Moteurs d'abord : freinés avant toute autre chose.
  for (uint8_t i = 0; i < NB_SORTIES; i++) {
    pinMode(SORTIES[i], OUTPUT);
    digitalWrite(SORTIES[i], LOW);
  }
  analogWriteFreq(PWM_HZ);
  analogWriteRange(PWM_ECHELLE);
  pinMode(BROCHE_LED, OUTPUT);
  led_ecrire(false);
  pinMode(BROCHE_REINIT, INPUT_PULLUP);
  pinMode(BROCHE_LDR_GAUCHE, INPUT);
  pinMode(BROCHE_LDR_DROITE, INPUT);
  attachInterrupt(digitalPinToInterrupt(BROCHE_LDR_GAUCHE), front_gauche, RISING);
  attachInterrupt(digitalPinToInterrupt(BROCHE_LDR_DROITE), front_droite, RISING);
}
