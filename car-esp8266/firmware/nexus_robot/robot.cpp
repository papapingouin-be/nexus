#include "robot.h"
#include <LittleFS.h>
#include "materiel.h"

Robot robot;
Programme programme;
Politique politique;
Ia ia;
Lecon lecon;
Normal normal;
Pas pasSequence[SEQ_MAX_PAS];
uint16_t nbPas = 0;
Execution execution;

Echantillon histoire[HISTOIRE];
uint32_t histoireN = 0;
uint16_t a0Histoire[A0_HISTOIRE];
uint32_t a0N = 0;

const char* const NOM_CERVEAU[NB_CERVEAUX] = {"manuel", "blocs", "sequence", "reseau", "voisins", "appris"};
const char* const CHEMIN_ACQ = "/acquisition.csv";

static const float VITESSE_DEFAUT = 0.22f;  // m/s, vitesse maximale de RobotLab
static const uint32_t PLACE_MINI = 65536;   // octets laissés libres par l'acquisition

static Memoire memoire;
static Balayage balayage;
static uint32_t prochainCycle;
static bool ldrLancee;
static uint32_t prochainA0Us;
static uint32_t finSortie[4];
static uint8_t cycleExemple;
static bool leconModifiee;
static bool configModifiee;

// Capteur de roue : front montant de A0 avec seuil adapté aux extrêmes vus.
static uint16_t roueBas = 1023, roueHaut = 0;
static bool roueHautVu;
static uint32_t dernierRepere;

// Acquisition : une ligne attend ici que loop() l'écrive.
static uint32_t acqDebut, acqProchaine;
static String acqAttente;
static uint32_t acqEcrite;

Cerveau cerveau_depuis_nom(const char* nom) {
  for (uint8_t i = 0; i < NB_CERVEAUX; i++) {
    if (!strcmp(nom, NOM_CERVEAU[i])) return (Cerveau)i;
  }
  return NB_CERVEAUX;
}

void robot_message(const char* m) {
  strncpy(robot.message, m, sizeof robot.message - 1);
  robot.message[sizeof robot.message - 1] = '\0';
  robot.revision++;
}

void robot_config_modifiee() {
  configModifiee = true;
  robot.revision++;
}

void robot_arreter(const char* pourquoi) {
  execution_arreter(execution);
  robot.cerveau = C_MANUEL;
  robot.sousCerveau = C_MANUEL;
  robot.manuelActif = false;
  robot.manuelle = {0, 0};
  robot.aide = false;
  for (uint8_t i = 0; i < 4; i++) robot.sorties[i] = 0;
  moteurs_ecrire({0, 0}, cfg.inverse);
  robot_message(pourquoi ? pourquoi : "");
}

bool robot_conduire(Commande c) {
  if (cfg.profil != PR_VOITURE) return false;
  robot.manuelle = c;
  robot.manuelActif = true;
  robot.manuelJusqua = millis() + MANUEL_MS;
  return true;
}

static const char* cerveau_pret(Cerveau c) {
  switch (c) {
    case C_BLOCS:
      return programme.charge ? nullptr : "Aucun programme par blocs dans le robot.";
    case C_SEQUENCE:
      return nbPas ? nullptr : "Aucune séquence dans le robot.";
    case C_RESEAU:
      if (!politique.chargee) return "Aucun réseau dans le robot.";
      if (politique.mode == 3 && !cfg.capteurRoue)
        return "Ce réseau lit la vitesse de roue : le capteur de roue n'est pas activé.";
      return nullptr;
    case C_VOISINS:
      return ia.n >= IA_EXEMPLES_MIN ? nullptr : "Il faut au moins 10 exemples.";
    case C_APPRIS:
      return ia.entraine && !ia.enCours ? nullptr : "Le petit réseau n'est pas encore entraîné.";
    default:
      return "Cerveau inconnu.";
  }
}

static Cerveau cerveau_du_geste(Geste g) {
  switch (g) {
    case G_BLOCS: return C_BLOCS;
    case G_RESEAU: return C_RESEAU;
    case G_VOISINS: return C_VOISINS;
    case G_APPRIS: return C_APPRIS;
    default: return C_MANUEL;
  }
}

static Commande commandeSequence;

static void appliquer_pas() {
  const Pas& p = execution.pas[execution.i];
  if (geste_est_cerveau(p.geste)) {
    robot.sousCerveau = cerveau_du_geste(p.geste);
    memoire_vider(memoire);
  } else {
    robot.sousCerveau = C_MANUEL;
    geste_appliquer(p, commandeSequence);
  }
}

const char* robot_lancer(Cerveau c) {
  if (cfg.profil != PR_VOITURE) return "Le robot n'est pas en profil voiture.";
  if (robot.etalonne) return "Étalonnage en cours.";
  const char* refus = cerveau_pret(c);
  if (refus) return refus;
  if (c == C_SEQUENCE) {
    for (uint16_t i = 0; i < nbPas; i++) {
      if (geste_est_cerveau(pasSequence[i].geste) && (refus = cerveau_pret(cerveau_du_geste(pasSequence[i].geste))))
        return refus;
    }
  }
  robot_arreter(nullptr);
  memoire_vider(memoire);
  robot.trace = 0.5f;
  robot.contact = millis();
  robot.cerveau = c;
  if (c == C_SEQUENCE) {
    commandeSequence = {0, 0};
    execution_demarrer(execution, pasSequence, nbPas, millis());
    appliquer_pas();
  }
  return nullptr;
}

void robot_montrer(bool actif) {
  if (robot.montrer && !actif) leconModifiee = true;
  robot.montrer = actif;
  robot.revision++;
}

// ---------- Voiture ----------

static void suivre_trace() {
  float noir = robot.lum[1] - robot.lum[0];  // > 0 : la LDR gauche est la plus sombre
  if (noir > 0.25f) robot.trace = 0.0f;
  else if (noir < -0.25f) robot.trace = 1.0f;
  else robot.trace += (0.5f - robot.trace) * 0.02f;
}

static void entrees_ia(float x[IA_ENTREES]) {
  x[0] = robot.lum[0];
  x[1] = robot.lum[1];
  x[2] = robot.trace;
  x[3] = 0.5f;
}

static Commande decider(Cerveau c, uint8_t& action, float& confiance) {
  float x[IA_ENTREES];
  uint8_t puissance = 100;
  switch (c) {
    case C_BLOCS:
      return programme_executer(programme, robot.lum[0] * 100.0f, robot.lum[1] * 100.0f, robot.vitesse * 100.0f);
    case C_RESEAU:
      action = politique_choisir(politique, memoire, robot.lum[0], robot.lum[1], robot.vitesse, &confiance);
      break;
    case C_VOISINS: {
      entrees_ia(x);
      action = ia_voisins(ia, x, DOUCEUR_CONDUITE, &confiance, &robot.nouveaute);
      puissance = (uint8_t)borne(lecon.puissance, 0.0f, 100.0f);
      bool aide = action == IA_AUCUNE || robot.nouveaute > NOUVEAUTE_MAX;
      if (aide != robot.aide) {
        robot.aide = aide;
        robot.revision++;
      }
      if (aide) {
        action = IA_AUCUNE;
        return {0, 0};
      }
      break;
    }
    case C_APPRIS:
      entrees_ia(x);
      action = ia_reseau(ia, x, &confiance);
      puissance = (uint8_t)borne(lecon.puissance, 0.0f, 100.0f);
      break;
    default:
      return {0, 0};
  }
  if (action >= NB_ACTIONS) return {0, 0};
  Commande k = commande_de_action(action, puissance);
  // Prudence : sous 60 % de confiance, la propulsion baisse jusqu'à la moitié.
  if (cfg.prudence && confiance < 0.6f) k.m1 = pourcent(k.m1 * borne(0.5f + confiance * 0.5f / 0.6f, 0.5f, 1.0f));
  return k;
}

static void apprendre_conduite() {
  // Une situation sur deux cycles suffit. L'arrêt n'est pas une façon de conduire.
  if (++cycleExemple < 2) return;
  cycleExemple = 0;
  if (robot.manuelle.m1 > -20 && robot.manuelle.m1 < 20) return;
  float x[IA_ENTREES];
  entrees_ia(x);
  bool etait = ia.entraine;
  if (ia_montrer(ia, x, action_de_commande(robot.manuelle))) {
    float p = robot.manuelle.m1 < 0 ? -robot.manuelle.m1 : robot.manuelle.m1;
    if (lecon.nbPuissance < 500) lecon.nbPuissance++;
    lecon.puissance += (p - lecon.puissance) / lecon.nbPuissance;
    if (etait != ia.entraine || ia.n % 10 == 0 || ia.n == IA_EXEMPLES_MIN) robot.revision++;
  }
}

static void cycle_voiture(uint32_t maintenant) {
  uint32_t debut = micros();
  uint8_t action = IA_AUCUNE;
  float confiance = 0.0f;
  Commande c = {0, 0};
  uint8_t qui = C_MANUEL;

  if (robot.manuelActif && (int32_t)(maintenant - robot.manuelJusqua) >= 0) {
    robot.manuelActif = false;
    robot.manuelle = {0, 0};
    memoire_vider(memoire);
  }
  if (robot.cerveau != C_MANUEL && maintenant - robot.contact > CONTACT_MS) {
    robot_arreter("Arrêt : plus de contact avec la page du conducteur.");
  }

  if (robot.cerveau == C_SEQUENCE) {
    // Les pas de durée nulle s'enchaînent dans le même cycle.
    ExecEtat e;
    while ((e = execution_avancer(execution, maintenant)) == EXEC_NOUVEAU_PAS) appliquer_pas();
    if (e == EXEC_FIN || !execution.actif) robot_arreter("Séquence terminée.");
  }

  if (robot.manuelActif) {
    // La main passe devant le cerveau, qui reprend dès qu'elle lâche.
    c = robot.manuelle;
    if (robot.montrer || (robot.aide && robot.cerveau == C_VOISINS)) apprendre_conduite();
  } else if (robot.cerveau == C_SEQUENCE && robot.sousCerveau == C_MANUEL) {
    c = commandeSequence;
    qui = C_SEQUENCE;
  } else if (robot.cerveau != C_MANUEL) {
    qui = robot.cerveau == C_SEQUENCE ? robot.sousCerveau : robot.cerveau;
    c = decider((Cerveau)qui, action, confiance);
    robot.calculUs = micros() - debut;
  }
  memoire_pousser(memoire, robot.lum[0], robot.lum[1], robot.vitesse, c);

  c.m1 = (int8_t)(c.m1 * (int)cfg.puissanceMax / 100);
  c.m2 = (int8_t)(c.m2 * (int)cfg.directionMax / 100);
  moteurs_ecrire(c, cfg.inverse);

  Echantillon& e = histoire[(histoireN - 1) % HISTOIRE];  // rempli par cycle()
  e.m1 = c.m1;
  e.m2 = c.m2;
  e.action = action;
  e.confiance = (uint8_t)(confiance * 100.0f + 0.5f);
  e.cerveau = qui;
}

static void lire_roue(uint32_t maintenant) {
  uint16_t v = a0_brut();
  if (v < roueBas) roueBas = v;
  if (v > roueHaut) roueHaut = v;
  uint16_t ecart = roueHaut > roueBas ? roueHaut - roueBas : 0;
  if (ecart < 60) return;
  if (!roueHautVu && v > roueBas + ecart * 2 / 3) {
    roueHautVu = true;
    float metres = 3.14159f * cfg.diametreRoue / 1000.0f / (cfg.reperes ? cfg.reperes : 1);
    uint32_t duree = maintenant - dernierRepere;
    dernierRepere = maintenant;
    float maxi = politique.chargee && politique.vitesseMax > 0.01f ? politique.vitesseMax : VITESSE_DEFAUT;
    if (duree) robot.vitesse = borne(metres * 1000.0f / duree / maxi, 0.0f, 1.0f);
  } else if (roueHautVu && v < roueBas + ecart / 3) {
    roueHautVu = false;
  }
  if (maintenant - dernierRepere > 500) robot.vitesse = 0.0f;
}

// ---------- Banc ----------

const char* banc_sortie(uint8_t n, uint8_t puissance, uint32_t ms) {
  if (cfg.profil != PR_BANC) return "Le robot n'est pas en profil banc.";
  if (n >= NB_SORTIES) return "Sortie inconnue.";
  // Deux moitiés d'un même pont en même temps : arrêt libre du moteur, sans intérêt ici.
  if (puissance && robot.sorties[n ^ 1]) return "L'autre moitié de ce pont est active.";
  if (ms == 0 || ms > SORTIE_MS_MAX) ms = SORTIE_MS_MAX;
  robot.sorties[n] = puissance > 100 ? 100 : puissance;
  finSortie[n] = millis() + ms;
  sortie_ecrire(n, robot.sorties[n]);
  return nullptr;
}

void banc_frequence(uint16_t fe) {
  cfg.fe = fe < 20 ? 20 : (fe > A0_FE_MAX ? A0_FE_MAX : fe);
  normal_vider(normal);  // les grandeurs dépendent de la cadence
  robot.normalActif = false;
  robot_config_modifiee();
}

static void analyser() {
  static uint16_t fenetre[RAFALE];
  for (uint16_t i = 0; i < RAFALE; i++) fenetre[i] = a0Histoire[(a0N - RAFALE + i) % A0_HISTOIRE];
  rafale_mesurer(fenetre, A0_PLEINE_ECHELLE, cfg.fe, robot.mesure);
  mesure_traits(robot.mesure, A0_PLEINE_ECHELLE, cfg.fe, robot.traits);
  robot.fenetres++;
  if (robot.normalActif) {
    normal_apprendre(normal, robot.traits);
    if (normal.n == NORMAL_MIN) robot.revision++;
  }
  robot.score = normal_pret(normal) ? normal_score(normal, robot.traits, robot.ecarts) : 0.0f;
  if (robot.montrerReste) {
    ia_montrer(ia, robot.traits, robot.montrerClasse);
    if (--robot.montrerReste == 0) {
      robot.montrerClasse = IA_AUCUNE;
      leconModifiee = true;
      robot.revision++;
    }
  }
  uint32_t debut = micros();
  if (ia.entraine && !ia.enCours) robot.classe = ia_reseau(ia, robot.traits, &robot.confiance);
  else if (ia.n) robot.classe = ia_voisins(ia, robot.traits, DOUCEUR_BANC, &robot.confiance, &robot.nouveaute);
  else robot.classe = IA_AUCUNE;
  robot.calculUs = micros() - debut;
}

// ---------- Cycle ----------

static void cycle(uint32_t maintenant) {
  uint16_t us[2];
  ldr_lire(us[0], us[1]);
  for (uint8_t v = 0; v < 2; v++) robot.lum[v] = luminosite(cfg.etal, v, us[v]);
  suivre_trace();
  if (robot.etalonne) balayage_ajouter(balayage, us[0], us[1]);

  Echantillon& e = histoire[histoireN % HISTOIRE];
  memset(&e, 0, sizeof e);
  e.t = maintenant;
  e.us[0] = us[0];
  e.us[1] = us[1];
  e.lum[0] = (uint8_t)(robot.lum[0] * 100.0f + 0.5f);
  e.lum[1] = (uint8_t)(robot.lum[1] * 100.0f + 0.5f);
  e.action = IA_AUCUNE;
  e.vitesse = (uint8_t)(robot.vitesse * 100.0f + 0.5f);
  histoireN++;

  if (cfg.profil == PR_VOITURE) cycle_voiture(maintenant);
  if (robot.acqActive && (int32_t)(maintenant - acqProchaine) >= 0) {
    acqProchaine += cfg.periodeAcq;
    char ligne[72];
    snprintf(ligne, sizeof ligne, "%lu,%u,%u,%d,%d,%lu\n", (unsigned long)(maintenant - acqDebut),
             (unsigned)us[0], (unsigned)us[1], (int)e.m2, (int)e.m1,
             (unsigned long)(a0_brut() * (uint32_t)A0_PLEINE_ECHELLE / 1023));
    acqAttente += ligne;
    robot.acqLignes++;
  }
}

void robot_tic() {
  uint32_t maintenant = millis();
  if (!ldrLancee && (int32_t)(maintenant - prochainCycle) >= 0) {
    prochainCycle += CYCLE_MS;
    // Après un long blocage, repartir de maintenant plutôt que rattraper les cycles perdus.
    if ((int32_t)(maintenant - prochainCycle) >= 0) prochainCycle = maintenant + CYCLE_MS;
    ldr_lancer();
    ldrLancee = true;
  }
  // La décision suit dès que les deux LDR ont répondu : une lumière vieille d'un seul cycle
  // suffit à faire perdre la ligne au réseau PPO.
  if (ldrLancee && ldr_pretes()) {
    ldrLancee = false;
    cycle(maintenant);
  }

  if (cfg.profil == PR_BANC) {
    for (uint8_t i = 0; i < NB_SORTIES; i++) {
      if (robot.sorties[i] && (int32_t)(maintenant - finSortie[i]) >= 0) {
        robot.sorties[i] = 0;
        sortie_ecrire(i, 0);
      }
    }
  }

  bool roue = cfg.profil == PR_VOITURE && cfg.capteurRoue;
  if (roue || cfg.profil == PR_BANC) {
    uint32_t periode = 1000000UL / (roue ? A0_FE_MAX : cfg.fe);
    uint32_t us = micros();
    if ((int32_t)(us - prochainA0Us) >= 0) {
      if (us - prochainA0Us > periode) {
        robot.retards++;
        prochainA0Us = us;
      }
      prochainA0Us += periode;
      if (roue) {
        lire_roue(maintenant);
      } else {
        a0Histoire[a0N % A0_HISTOIRE] = a0_brut();
        a0N++;
        if (a0N >= RAFALE && a0N % (RAFALE / 2) == 0) analyser();
      }
    }
  }
}

// ---------- Acquisition ----------

static bool place_libre() {
  FSInfo info;
  return LittleFS.info(info) && info.totalBytes - info.usedBytes > PLACE_MINI;
}

const char* acquisition_demarrer(uint32_t periode) {
  if (cfg.profil != PR_ACQUISITION) return "Le robot n'est pas en profil acquisition.";
  if (!place_libre()) return "Mémoire pleine : télécharger puis effacer la série.";
  if (periode < CYCLE_MS) periode = CYCLE_MS;
  if (periode > 3600000UL) periode = 3600000UL;
  File f = LittleFS.open(CHEMIN_ACQ, "w");
  if (!f) return "La mémoire de fichiers ne répond pas.";
  f.print("t_ms,lum_gauche,lum_droite,commande_direction,commande_traction,a0_mv\n");
  f.close();
  cfg.periodeAcq = periode;
  robot_config_modifiee();
  acqAttente = "";
  acqAttente.reserve(1200);
  robot.acqLignes = 0;
  acqDebut = acqProchaine = millis();
  acqEcrite = acqDebut;
  robot.acqActive = true;
  robot_message("");
  return nullptr;
}

static void acquisition_ecrire() {
  if (!acqAttente.length()) return;
  // Les lignes qui arrivent pendant l'écriture vont dans la chaîne suivante.
  String bloc = acqAttente;
  acqAttente = "";
  File f = LittleFS.open(CHEMIN_ACQ, "a");
  size_t n = f ? f.write((const uint8_t*)bloc.c_str(), bloc.length()) : 0;
  if (f) f.close();
  bool complet = n == bloc.length();
  acqEcrite = millis();
  if (!complet || !place_libre()) {
    robot.acqActive = false;
    robot_message("Acquisition arrêtée : mémoire pleine.");
  }
}

void acquisition_arreter() {
  if (!robot.acqActive) return;
  robot.acqActive = false;
  acquisition_ecrire();
  robot.revision++;
}

// ---------- Travaux de fond ----------

void robot_fond() {
  if (ia.enCours) {
    if (ia_avancer(ia, 2)) {
      leconModifiee = true;
      robot.revision++;
    }
  }
  // La mémoire flash bloque quelques dizaines de millisecondes : jamais pendant que la voiture roule.
  bool roule = robot.manuelActif || robot.cerveau != C_MANUEL;
  if (leconModifiee && !roule && !ia.enCours) {
    leconModifiee = false;
    lecon_garder((Profil)cfg.profil, ia, lecon);
  }
  if (configModifiee && !roule) {
    configModifiee = false;
    config_garder();
  }
  if (robot.acqActive && (acqAttente.length() > 1000 || millis() - acqEcrite > 5000)) acquisition_ecrire();
}

void robot_changer_profil(Profil p) {
  acquisition_arreter();
  if (ia.enCours) ia.enCours = false;
  if (leconModifiee) lecon_garder((Profil)cfg.profil, ia, lecon);
  leconModifiee = false;
  robot_arreter(nullptr);
  robot.montrer = false;
  robot.montrerReste = 0;
  robot.montrerClasse = IA_AUCUNE;
  robot.etalonne = false;
  cfg.profil = p;
  config_garder();
  lecon_charger(p, ia, lecon);
  robot.revision++;
}

void robot_preparer() {
  robot.classe = robot.montrerClasse = IA_AUCUNE;
  robot.trace = 0.5f;
  robot.lum[0] = robot.lum[1] = LUM_CLAIR;
  memoire_vider(memoire);
  normal_vider(normal);
  lecon_charger((Profil)cfg.profil, ia, lecon);
  prochainCycle = millis() + CYCLE_MS;
  prochainA0Us = micros();
}

// ---------- Étalonnage ----------

void etalonnage_debut() {
  robot_arreter(nullptr);
  balayage_commencer(balayage);
  robot.etalonne = true;
  robot.revision++;
}

bool etalonnage_fin() {
  if (!robot.etalonne) return false;
  robot.etalonne = false;
  bool ok = balayage_terminer(balayage, cfg.etal);
  robot_config_modifiee();
  return ok;
}
