#include "codebloc.h"
#include <stdio.h>
#include <string.h>

Action action_depuis_nom(const char* nom) {
  if (!strcmp(nom, "avancer")) return A_AVANCER;
  if (!strcmp(nom, "reculer")) return A_RECULER;
  if (!strcmp(nom, "gauche")) return A_GAUCHE;
  if (!strcmp(nom, "droite")) return A_DROITE;
  if (!strcmp(nom, "freiner")) return A_FREINER;
  if (!strcmp(nom, "centrer")) return A_CENTRER;
  if (!strcmp(nom, "stop")) return A_STOP;
  if (!strcmp(nom, "attendre")) return A_ATTENDRE;
  if (!strcmp(nom, "auto")) return A_AUTO;
  return A_AUCUNE;
}

void action_appliquer(Action a, int8_t& traction, int8_t& direction) {
  switch (a) {
    case A_AVANCER: traction = 1; break;
    case A_RECULER: traction = -1; break;
    case A_FREINER: traction = 0; break;
    case A_GAUCHE: direction = -1; break;
    case A_DROITE: direction = 1; break;
    case A_CENTRER: direction = 0; break;
    case A_STOP: traction = 0; direction = 0; break;
    default: break;
  }
}

// ---------- Lecture du texte ----------

struct Lecteur {
  const char* p;
  Pas* out;
  uint16_t max;
  uint16_t n;
  char* msg;
  size_t msgLen;
  uint16_t ligne;
};

static void erreur(Lecteur& l, const char* txt) {
  snprintf(l.msg, l.msgLen, "ligne %u : %s", (unsigned)l.ligne, txt);
}

static bool blanc(char c) {
  return c == ' ' || c == '\t' || c == '\r';
}

// Lit l'instruction suivante. Renvoie 1 (instruction), 0 (fin du texte), -1 (erreur).
static int lire(Lecteur& l, char mot[16], bool& aVal, uint32_t& val) {
  while (*l.p) {
    const char* debut = l.p;
    while (*l.p && *l.p != '\n') l.p++;
    const char* fin = l.p;
    if (*l.p == '\n') l.p++;
    l.ligne++;

    const char* c = debut;
    while (c < fin && blanc(*c)) c++;
    if (c >= fin || *c == '#') continue;

    uint8_t k = 0;
    while (c < fin && !blanc(*c) && *c != '#') {
      if (k >= 15) {
        erreur(l, "mot trop long");
        return -1;
      }
      char x = *c++;
      if (x >= 'A' && x <= 'Z') x = (char)(x - 'A' + 'a');
      mot[k++] = x;
    }
    mot[k] = '\0';

    while (c < fin && blanc(*c)) c++;
    aVal = false;
    val = 0;
    if (c < fin && *c >= '0' && *c <= '9') {
      uint8_t chiffres = 0;
      while (c < fin && *c >= '0' && *c <= '9') {
        val = val * 10 + (uint32_t)(*c - '0');
        if (++chiffres > 6) {
          erreur(l, "nombre trop grand");
          return -1;
        }
        c++;
      }
      aVal = true;
    }
    while (c < fin && blanc(*c)) c++;
    if (c < fin && *c != '#') {
      erreur(l, "trop d'arguments");
      return -1;
    }
    return 1;
  }
  return 0;
}

static bool bloc(Lecteur& l, int profondeur) {
  char mot[16];
  bool aVal;
  uint32_t val;
  while (true) {
    int r = lire(l, mot, aVal, val);
    if (r < 0) return false;
    if (r == 0) {
      if (profondeur > 0) {
        erreur(l, "repeter sans fin");
        return false;
      }
      return true;
    }
    if (!strcmp(mot, "fin")) {
      if (profondeur == 0) {
        erreur(l, "fin sans repeter");
        return false;
      }
      return true;
    }
    if (!strcmp(mot, "repeter")) {
      if (!aVal || val < 1 || val > 50) {
        erreur(l, "repeter attend un nombre de 1 a 50");
        return false;
      }
      if (profondeur >= 3) {
        erreur(l, "repeter imbrique plus de 3 niveaux");
        return false;
      }
      uint16_t debut = l.n;
      if (!bloc(l, profondeur + 1)) return false;
      uint16_t taille = l.n - debut;
      for (uint32_t k = 1; k < val; k++) {
        if (l.n + taille > l.max) {
          erreur(l, "programme trop long");
          return false;
        }
        memcpy(l.out + l.n, l.out + debut, taille * sizeof(Pas));
        l.n += taille;
      }
      continue;
    }
    Action a = action_depuis_nom(mot);
    if (a == A_AUCUNE) {
      erreur(l, "instruction inconnue");
      return false;
    }
    if (aVal && val > CB_MS_MAX) {
      erreur(l, "duree trop longue (60 s maximum)");
      return false;
    }
    if (l.n >= l.max) {
      erreur(l, "programme trop long");
      return false;
    }
    l.out[l.n].action = a;
    l.out[l.n].ms = aVal ? (uint16_t)val : 0;
    l.n++;
  }
}

int cb_parse(const char* texte, Pas* out, uint16_t max, char* msg, size_t msgLen) {
  if (msg && msgLen) msg[0] = '\0';
  Lecteur l{texte, out, max, 0, msg, msgLen, 0};
  if (!bloc(l, 0)) return -1;
  return l.n;
}

// ---------- Exécution ----------

void exec_demarrer(Execution& e, const Pas* pas, uint16_t n, uint32_t now) {
  e.pas = pas;
  e.n = n;
  e.i = 0;
  e.actif = n > 0;
  e.fin = (n > 0) ? now + pas[0].ms : 0;
}

ExecEtat exec_tick(Execution& e, uint32_t now) {
  if (!e.actif) return EXEC_RIEN;
  if ((int32_t)(now - e.fin) < 0) return EXEC_RIEN;
  e.i++;
  if (e.i >= e.n) {
    e.actif = false;
    return EXEC_FIN;
  }
  e.fin = now + e.pas[e.i].ms;
  return EXEC_NOUVEAU_PAS;
}

void exec_arreter(Execution& e) {
  e.actif = false;
}
