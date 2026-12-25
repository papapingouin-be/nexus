// État du robot et cycle de 50 ms : capteurs, cerveau, moteurs, exemples, banc, acquisition.
#pragma once
#include "commun.h"
#include "ia.h"
#include "politique.h"
#include "programme.h"
#include "sequence.h"
#include "signal_a0.h"
#include "stockage.h"

const uint16_t CYCLE_MS = 50;             // cadence de RobotLab
const uint16_t MANUEL_MS = 600;           // sans nouvelle commande de la page, la conduite à la main s'arrête
const uint16_t CONTACT_MS = 5000;         // sans contact avec le conducteur, le cerveau s'arrête
const uint16_t SORTIE_MS_MAX = 10000;     // banc : durée maximale d'une sortie
const float NOUVEAUTE_MAX = 0.06f;        // plus proches voisins : au-delà, situation jamais vue

enum Cerveau : uint8_t { C_MANUEL, C_BLOCS, C_SEQUENCE, C_RESEAU, C_VOISINS, C_APPRIS, NB_CERVEAUX };
extern const char* const NOM_CERVEAU[NB_CERVEAUX];
Cerveau cerveau_depuis_nom(const char* nom);  // NB_CERVEAUX si inconnu

struct Echantillon {
  uint32_t t;
  uint16_t us[2];       // temps de charge des LDR
  uint8_t lum[2];       // luminosité, %
  int8_t m1, m2;        // commande appliquée, %
  uint8_t action;       // action choisie par un réseau ou les exemples, 255 sinon
  uint8_t confiance;    // %
  uint8_t cerveau;      // qui conduisait à ce cycle
  uint8_t vitesse;      // % de la vitesse maximale (capteur de roue)
};
const uint16_t HISTOIRE = 256;            // 12,8 s
const uint16_t A0_HISTOIRE = 512;

struct Robot {
  uint32_t revision;                      // change dès que la page doit relire l'état
  // Voiture
  Cerveau cerveau;
  Cerveau sousCerveau;                    // cerveau appelé par une séquence
  Commande manuelle;
  uint32_t manuelJusqua;
  bool manuelActif;
  bool montrer;                           // garder les situations conduites à la main comme exemples
  bool aide;                              // les plus proches voisins ne reconnaissent pas la situation
  uint32_t contact;                       // dernier signe du conducteur
  float lum[2];
  float trace;                            // côté où la ligne a été vue en dernier : 0 gauche, 1 droite
  float vitesse;                          // 0 à 1
  float nouveaute;
  uint32_t calculUs;                      // durée mesurée de la dernière décision
  char message[96];                       // pourquoi le robot s'est arrêté
  bool etalonne;                          // balayage en cours
  // Banc
  bool normalActif;
  uint8_t montrerClasse;                  // IA_AUCUNE : pas de démonstration en cours
  uint8_t montrerReste;                   // fenêtres encore à garder
  Mesure mesure;
  float traits[SIG_TRAITS];
  float score;
  float ecarts[SIG_TRAITS];
  uint8_t classe;
  float confiance;
  uint32_t fenetres;                      // fenêtres analysées
  uint32_t retards;                       // échantillons pris avec plus d'une période de retard
  uint8_t sorties[4];
  // Acquisition
  bool acqActive;
  uint32_t acqLignes;
};

extern Robot robot;
extern Programme programme;
extern Politique politique;
extern Ia ia;
extern Lecon lecon;
extern Normal normal;
extern Pas pasSequence[SEQ_MAX_PAS];
extern uint16_t nbPas;
extern Execution execution;

extern Echantillon histoire[HISTOIRE];
extern uint32_t histoireN;                // numéro du prochain échantillon
extern uint16_t a0Histoire[A0_HISTOIRE];
extern uint32_t a0N;

void robot_preparer();                    // après config_charger() et fichiers_ouvrir()
void robot_tic();                         // à appeler souvent, y compris pendant l'envoi d'une page
void robot_fond();                        // travaux longs : entraînement, fichiers (depuis loop() seulement)

void robot_message(const char* m);
void robot_config_modifiee();             // garde les réglages dès que la voiture est à l'arrêt
void robot_arreter(const char* pourquoi); // tout arrêter ; pourquoi peut être nul
bool robot_conduire(Commande c);
// Renvoie nul si le cerveau est lancé, sinon la raison du refus.
const char* robot_lancer(Cerveau c);
void robot_montrer(bool actif);
void robot_changer_profil(Profil p);

// Le robot est promené au-dessus de la ligne entre début et fin. fin() : false si le contraste manque.
void etalonnage_debut();
bool etalonnage_fin();

const char* banc_sortie(uint8_t n, uint8_t puissance, uint32_t ms);
void banc_frequence(uint16_t fe);

const char* acquisition_demarrer(uint32_t periode);
void acquisition_arreter();
extern const char* const CHEMIN_ACQ;
