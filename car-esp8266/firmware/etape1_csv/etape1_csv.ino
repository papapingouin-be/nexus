// Étape 1 : lecture des 2 photorésistances (méthode RC) et log CSV.
// Moteurs à l'arrêt. Non compilé ni testé sur matériel à ce stade.
//
// Sortie série 115200 bauds :
//   t_ms,lum_gauche,lum_droite,commande_direction,commande_traction
// lum_* = temps de charge en µs : plus haut = plus sombre.

// Broches (étiquettes D1 mini -> GPIO)
const uint8_t PIN_LDR_GAUCHE = 4;   // D2 / GPIO4
const uint8_t PIN_LDR_DROITE = 5;   // D1 / GPIO5

// Sorties moteurs : à LOW (freinage) tant que l'étape 1 n'est pas dépassée
const uint8_t PIN_MOT_TRAC_A = 12;  // D6 / GPIO12
const uint8_t PIN_MOT_TRAC_B = 13;  // D7 / GPIO13
const uint8_t PIN_MOT_DIR_A  = 14;  // D5 / GPIO14
const uint8_t PIN_MOT_DIR_B  = 16;  // D0 / GPIO16

const uint8_t MOTOR_PINS[] = {PIN_MOT_TRAC_A, PIN_MOT_TRAC_B, PIN_MOT_DIR_A, PIN_MOT_DIR_B};

const uint32_t PERIODE_MS = 50;
const uint32_t TIMEOUT_US = 100000;  // 100 ms : borne haute si très sombre
const uint32_t DECHARGE_US = 1000;   // 1 ms de décharge

// Mesure le temps de recharge du condensateur via la LDR, en µs
uint32_t mesureRC(uint8_t pin) {
  pinMode(pin, OUTPUT);
  digitalWrite(pin, LOW);           // décharge
  delayMicroseconds(DECHARGE_US);
  pinMode(pin, INPUT);              // recharge via la LDR
  uint32_t t0 = micros();
  while (digitalRead(pin) == LOW) {
    if (micros() - t0 > TIMEOUT_US) {
      return TIMEOUT_US;
    }
  }
  return micros() - t0;
}

void setup() {
  Serial.begin(115200);
  for (uint8_t i = 0; i < sizeof(MOTOR_PINS); i++) {
    pinMode(MOTOR_PINS[i], OUTPUT);
    digitalWrite(MOTOR_PINS[i], LOW);
  }
  Serial.println("t_ms,lum_gauche,lum_droite,commande_direction,commande_traction");
}

void loop() {
  static uint32_t prochain = 0;
  uint32_t maintenant = millis();
  if (maintenant < prochain) {
    return;
  }
  prochain = maintenant + PERIODE_MS;

  uint32_t tg = mesureRC(PIN_LDR_GAUCHE);
  uint32_t td = mesureRC(PIN_LDR_DROITE);

  // Commandes non utilisées à cette étape : 0
  Serial.printf("%lu,%lu,%lu,%d,%d\n", maintenant, tg, td, 0, 0);
}
