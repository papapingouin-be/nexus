#include "api.h"
#include <ESP8266WebServer.h>
#include <ESP8266WiFi.h>
#include <LittleFS.h>
#include "json.h"
#include "liaison.h"
#include "materiel.h"
#include "page.h"
#include "ppo_livre.h"
#include "robot.h"

static const uint32_t VOLANT_MS = 10000;    // le volant se libère sans nouvelles de son conducteur
static const uint32_t PRESENCE_MS = 15000;
static const size_t TEXTE_MAX = 9000;
static const uint8_t PRESENTS_MAX = 8;

static const char F_RESEAU[] = "/reseau.txt";
static const char F_BLOCS[] = "/blocs.txt";        // texte compact exécuté par le robot
static const char F_BLOCS_SRC[] = "/blocs.json";   // blocs tels que la page les affiche
static const char F_SEQUENCE[] = "/sequence.txt";

char codeEleve[CODE_LONGUEUR + 1];
char codeProf[CODE_LONGUEUR + 1];

static ESP8266WebServer serveur(80);
static char tampon[4096];

struct Present {
  uint32_t id;
  uint32_t vu;
  uint8_t role;
  char nom[17];
};
static Present presents[PRESENTS_MAX];
static uint32_t volantId = 0;               // 0 : libre

// ---------- Réponses ----------

static void envoyer(int statut, const Json& j) {
  serveur.sendHeader("Cache-Control", "no-store");
  serveur.send(statut, "application/json", j.texte());
}

static void refuser(int statut, const char* raison) {
  Json j(tampon, sizeof tampon);
  j.ajouter("{\"erreur\":");
  j.chaine(raison);
  j.ajouter("}");
  envoyer(statut, j);
}

static void accepter() {
  serveur.sendHeader("Cache-Control", "no-store");
  serveur.send(200, "application/json", "{\"ok\":true}");
}

static void repondre(const char* refus) {
  if (refus) refuser(409, refus);
  else accepter();
}

// ---------- Qui parle ----------

// 0 : visiteur, 1 : élève, 2 : professeur.
static uint8_t role() {
  String c = serveur.arg("c");
  if (code_egal(c.c_str(), codeProf)) return 2;
  if (code_egal(c.c_str(), codeEleve)) return 1;
  return 0;
}

static uint32_t identifiant() {
  return strtoul(serveur.arg("i").c_str(), nullptr, 16);
}

static Present* present(uint32_t id) {
  for (Present& p : presents) {
    if (p.id == id && id) return &p;
  }
  return nullptr;
}

static void noter_presence(uint8_t r) {
  uint32_t id = identifiant();
  if (!id || !r) return;
  uint32_t t = millis();
  Present* p = present(id);
  if (!p) {
    // Prend une place libre, sinon celle du plus ancien.
    p = &presents[0];
    for (Present& q : presents) {
      if (!q.id) { p = &q; break; }
      if (t - q.vu > t - p->vu) p = &q;
    }
    if (p->id == volantId) volantId = 0;
    p->id = id;
  }
  p->vu = t;
  p->role = r;
  strncpy(p->nom, serveur.arg("nom").c_str(), sizeof p->nom - 1);
  p->nom[sizeof p->nom - 1] = '\0';
  if (id == volantId) robot.contact = t;
}

static void liberer_absents() {
  uint32_t t = millis();
  for (Present& p : presents) {
    if (!p.id) continue;
    if (p.id == volantId && t - p.vu > VOLANT_MS) volantId = 0;
    if (t - p.vu > PRESENCE_MS) p.id = 0;
  }
}

static bool exiger(uint8_t mini) {
  uint8_t r = role();
  if (r >= mini) {
    noter_presence(r);
    return true;
  }
  refuser(403, mini == 2 ? "Réservé au professeur." : "Code non reconnu.");
  return false;
}

// Droit de faire bouger le robot ou de changer ce qu'il contient.
static bool exiger_volant() {
  if (!exiger(1)) return false;
  uint8_t r = role();
  if (r < 2 && cfg.verrou) {
    refuser(423, "Le professeur a bloqué les commandes.");
    return false;
  }
  liberer_absents();
  uint32_t id = identifiant();
  if (volantId && volantId != id) {
    Present* p = present(volantId);
    char m[64];
    snprintf(m, sizeof m, "%s tient le volant.", p && p->nom[0] ? p->nom : "Un autre appareil");
    refuser(423, m);
    return false;
  }
  if (id) volantId = id;
  robot.contact = millis();
  return true;
}

// ---------- État complet ----------

static void ecrire_ia(Json& j) {
  j.ajouter("{\"n\":%u,\"max\":%u,\"min\":%u,\"vus\":%lu,\"entraine\":%s,\"cours\":%s,\"justesse\":%u,\"test\":%d,"
            "\"puissance\":%d,\"montrer\":%s,\"classes\":[",
            (unsigned)ia.n, (unsigned)IA_EXEMPLES_MAX, (unsigned)IA_EXEMPLES_MIN, (unsigned long)ia.vus,
            ia.entraine ? "true" : "false", ia.enCours ? "true" : "false", (unsigned)ia.justesse,
            ia.justesseTest == 255 ? -1 : (int)ia.justesseTest, (int)lecon.puissance,
            robot.montrer ? "true" : "false");
  for (uint8_t k = 0; k < IA_CLASSES; k++) {
    j.ajouter("%s{\"n\":%u,\"nom\":", k ? "," : "", (unsigned)ia.parClasse[k]);
    j.chaine(lecon.noms[k]);
    j.ajouter("}");
  }
  j.ajouter("]}");
}

static void etat() {
  uint8_t r = role();
  noter_presence(r);
  bool premiere = !cfg.codesNotes;
  Json j(tampon, sizeof tampon);
  j.ajouter("{\"rev\":%lu,\"version\":2,\"nom\":", (unsigned long)robot.revision);
  j.chaine(nomReseau);
  j.ajouter(",\"role\":%u,\"premiere\":%s,", (unsigned)r, premiere ? "true" : "false");
  if (premiere || r == 2) j.ajouter("\"codeEleve\":\"%s\",\"codeProf\":\"%s\",", codeEleve, codeProf);
  j.ajouter("\"wifi\":{\"lien\":%u,\"ap\":%s,\"ip\":\"%s\",\"local\":\"%s\",\"apProtege\":%s,\"ssid\":",
            (unsigned)liaison.lien, liaison.apOuvert ? "true" : "false", liaison.adresse, liaison.local,
            cfg.passeAp[0] ? "true" : "false");
  j.chaine(r ? cfg.ssid : "");
  j.ajouter(",\"erreur\":");
  j.chaine(liaison.erreur);
  j.ajouter("},\"cfg\":{\"profil\":%u,\"inverse\":%u,\"puissance\":%u,\"direction\":%u,\"verrou\":%u,\"prudence\":%u,"
            "\"roue\":%u,\"reperes\":%u,\"diametre\":%u,\"fe\":%u,\"periode\":%lu,\"seuil\":%u,\"consigne\":",
            (unsigned)cfg.profil, (unsigned)cfg.inverse, (unsigned)cfg.puissanceMax, (unsigned)cfg.directionMax,
            (unsigned)cfg.verrou, (unsigned)cfg.prudence, (unsigned)cfg.capteurRoue, (unsigned)cfg.reperes,
            (unsigned)cfg.diametreRoue, (unsigned)cfg.fe, (unsigned long)cfg.periodeAcq, (unsigned)cfg.seuil);
  j.chaine(cfg.consigne);
  j.ajouter("},\"etal\":{\"fait\":%s,\"cours\":%s,\"clair\":[%.0f,%.0f],\"sombre\":[%.0f,%.0f]}",
            cfg.etal.fait ? "true" : "false", robot.etalonne ? "true" : "false", (double)cfg.etal.clair[0],
            (double)cfg.etal.clair[1], (double)cfg.etal.sombre[0], (double)cfg.etal.sombre[1]);
  j.ajouter(",\"blocs\":%u,\"pas\":%u,\"reseau\":", programme.charge ? (unsigned)programme.taille : 0u, (unsigned)nbPas);
  if (politique.chargee) {
    j.ajouter("{\"mode\":%u,\"historique\":%u,\"entrees\":%u,\"caches\":%u,\"poids\":%u,\"nom\":", (unsigned)politique.mode,
              (unsigned)politique.historique, (unsigned)politique.entrees, (unsigned)politique.caches,
              (unsigned)politique.nbPoids);
    j.chaine(politique.nom);
    j.ajouter("}");
  } else {
    j.ajouter("null");
  }
  j.ajouter(",\"ia\":");
  ecrire_ia(j);
  FSInfo fs;
  bool fsOk = LittleFS.info(fs);
  j.ajouter(",\"normal\":{\"n\":%u,\"min\":%u,\"cours\":%s},\"acq\":{\"cours\":%s,\"lignes\":%lu,\"libre\":%lu,\"serie\":%s},\"message\":",
            (unsigned)normal.n, (unsigned)NORMAL_MIN, robot.normalActif ? "true" : "false",
            robot.acqActive ? "true" : "false", (unsigned long)robot.acqLignes,
            fsOk ? (unsigned long)(fs.totalBytes - fs.usedBytes) : 0ul, LittleFS.exists(CHEMIN_ACQ) ? "true" : "false");
  j.chaine(robot.message);
  j.ajouter(",\"tas\":%lu}", (unsigned long)ESP.getFreeHeap());
  envoyer(j.complet() ? 200 : 500, j);
}

// ---------- Flux : ce qui a changé depuis le dernier appel ----------

static void flux() {
  uint8_t r = role();
  noter_presence(r);
  liberer_absents();
  uint32_t t = millis();
  Json j(tampon, sizeof tampon);
  j.ajouter("{\"t\":%lu,\"rev\":%lu,\"n\":%lu,\"c\":%u,\"sc\":%u,\"pas\":%d,\"aide\":%u,\"nv\":%.2f,\"tr\":%.2f,\"us\":%lu,\"q\":%lu,",
            (unsigned long)t, (unsigned long)robot.revision, (unsigned long)histoireN, (unsigned)robot.cerveau,
            (unsigned)robot.sousCerveau, execution.actif ? (int)execution.i : -1, robot.aide ? 1u : 0u,
            (double)robot.nouveaute, (double)robot.trace, (unsigned long)robot.calculUs,
            (unsigned long)robot.acqLignes);
  j.ajouter("\"ia\":[%u,%u,%u,%u],\"volant\":", (unsigned)ia.n, ia.enCours ? 1u : 0u, (unsigned)ia.epoque, (unsigned)ia.epoques);
  Present* v = present(volantId);
  if (volantId && v) {
    j.ajouter("{\"moi\":%s,\"nom\":", volantId == identifiant() ? "true" : "false");
    j.chaine(v->nom);
    j.ajouter("}");
  } else {
    j.ajouter("null");
  }
  if (r == 2) {
    j.ajouter(",\"presents\":[");
    bool premier = true;
    for (Present& p : presents) {
      if (!p.id) continue;
      j.ajouter("%s{\"id\":\"%lx\",\"role\":%u,\"volant\":%s,\"nom\":", premier ? "" : ",", (unsigned long)p.id,
                (unsigned)p.role, p.id == volantId ? "true" : "false");
      j.chaine(p.nom);
      j.ajouter("}");
      premier = false;
    }
    j.ajouter("]");
  }
  if (cfg.profil == PR_BANC) {
    const Mesure& m = robot.mesure;
    j.ajouter(",\"b\":{\"f\":%lu,\"m\":[%.0f,%.1f,%.0f,%.2f,%.2f],\"s\":%.2f,\"e\":[%.1f,%.1f,%.1f,%.1f],\"nn\":%u,\"k\":%u,"
              "\"cf\":%.2f,\"r\":%u,\"o\":[%u,%u,%u,%u],\"ret\":%lu,\"n\":%lu,\"v\":[",
              (unsigned long)robot.fenetres, (double)m.moyenne, (double)m.efficace, (double)m.crete, (double)m.frequence,
              (double)m.facteur, (double)robot.score, (double)robot.ecarts[0], (double)robot.ecarts[1],
              (double)robot.ecarts[2], (double)robot.ecarts[3], (unsigned)normal.n, (unsigned)robot.classe,
              (double)robot.confiance, (unsigned)robot.montrerReste, (unsigned)robot.sorties[0],
              (unsigned)robot.sorties[1], (unsigned)robot.sorties[2], (unsigned)robot.sorties[3],
              (unsigned long)robot.retards, (unsigned long)a0N);
    uint32_t a = strtoul(serveur.arg("a").c_str(), nullptr, 10);
    if (a > a0N || a0N - a > 256) a = a0N > 256 ? a0N - 256 : 0;
    for (uint32_t i = a; i < a0N; i++) j.ajouter(i > a ? ",%u" : "%u", (unsigned)a0Histoire[i % A0_HISTOIRE]);
    j.ajouter("]}");
  }
  // Échantillons : [t, µs gauche, µs droite, % gauche, % droite, m1, m2, action, confiance, cerveau, vitesse]
  uint32_t depuis = strtoul(serveur.arg("depuis").c_str(), nullptr, 10);
  const uint32_t lot = 40;
  if (depuis > histoireN || histoireN - depuis > lot) depuis = histoireN > lot ? histoireN - lot : 0;
  j.ajouter(",\"e\":[");
  for (uint32_t i = depuis; i < histoireN && j.reste() > 80; i++) {
    const Echantillon& e = histoire[i % HISTOIRE];
    j.ajouter("%s[%lu,%u,%u,%u,%u,%d,%d,%u,%u,%u,%u]", i > depuis ? "," : "", (unsigned long)e.t, (unsigned)e.us[0],
              (unsigned)e.us[1], (unsigned)e.lum[0], (unsigned)e.lum[1], (int)e.m1, (int)e.m2, (unsigned)e.action,
              (unsigned)e.confiance, (unsigned)e.cerveau, (unsigned)e.vitesse);
  }
  j.ajouter("]}");
  envoyer(j.complet() ? 200 : 500, j);
}

// ---------- Envoi par morceaux ----------

static void morceau(Json& j, size_t place) {
  if (j.reste() > place) return;
  serveur.sendContent_P(j.texte(), j.taille());
  j = Json(tampon, sizeof tampon);
}

static void debut_flot(const char* type) {
  serveur.sendHeader("Cache-Control", "no-store");
  serveur.setContentLength(CONTENT_LENGTH_UNKNOWN);
  serveur.send(200, type, "");
}

static void fin_flot(Json& j) {
  if (j.taille()) serveur.sendContent_P(j.texte(), j.taille());
  serveur.sendContent("");
}

static void ecrire_poids(Json& j, const float* w, uint16_t n) {
  for (uint16_t i = 0; i < n; i++) {
    uint32_t bits;
    memcpy(&bits, &w[i], 4);
    j.ajouter("%08lx", (unsigned long)bits);
    morceau(j, 64);
  }
}

// Le réseau en place, dans le format qu'accepte /api/charger.
static void lire_reseau() {
  if (!politique.chargee) return refuser(404, "Aucun réseau dans le robot.");
  debut_flot("text/plain; charset=utf-8");
  Json j(tampon, sizeof tampon);
  j.ajouter("NX-POLITIQUE 2\n%u %u %u %u %.3f\n%s\n", (unsigned)politique.mode, (unsigned)politique.historique,
            (unsigned)politique.caches, (unsigned)politique.sorties, (double)politique.vitesseMax, politique.nom);
  ecrire_poids(j, politique.poids, politique.nbPoids);
  fin_flot(j);
}

// Exemples, petit réseau et courbe d'apprentissage.
static void lire_ia() {
  debut_flot("application/json");
  Json j(tampon, sizeof tampon);
  j.ajouter("{\"ex\":[");
  for (uint16_t i = 0; i < ia.n; i++) {
    const Exemple& e = ia.ex[i];
    j.ajouter("%s[%u,%u,%u,%u,%u]", i ? "," : "", (unsigned)(e.x[0] / 66), (unsigned)(e.x[1] / 66),
              (unsigned)(e.x[2] / 66), (unsigned)(e.x[3] / 66), (unsigned)e.classe);
    morceau(j, 64);
  }
  j.ajouter("],\"courbe\":[");
  for (uint16_t i = 0; i < ia.epoque && i < IA_COURBE; i++) {
    j.ajouter(i ? ",%u" : "%u", (unsigned)ia.courbe[i]);
    morceau(j, 64);
  }
  j.ajouter("],\"w\":\"");
  if (ia.entraine || ia.enCours) ecrire_poids(j, ia.poids, IA_POIDS);
  j.ajouter("\"}");
  fin_flot(j);
}

static void lire_fichier(const char* chemin, const char* type, const char* absent) {
  File f = LittleFS.open(chemin, "r");
  if (!f) return refuser(404, absent);
  serveur.sendHeader("Cache-Control", "no-store");
  serveur.streamFile(f, type);
  f.close();
}

static void lire_csv() {
  serveur.sendHeader("Content-Disposition", "attachment; filename=mesures.csv");
  debut_flot("text/csv");
  Json j(tampon, sizeof tampon);
  j.ajouter("t_ms,lum_gauche,lum_droite,commande_direction,commande_traction\n");
  uint32_t fin = histoireN;
  for (uint32_t i = fin > HISTOIRE ? fin - HISTOIRE : 0; i < fin; i++) {
    if (histoireN - i > HISTOIRE) continue;  // remplacé pendant l'envoi
    const Echantillon& e = histoire[i % HISTOIRE];
    j.ajouter("%lu,%u,%u,%d,%d\n", (unsigned long)e.t, (unsigned)e.us[0], (unsigned)e.us[1], (int)e.m2, (int)e.m1);
    morceau(j, 64);
  }
  fin_flot(j);
}

// ---------- Conduite ----------

static void commande() {
  if (!exiger_volant()) return;
  Commande c = {pourcent(serveur.arg("m1").toFloat()), pourcent(serveur.arg("m2").toFloat())};
  if (!robot_conduire(c)) return refuser(409, "Le robot n'est pas en profil voiture.");
  accepter();
}

static void cerveau() {
  if (!exiger_volant()) return;
  Cerveau c = cerveau_depuis_nom(serveur.arg("quoi").c_str());
  if (c == C_MANUEL) {
    robot_arreter(nullptr);
    return accepter();
  }
  repondre(robot_lancer(c));
}

static void volant() {
  if (!exiger(1)) return;
  liberer_absents();
  uint32_t id = identifiant();
  if (serveur.arg("faire") == "lacher") {
    if (volantId == id) {
      robot_arreter(nullptr);
      volantId = 0;
    }
    return accepter();
  }
  if (role() == 2) {
    // Le professeur prend le volant ou le donne à un élève présent.
    uint32_t a = serveur.hasArg("a") ? strtoul(serveur.arg("a").c_str(), nullptr, 16) : id;
    if (a && !present(a)) return refuser(404, "Cet appareil n'est plus là.");
    if (volantId != a) robot_arreter(nullptr);
    volantId = a;
    return accepter();
  }
  if (exiger_volant()) accepter();
}

// ---------- Cerveaux reçus de la page ----------

// Le texte compact précède la source affichée par la page, séparés par une ligne "---".
static const char SEPARATEUR[] = "\n---\n";

static const char* charger(const String& quoi, const String& texte, bool garder) {
  static char m[100];
  m[0] = '\0';
  if (quoi == "reseau") {
    if (!politique_lire(texte.c_str(), politique, m, sizeof m)) return m;
    if (garder && !texte_garder(F_RESEAU, texte)) return "Réseau en place, mais la mémoire de fichiers ne répond pas.";
  } else if (quoi == "blocs") {
    int s = texte.indexOf(SEPARATEUR);
    String compact = s < 0 ? texte : texte.substring(0, s);
    if (!programme_lire(compact.c_str(), programme, m, sizeof m)) return m;
    if (garder && !(texte_garder(F_BLOCS, compact) &&
                    texte_garder(F_BLOCS_SRC, s < 0 ? String("null") : texte.substring(s + sizeof SEPARATEUR - 1))))
      return "Programme en place, mais la mémoire de fichiers ne répond pas.";
  } else if (quoi == "sequence") {
    static Pas essai[SEQ_MAX_PAS];
    int n = sequence_lire(texte.c_str(), essai, SEQ_MAX_PAS, m, sizeof m);
    if (n < 0) return m;
    memcpy(pasSequence, essai, (size_t)n * sizeof(Pas));
    nbPas = (uint16_t)n;
    if (garder && !texte_garder(F_SEQUENCE, texte)) return "Séquence en place, mais la mémoire de fichiers ne répond pas.";
  } else {
    return "Cerveau inconnu.";
  }
  return nullptr;
}

static void charger_livre() {
  charger("reseau", String(FPSTR(PPO_LIVRE)), false);
}

static void recevoir() {
  if (!exiger_volant()) return;
  const String& texte = serveur.arg("plain");
  if (texte.length() > TEXTE_MAX) return refuser(413, "Trop long pour la mémoire du robot.");
  // Un cerveau qui change pendant qu'il conduit serait imprévisible.
  robot_arreter(nullptr);
  if (serveur.arg("quoi") == "livre") {
    fichier_oublier(F_RESEAU);
    charger_livre();
    robot.revision++;
    return accepter();
  }
  const char* refus = charger(serveur.arg("quoi"), texte, true);
  robot.revision++;
  if (refus) refuser(400, refus);
  else accepter();
}

// ---------- Apprentissage ----------

static void apprentissage() {
  if (!exiger_volant()) return;
  String f = serveur.arg("faire");
  bool banc = cfg.profil == PR_BANC;
  if (f == "montrer") {
    if (ia.enCours) return refuser(409, "Entraînement en cours.");
    if (!banc) {
      robot_montrer(serveur.arg("on") == "1");
      return accepter();
    }
    uint8_t k = (uint8_t)serveur.arg("k").toInt();
    if (k >= IA_CLASSES) return refuser(400, "9 classes au plus.");
    strncpy(lecon.noms[k], serveur.arg("classe").c_str(), NOM_CLASSE - 1);
    lecon.noms[k][NOM_CLASSE - 1] = '\0';
    robot.montrerClasse = k;
    robot.montrerReste = 12;
    robot.revision++;
    return accepter();
  }
  if (f == "entrainer") {
    if (!ia_commencer(ia, 60)) return refuser(409, "Il faut au moins 10 exemples et 2 choix différents.");
    if (robot.cerveau == C_APPRIS) robot_arreter(nullptr);
    robot.revision++;
    return accepter();
  }
  if (f == "vider") {
    robot_arreter(nullptr);
    robot.montrer = false;
    robot.montrerReste = 0;
    robot.montrerClasse = IA_AUCUNE;
    ia_vider(ia);
    memset(&lecon, 0, sizeof lecon);
    lecon_oublier((Profil)cfg.profil);
    robot.revision++;
    return accepter();
  }
  if (f == "normal") {
    if (serveur.arg("on") == "1") normal_vider(normal);
    robot.normalActif = serveur.arg("on") == "1";
    robot.revision++;
    return accepter();
  }
  refuser(400, "Action inconnue.");
}

static void etalonner() {
  if (!exiger_volant()) return;
  if (serveur.arg("faire") == "debut") {
    etalonnage_debut();
    return accepter();
  }
  repondre(etalonnage_fin() ? nullptr : "Pas assez de contraste : passer les deux capteurs au-dessus de la ligne.");
}

static void sortie() {
  if (!exiger_volant()) return;
  int p = serveur.arg("p").toInt();
  repondre(banc_sortie((uint8_t)serveur.arg("n").toInt(), (uint8_t)(p < 0 ? 0 : (p > 100 ? 100 : p)),
                       (uint32_t)serveur.arg("ms").toInt()));
}

static void acquisition() {
  if (!exiger_volant()) return;
  String f = serveur.arg("faire");
  if (f == "demarrer") return repondre(acquisition_demarrer((uint32_t)serveur.arg("periode").toInt()));
  if (f == "arreter") {
    acquisition_arreter();
  } else if (f == "effacer") {
    acquisition_arreter();
    fichier_oublier(CHEMIN_ACQ);
    robot.acqLignes = 0;
    robot.revision++;
  } else {
    return refuser(400, "Action inconnue.");
  }
  accepter();
}

// ---------- Réglages ----------

static void copier(char* dest, size_t taille, const String& s) {
  strncpy(dest, s.c_str(), taille - 1);
  dest[taille - 1] = '\0';
}

static void reglage() {
  String cle = serveur.arg("cle"), v = serveur.arg("v");
  long n = v.toInt();
  uint8_t cent = (uint8_t)(n < 0 ? 0 : (n > 100 ? 100 : n));
  // Seul réglage ouvert à la première mise en route, quand personne ne connaît encore les codes.
  if (cle == "codesNotes") {
    if (cfg.codesNotes && !exiger(2)) return;
    cfg.codesNotes = v == "1";
    robot_config_modifiee();
    return accepter();
  }
  // Réglages d'expérience, ouverts aux élèves.
  if (cle == "prudence" || cle == "fe" || cle == "seuil") {
    if (!exiger_volant()) return;
    if (cle == "prudence") cfg.prudence = v == "1";
    else if (cle == "fe") banc_frequence((uint16_t)(n < 0 ? 0 : n));
    else cfg.seuil = (uint16_t)(n < 10 ? 10 : (n > 200 ? 200 : n));
    robot_config_modifiee();
    return accepter();
  }
  if (!exiger(2)) return;
  if (cle == "profil") {
    if (n < 0 || n >= NB_PROFILS) return refuser(400, "Profil inconnu.");
    robot_changer_profil((Profil)n);
    return accepter();
  }
  if (cle == "verrou") {
    cfg.verrou = v == "1";
    if (cfg.verrou) robot_arreter("Le professeur a bloqué les commandes.");
    else robot_message("");
  } else if (cle == "inverse") {
    robot_arreter(nullptr);
    cfg.inverse = (uint8_t)(n & 3);
  } else if (cle == "puissance") {
    cfg.puissanceMax = cent < 20 ? 20 : cent;
  } else if (cle == "direction") {
    cfg.directionMax = cent < 20 ? 20 : cent;
  } else if (cle == "roue") {
    cfg.capteurRoue = v == "1";
    robot.vitesse = 0.0f;
  } else if (cle == "reperes") {
    cfg.reperes = (uint8_t)(n < 1 ? 1 : (n > 60 ? 60 : n));
  } else if (cle == "diametre") {
    cfg.diametreRoue = (uint8_t)(n < 5 ? 5 : (n > 250 ? 250 : n));
  } else if (cle == "consigne") {
    copier(cfg.consigne, sizeof cfg.consigne, v);
  } else if (cle == "codeProf") {
    if (v.length() && !code_egal(v.c_str(), v.c_str())) return refuser(400, "6 caractères attendus.");
    if (code_egal(v.c_str(), codeEleve)) return refuser(400, "C'est déjà le code des élèves.");
    cfg.codeProf[0] = '\0';
    for (unsigned i = 0, k = 0; i < v.length() && k < CODE_LONGUEUR; i++) {
      if (v[i] == ' ' || v[i] == '-') continue;
      cfg.codeProf[k++] = (char)toupper(v[i]);
      cfg.codeProf[k] = '\0';
    }
    api_identite();
  } else if (cle == "passeAp") {
    if (v.length() && (v.length() < 8 || v.length() > 63)) return refuser(400, "Mot de passe de 8 à 63 caractères.");
    copier(cfg.passeAp, sizeof cfg.passeAp, v);
    if (liaison.lien == L_AP) liaison_point_acces();
  } else {
    return refuser(400, "Réglage inconnu.");
  }
  robot_config_modifiee();
  accepter();
}

// ---------- Wi-Fi ----------

static void balayer() {
  if (!exiger(2)) return;
  int n = WiFi.scanComplete();
  if (serveur.arg("lancer") == "1" && n != -1) {
    WiFi.scanDelete();
    WiFi.scanNetworks(true);
    n = -1;
  }
  Json j(tampon, sizeof tampon);
  j.ajouter("{\"fini\":%s,\"reseaux\":[", n >= 0 ? "true" : "false");
  for (int i = 0; i < n && j.reste() > 300; i++) {
    j.ajouter("%s{\"rssi\":%d,\"libre\":%s,\"nom\":", i ? "," : "", (int)WiFi.RSSI(i),
              WiFi.encryptionType(i) == ENC_TYPE_NONE ? "true" : "false");
    j.chaine(WiFi.SSID(i).c_str());
    j.ajouter("}");
  }
  j.ajouter("]}");
  envoyer(200, j);
}

static void wifi() {
  if (!exiger(2)) return;
  if (serveur.arg("mode") == "ap") {
    liaison_point_acces();
    return accepter();
  }
  String s = serveur.arg("ssid"), p = serveur.arg("passe");
  if (!s.length() || s.length() > 32) return refuser(400, "Nom de réseau de 1 à 32 caractères.");
  if (p.length() > 63) return refuser(400, "Mot de passe trop long.");
  robot_arreter(nullptr);
  accepter();
  liaison_essayer(s.c_str(), p.c_str());
}

// ---------- Page ----------

static void page() {
  if (serveur.header("If-None-Match") == PAGE_ETAG) {
    serveur.send(304, "text/html", "");
    return;
  }
  serveur.sendHeader("Content-Encoding", "gzip");
  serveur.sendHeader("Cache-Control", "no-cache");
  serveur.sendHeader("ETag", PAGE_ETAG);
  serveur.send_P(200, "text/html; charset=utf-8", (PGM_P)PAGE_GZ, PAGE_GZ_LEN);
}

static void introuvable() {
  if (serveur.uri().startsWith("/api/")) return refuser(404, "Route inconnue.");
  // Portail captif : le téléphone qui rejoint le Wi-Fi du robot ouvre la page de lui-même.
  char cible[40];
  snprintf(cible, sizeof cible, "http://%s/", WiFi.softAPIP().toString().c_str());
  if (!liaison.apOuvert) snprintf(cible, sizeof cible, "/");
  serveur.sendHeader("Location", cible);
  serveur.send(302, "text/plain", "");
}

void api_identite() {
  uint8_t mac[6];
  WiFi.macAddress(mac);
  nom_reseau_defaut(mac, nomReseau);
  code_derive(mac, "eleve", codeEleve);
  if (strlen(cfg.codeProf) == CODE_LONGUEUR) strcpy(codeProf, cfg.codeProf);
  else code_derive(mac, "prof", codeProf);
}

void api_preparer() {
  String s = texte_charger(F_RESEAU);
  if (!s.length() || charger("reseau", s, false)) charger_livre();
  s = texte_charger(F_BLOCS);
  if (s.length()) charger("blocs", s, false);
  s = texte_charger(F_SEQUENCE);
  if (s.length()) charger("sequence", s, false);

  serveur.on("/", HTTP_GET, page);
  serveur.on("/api/etat", HTTP_GET, etat);
  serveur.on("/api/flux", HTTP_GET, flux);
  serveur.on("/api/reseau", HTTP_GET, lire_reseau);
  serveur.on("/api/ia", HTTP_GET, lire_ia);
  serveur.on("/api/blocs", HTTP_GET, []() { lire_fichier(F_BLOCS_SRC, "application/json", "Aucun programme."); });
  serveur.on("/api/sequence", HTTP_GET, []() { lire_fichier(F_SEQUENCE, "text/plain; charset=utf-8", "Aucune séquence."); });
  serveur.on("/api/csv", HTTP_GET, lire_csv);
  serveur.on("/api/acquisition.csv", HTTP_GET, []() { lire_fichier(CHEMIN_ACQ, "text/csv", "Aucune série."); });

  serveur.on("/api/commande", HTTP_POST, commande);
  serveur.on("/api/cerveau", HTTP_POST, cerveau);
  serveur.on("/api/stop", HTTP_POST, []() {
    robot_arreter(nullptr);  // l'arrêt ne demande ni code ni volant
    accepter();
  });
  serveur.on("/api/volant", HTTP_POST, volant);
  serveur.on("/api/charger", HTTP_POST, recevoir);
  serveur.on("/api/ia", HTTP_POST, apprentissage);
  serveur.on("/api/etalonner", HTTP_POST, etalonner);
  serveur.on("/api/sortie", HTTP_POST, sortie);
  serveur.on("/api/acquisition", HTTP_POST, acquisition);
  serveur.on("/api/reglage", HTTP_POST, reglage);
  serveur.on("/api/scan", HTTP_GET, balayer);
  serveur.on("/api/wifi", HTTP_POST, wifi);
  serveur.onNotFound(introuvable);

  static const char* entetes[] = {"If-None-Match"};
  serveur.collectHeaders(entetes, 1);
  serveur.begin();
}

void api_suivre() {
  serveur.handleClient();
}
