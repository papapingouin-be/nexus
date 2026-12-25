// NEXUS robot : firmware ESP8266, version 2.
// Voiture à deux LDR, banc de mesure et acquisition, pilotés par une page servie par la carte.
// Trajet d'une mesure : materiel -> robot (cycle de 50 ms) -> api -> page.
//
// Réglages de l'IDE Arduino : carte "LOLIN(WEMOS) D1 R2 & mini" ou "NodeMCU 1.0",
// Flash Size "4MB (FS:2MB OTA:~1019KB)". Moniteur série : 115200 bauds.

#include <Schedule.h>
#include "api.h"
#include "liaison.h"
#include "materiel.h"
#include "robot.h"
#include "stockage.h"

static const uint32_t REINIT_MS = 5000;

void setup() {
  materiel_preparer();
  Serial.begin(115200);
  config_charger();
  if (!fichiers_ouvrir()) Serial.println("Memoire de fichiers absente : choisir une taille avec FS dans l'IDE");
  robot_preparer();
  api_identite();
  liaison_preparer();
  api_preparer();

  Serial.printf("\nNEXUS robot %s\n", nomReseau);
  Serial.printf("Code eleve : %s   Code professeur : %s\n", codeEleve, codeProf);
  Serial.println("Page : http://192.168.4.1/ sur le Wi-Fi du robot");

  // Le cycle continue pendant qu'une page part vers un téléphone.
  schedule_recurrent_function_us([]() { robot_tic(); return true; }, 1000);
}

static void suivre_reinit() {
  static uint32_t debut = 0;
  if (!broche_reinit_a_la_masse()) {
    debut = 0;
  } else if (!debut) {
    debut = millis() | 1;
  } else if (millis() - debut > REINIT_MS) {
    robot_arreter(nullptr);
    tout_effacer();
    ESP.restart();
  }
}

void loop() {
  robot_tic();
  api_suivre();
  liaison_suivre();
  robot_fond();
  suivre_reinit();
  // LED : allumée quand un cerveau conduit, clignotante pendant une connexion au Wi-Fi.
  led_ecrire(liaison.lien == L_ESSAI ? (millis() / 250) % 2 : robot.cerveau != C_MANUEL);
}
