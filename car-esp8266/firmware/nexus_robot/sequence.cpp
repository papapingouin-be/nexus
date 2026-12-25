#include "sequence.h"
#include <stdio.h>
#include <string.h>

static const char* const NOMS[] = {
  "avancer", "reculer", "gauche", "droite", "centrer", "freiner", "stop", "attendre",
  "blocs", "reseau", "voisins", "appris"
};

Geste geste_depuis_nom(const char* nom) {
  for (uint8_t i = 0; i < G_INCONNU; i++) {
    if (!strcmp(nom, NOMS[i])) return (Geste)i;
  }
  return G_INCONNU;
}

bool geste_est_cerveau(Geste g) {
  return g >= G_BLOCS && g < G_INCONNU;
}

void geste_appliquer(const Pas& p, Commande& c) {
  switch (p.geste) {
    case G_AVANCER: c.m1 = (int8_t)p.puissance; break;
    case G_RECULER: c.m1 = (int8_t)-(int)p.puissance; break;
    case G_GAUCHE: c.m2 = (int8_t)-(int)p.puissance; break;
    case G_DROITE: c.m2 = (int8_t)p.puissance; break;
    case G_CENTRER: c.m2 = 0; break;
    case G_FREINER: c.m1 = 0; break;
    case G_STOP: c.m1 = 0; c.m2 = 0; break;
    default: break;
  }
}

// ---------- Lecture ----------

struct LecteurSeq {
  const char* p;
  Pas* pas;
  uint16_t max;
  uint16_t n;
  char* msg;
  size_t msgLen;
  unsigned ligne;
};

struct Ligne {
  char mot[16];
  uint8_t nb;       // nombre de valeurs lues (0 à 2)
  uint32_t val[2];
};

static void erreur(LecteurSeq& l, const char* txt) {
  snprintf(l.msg, l.msgLen, "ligne %u : %s", l.ligne, txt);
}

static bool blanc(char c) {
  return c == ' ' || c == '\t' || c == '\r';
}

// 1 : instruction lue, 0 : fin du texte, -1 : erreur.
static int lire_ligne(LecteurSeq& l, Ligne& r) {
  while (*l.p) {
    const char* c = l.p;
    while (*l.p && *l.p != '\n') l.p++;
    const char* fin = l.p;
    if (*l.p == '\n') l.p++;
    l.ligne++;

    while (c < fin && blanc(*c)) c++;
    if (c >= fin || *c == '#') continue;

    uint8_t k = 0;
    while (c < fin && !blanc(*c) && *c != '#') {
      if (k + 1 >= (uint8_t)sizeof r.mot) {
        erreur(l, "mot inconnu");
        return -1;
      }
      char x = *c++;
      r.mot[k++] = (x >= 'A' && x <= 'Z') ? (char)(x - 'A' + 'a') : x;
    }
    r.mot[k] = '\0';

    r.nb = 0;
    r.val[0] = r.val[1] = 0;
    while (true) {
      while (c < fin && blanc(*c)) c++;
      if (c >= fin || *c == '#') break;
      if (r.nb >= 2 || *c < '0' || *c > '9') {
        erreur(l, "nombre attendu");
        return -1;
      }
      uint8_t chiffres = 0;
      while (c < fin && *c >= '0' && *c <= '9') {
        if (++chiffres > 6) {
          erreur(l, "nombre trop grand");
          return -1;
        }
        r.val[r.nb] = r.val[r.nb] * 10 + (uint32_t)(*c++ - '0');
      }
      r.nb++;
    }
    return 1;
  }
  return 0;
}

static bool lire_suite(LecteurSeq& l, uint8_t profondeur) {
  Ligne r;
  while (true) {
    int etat = lire_ligne(l, r);
    if (etat < 0) return false;
    if (etat == 0) {
      if (profondeur > 0) {
        erreur(l, "repeter sans fin");
        return false;
      }
      return true;
    }
    if (!strcmp(r.mot, "fin")) {
      if (profondeur == 0) {
        erreur(l, "fin sans repeter");
        return false;
      }
      return true;
    }
    if (!strcmp(r.mot, "repeter")) {
      if (r.nb != 1 || r.val[0] < 1 || r.val[0] > 50) {
        erreur(l, "repeter attend un nombre de 1 a 50");
        return false;
      }
      if (profondeur >= 3) {
        erreur(l, "plus de 3 repetitions imbriquees");
        return false;
      }
      uint32_t fois = r.val[0];
      uint16_t debut = l.n;
      if (!lire_suite(l, profondeur + 1)) return false;
      uint16_t taille = l.n - debut;
      for (uint32_t i = 1; i < fois; i++) {
        if ((uint32_t)l.n + taille > l.max) {
          erreur(l, "sequence trop longue");
          return false;
        }
        memcpy(l.pas + l.n, l.pas + debut, taille * sizeof(Pas));
        l.n += taille;
      }
      continue;
    }
    Geste g = geste_depuis_nom(r.mot);
    if (g == G_INCONNU) {
      erreur(l, "mot inconnu");
      return false;
    }
    if (r.val[0] > SEQ_MS_MAX) {
      erreur(l, "60 secondes au plus par pas");
      return false;
    }
    if (r.nb == 2 && (g > G_DROITE || r.val[1] < 1 || r.val[1] > 100)) {
      erreur(l, "puissance de 1 a 100, pour un mouvement");
      return false;
    }
    if (l.n >= l.max) {
      erreur(l, "sequence trop longue");
      return false;
    }
    Pas& p = l.pas[l.n++];
    p.geste = g;
    p.ms = (uint16_t)r.val[0];
    p.puissance = r.nb == 2 ? (uint8_t)r.val[1] : 100;
  }
}

int sequence_lire(const char* texte, Pas* pas, uint16_t max, char* msg, size_t msgLen) {
  if (msg && msgLen) msg[0] = '\0';
  LecteurSeq l = {texte, pas, max, 0, msg, msgLen, 0};
  return lire_suite(l, 0) ? l.n : -1;
}

// ---------- Exécution ----------

void execution_demarrer(Execution& e, const Pas* pas, uint16_t n, uint32_t maintenant) {
  e.pas = pas;
  e.n = n;
  e.i = 0;
  e.debut = maintenant;
  e.actif = n > 0;
}

ExecEtat execution_avancer(Execution& e, uint32_t maintenant) {
  if (!e.actif) return EXEC_RIEN;
  uint16_t ms = e.pas[e.i].ms;
  if (maintenant - e.debut < ms) return EXEC_RIEN;
  // Le pas suivant part de la fin théorique du précédent : la durée totale reste exacte.
  e.debut += ms;
  if (++e.i >= e.n) {
    e.actif = false;
    return EXEC_FIN;
  }
  return EXEC_NOUVEAU_PAS;
}

void execution_arreter(Execution& e) {
  e.actif = false;
}
