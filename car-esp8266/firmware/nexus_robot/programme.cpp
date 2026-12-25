#include "programme.h"
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

// Code interne, en notation préfixée. Les blocs sont précédés de leur longueur (2 octets).
enum Code : uint8_t {
  C_FIN, C_MOTEURS, C_STOP, C_SI,
  E_NOMBRE, E_GAUCHE, E_DROITE, E_VITESSE, E_VRAI, E_FAUX, E_NON,
  E_OP  // suivi des opérateurs, dans l'ordre de OPERATEURS
};
static const char* const OPERATEURS[] = {"<", "<=", ">", ">=", "=", "!=", "et", "ou", "+", "-", "*", "/", "^"};
enum Op : uint8_t { LT, LTE, GT, GTE, EQ, NEQ, ET, OU, PLUS, MOINS, FOIS, DIVISE, PUISSANCE, NB_OP };

// ---------- Lecture ----------

struct LecteurProg {
  const char* p;
  char mot[24];
  Programme* prog;
  const char* erreur;
};

static bool ajouter(LecteurProg& l, uint8_t o) {
  if (l.prog->taille >= PROG_CODE_MAX) {
    l.erreur = "programme trop long pour l'ESP";
    return false;
  }
  l.prog->code[l.prog->taille++] = o;
  return true;
}

static bool mot_suivant(LecteurProg& l) {
  while (*l.p == ' ' || *l.p == '\t' || *l.p == '\r' || *l.p == '\n') l.p++;
  if (!*l.p) {
    l.erreur = "programme incomplet";
    return false;
  }
  uint8_t k = 0;
  while (*l.p && *l.p != ' ' && *l.p != '\t' && *l.p != '\r' && *l.p != '\n') {
    if (k + 1 >= (uint8_t)sizeof l.mot) {
      l.erreur = "mot trop long";
      return false;
    }
    l.mot[k++] = *l.p++;
  }
  l.mot[k] = '\0';
  return true;
}

static bool lire_expression(LecteurProg& l, uint8_t profondeur) {
  if (profondeur > PROG_PROFONDEUR_MAX) {
    l.erreur = "calcul trop imbrique";
    return false;
  }
  if (!mot_suivant(l)) return false;
  if (!strcmp(l.mot, "g")) return ajouter(l, E_GAUCHE);
  if (!strcmp(l.mot, "d")) return ajouter(l, E_DROITE);
  if (!strcmp(l.mot, "v")) return ajouter(l, E_VITESSE);
  if (!strcmp(l.mot, "vrai")) return ajouter(l, E_VRAI);
  if (!strcmp(l.mot, "faux")) return ajouter(l, E_FAUX);
  if (!strcmp(l.mot, "non")) return ajouter(l, E_NON) && lire_expression(l, profondeur + 1);
  for (uint8_t i = 0; i < NB_OP; i++) {
    if (!strcmp(l.mot, OPERATEURS[i])) {
      return ajouter(l, E_OP + i) && lire_expression(l, profondeur + 1) && lire_expression(l, profondeur + 1);
    }
  }
  char* fin = nullptr;
  float v = (float)strtod(l.mot, &fin);
  if (fin == l.mot || *fin || !isfinite(v)) {
    l.erreur = "mot inconnu dans un calcul";
    return false;
  }
  uint8_t o[4];
  memcpy(o, &v, 4);
  return ajouter(l, E_NOMBRE) && ajouter(l, o[0]) && ajouter(l, o[1]) && ajouter(l, o[2]) && ajouter(l, o[3]);
}

// Lit "( ... )" et écrit : longueur sur 2 octets, instructions, C_FIN.
static bool lire_bloc(LecteurProg& l, uint8_t profondeur) {
  if (profondeur > PROG_PROFONDEUR_MAX) {
    l.erreur = "blocs trop imbriques";
    return false;
  }
  if (!mot_suivant(l)) return false;
  if (strcmp(l.mot, "(")) {
    l.erreur = "parenthese ouvrante attendue";
    return false;
  }
  uint16_t place = l.prog->taille;
  if (!ajouter(l, 0) || !ajouter(l, 0)) return false;
  while (true) {
    if (!mot_suivant(l)) return false;
    if (!strcmp(l.mot, ")")) break;
    if (!strcmp(l.mot, "m")) {
      if (!ajouter(l, C_MOTEURS) || !lire_expression(l, 0) || !lire_expression(l, 0)) return false;
    } else if (!strcmp(l.mot, "stop")) {
      if (!ajouter(l, C_STOP)) return false;
    } else if (!strcmp(l.mot, "si")) {
      if (!mot_suivant(l)) return false;
      int n = atoi(l.mot);
      if (n < 1 || n > 32) {
        l.erreur = "nombre de conditions invalide";
        return false;
      }
      if (!ajouter(l, C_SI) || !ajouter(l, (uint8_t)n)) return false;
      for (int i = 0; i < n; i++) {
        if (!lire_expression(l, 0) || !lire_bloc(l, profondeur + 1)) return false;
      }
      if (!lire_bloc(l, profondeur + 1)) return false;  // sinon
    } else {
      l.erreur = "instruction inconnue";
      return false;
    }
  }
  if (!ajouter(l, C_FIN)) return false;
  uint16_t longueur = (uint16_t)(l.prog->taille - place - 2);
  l.prog->code[place] = (uint8_t)(longueur & 0xFF);
  l.prog->code[place + 1] = (uint8_t)(longueur >> 8);
  return true;
}

bool programme_lire(const char* texte, Programme& p, char* msg, size_t msgLen) {
  LecteurProg l;
  memset(&l, 0, sizeof l);
  l.p = texte;
  Programme* neuf = (Programme*)calloc(1, sizeof(Programme));
  if (!neuf) {
    snprintf(msg, msgLen, "memoire insuffisante");
    return false;
  }
  l.prog = neuf;

  bool ok = mot_suivant(l) && !strcmp(l.mot, "NX-BLOCS") && mot_suivant(l) && !strcmp(l.mot, "1");
  if (!ok) l.erreur = "en-tete NX-BLOCS 1 attendu";
  ok = ok && lire_bloc(l, 0);
  if (ok) {
    while (*l.p == ' ' || *l.p == '\t' || *l.p == '\r' || *l.p == '\n') l.p++;
    if (*l.p) {
      ok = false;
      l.erreur = "texte en trop apres le programme";
    }
  }
  if (ok) {
    neuf->charge = true;
    p = *neuf;
    if (msg && msgLen) msg[0] = '\0';
  } else {
    snprintf(msg, msgLen, "%s", l.erreur ? l.erreur : "programme illisible");
  }
  free(neuf);
  return ok;
}

// ---------- Exécution ----------

struct Valeur {
  float v;
  bool logique;
};

struct Machine {
  const uint8_t* c;
  float g, d, vit;
  float m1, m2;
};

static Valeur nombre(float v) {
  Valeur r = {v, false};
  return r;
}

static Valeur logique(bool b) {
  Valeur r = {b ? 1.0f : 0.0f, true};
  return r;
}

// Comme en JavaScript : 0 et NaN valent faux.
static bool vrai(const Valeur& x) {
  return x.v == x.v && x.v != 0.0f;
}

static Valeur evaluer(Machine& m) {
  uint8_t o = *m.c++;
  switch (o) {
    case E_NOMBRE: {
      float v;
      memcpy(&v, m.c, 4);
      m.c += 4;
      return nombre(v);
    }
    case E_GAUCHE: return nombre(m.g);
    case E_DROITE: return nombre(m.d);
    case E_VITESSE: return nombre(m.vit);
    case E_VRAI: return logique(true);
    case E_FAUX: return logique(false);
    case E_NON: return logique(!vrai(evaluer(m)));
    default: break;
  }
  Valeur a = evaluer(m);
  Valeur b = evaluer(m);
  switch (o - E_OP) {
    case LT: return logique(a.v < b.v);
    case LTE: return logique(a.v <= b.v);
    case GT: return logique(a.v > b.v);
    case GTE: return logique(a.v >= b.v);
    case EQ: return logique(a.logique == b.logique && a.v == b.v);
    case NEQ: return logique(!(a.logique == b.logique && a.v == b.v));
    case ET: return vrai(a) ? b : a;
    case OU: return vrai(a) ? a : b;
    case PLUS: return nombre(a.v + b.v);
    case MOINS: return nombre(a.v - b.v);
    case FOIS: return nombre(a.v * b.v);
    case DIVISE: return nombre(vrai(b) ? a.v / b.v : 0.0f);
    case PUISSANCE: return nombre(powf(a.v, b.v));
    default: return nombre(0.0f);
  }
}

static uint16_t longueur_bloc(const uint8_t* c) {
  return (uint16_t)(c[0] | (c[1] << 8));
}

static void executer_bloc(Machine& m) {
  const uint8_t* apres = m.c + 2 + longueur_bloc(m.c);
  m.c += 2;
  while (true) {
    uint8_t o = *m.c++;
    if (o == C_MOTEURS) {
      m.m1 = evaluer(m).v;
      m.m2 = evaluer(m).v;
    } else if (o == C_STOP) {
      m.m1 = m.m2 = 0.0f;
    } else if (o == C_SI) {
      uint8_t n = *m.c++;
      bool fait = false;
      for (uint8_t i = 0; i < n; i++) {
        bool ok = vrai(evaluer(m));
        if (ok && !fait) {
          executer_bloc(m);
          fait = true;
        } else {
          m.c += 2 + longueur_bloc(m.c);
        }
      }
      if (!fait) executer_bloc(m);
      else m.c += 2 + longueur_bloc(m.c);
    } else {
      break;  // C_FIN
    }
  }
  m.c = apres;
}

Commande programme_executer(const Programme& p, float gauche, float droite, float vitesse) {
  Commande r = {0, 0};
  if (!p.charge) return r;
  Machine m = {p.code, gauche, droite, vitesse, 0.0f, 0.0f};
  executer_bloc(m);
  r.m1 = isfinite(m.m1) ? pourcent(m.m1) : 0;
  r.m2 = isfinite(m.m2) ? pourcent(m.m2) : 0;
  return r;
}
