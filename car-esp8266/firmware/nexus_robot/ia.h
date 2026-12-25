// Apprentissage par l'exemple, entièrement sur l'ESP8266.
//
// Des exemples (4 entrées au plus, 9 classes au plus) sont montrés au robot, puis utilisés par deux modèles :
//  - les plus proches voisins : aucune phase d'entraînement, compare aux exemples gardés ;
//  - un petit réseau (8 neurones cachés) entraîné sur place par descente de gradient.
// Sert à la conduite (exemples = situations de la piste) et au banc (exemples = signaux de A0).
// Les entrées sont ramenées entre 0 et 1 par l'appelant.
#pragma once
#include "commun.h"

const uint8_t IA_ENTREES = 4;
const uint8_t IA_CLASSES = 9;
const uint8_t IA_CACHES = 8;
const uint16_t IA_EXEMPLES_MAX = 200;
const uint16_t IA_EXEMPLES_MIN = 10;
const uint8_t IA_VOISINS = 9;
const uint8_t IA_COURBE = 60;
const uint16_t IA_POIDS = IA_CACHES * (IA_ENTREES + 1) + IA_CLASSES * (IA_CACHES + 1);
const uint8_t IA_AUCUNE = 255;

struct Exemple {
  uint16_t x[IA_ENTREES];  // 0 à 65535 pour 0 à 1
  uint8_t classe;
};

struct Ia {
  Exemple ex[IA_EXEMPLES_MAX];
  uint16_t n;
  uint16_t tete;           // anneau : l'exemple le plus ancien est remplacé
  uint32_t vus;            // exemples montrés, y compris ceux ignorés car déjà connus
  uint16_t parClasse[IA_CLASSES];

  float poids[IA_POIDS];
  float elan[IA_POIDS];
  bool entraine;           // le petit réseau est utilisable
  bool enCours;
  uint16_t epoque, epoques;
  uint16_t rang;           // exemple en cours dans l'époque
  float cumul;
  uint16_t compte;
  uint32_t graine;
  uint16_t courbe[IA_COURBE];  // erreur moyenne x 1000, une valeur par époque
  uint8_t justesse;        // % de bonnes réponses sur les exemples appris
  uint8_t justesseTest;    // % sur l'exemple sur cinq tenu à l'écart (255 : aucun)
};

void ia_vider(Ia& a);

// Ajoute un exemple. Renvoie false s'il ressemble trop à un exemple de la même classe déjà gardé.
bool ia_montrer(Ia& a, const float x[IA_ENTREES], uint8_t classe);
uint8_t ia_nb_classes(const Ia& a);

// Prépare l'entraînement. Renvoie false s'il manque des exemples (10) ou des classes (2).
bool ia_commencer(Ia& a, uint16_t epoques);
// Traite nb exemples. Renvoie true quand l'entraînement vient de se terminer.
bool ia_avancer(Ia& a, uint16_t nb);

// Classe choisie, ou IA_AUCUNE. confiance : 0 à 1.
uint8_t ia_reseau(const Ia& a, const float x[IA_ENTREES], float* confiance);
// Vote des plus proches, chacun pesant 1 / (distance² + douceur).
//  - DOUCEUR_CONDUITE : voix presque égales, ce qui lisse les retards de réaction du conducteur ;
//  - DOUCEUR_BANC : le plus proche domine, quelques exemples par signal suffisent.
// nouveaute : distance au plus proche exemple (0 = déjà vu).
const float DOUCEUR_CONDUITE = 1.0f;
const float DOUCEUR_BANC = 0.0001f;
uint8_t ia_voisins(const Ia& a, const float x[IA_ENTREES], float douceur, float* confiance, float* nouveaute);
