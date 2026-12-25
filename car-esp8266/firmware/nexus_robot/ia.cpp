#include "ia.h"
#include <math.h>
#include <string.h>

// Réglages choisis en simulation, sur 16 façons de conduire et 10 départs jamais vus par situation.
static const float PAS_DEBUT = 0.03f;  // taux d'apprentissage, qui décroît jusqu'à PAS_FIN
static const float PAS_FIN = 0.0015f;
static const float INERTIE = 0.8f;
static const float DEJA_VU = 0.03f;    // distance sous laquelle un exemple n'apprend rien de nouveau

void ia_vider(Ia& a) {
  memset(&a, 0, sizeof a);
  a.justesseTest = 255;
}

static float distance2(const Exemple& e, const float x[IA_ENTREES]) {
  float s = 0.0f;
  for (uint8_t i = 0; i < IA_ENTREES; i++) {
    float d = e.x[i] * (1.0f / 65535.0f) - x[i];
    s += d * d;
  }
  return s;
}

bool ia_montrer(Ia& a, const float x[IA_ENTREES], uint8_t classe) {
  if (classe >= IA_CLASSES || a.enCours) return false;
  a.vus++;
  for (uint16_t i = 0; i < a.n; i++) {
    if (a.ex[i].classe == classe && distance2(a.ex[i], x) < DEJA_VU * DEJA_VU) return false;
  }
  Exemple& e = a.ex[a.tete];
  if (a.n == IA_EXEMPLES_MAX) a.parClasse[e.classe]--;
  else a.n++;
  for (uint8_t i = 0; i < IA_ENTREES; i++) {
    e.x[i] = (uint16_t)(borne(x[i], 0.0f, 1.0f) * 65535.0f + 0.5f);
  }
  e.classe = classe;
  a.parClasse[classe]++;
  a.tete = (uint16_t)((a.tete + 1) % IA_EXEMPLES_MAX);
  return true;
}

uint8_t ia_nb_classes(const Ia& a) {
  uint8_t nb = 0;
  for (uint8_t k = 0; k < IA_CLASSES; k++) {
    if (a.parClasse[k]) nb++;
  }
  return nb;
}

// ---------- Petit réseau ----------

static uint32_t hasard(uint32_t& g) {
  g ^= g << 13;
  g ^= g >> 17;
  g ^= g << 5;
  return g;
}

// Un exemple sur cinq sert uniquement à mesurer la justesse.
static bool tenu_a_l_ecart(uint16_t i) {
  return i % 5 == 4;
}

static void propager(const Ia& a, const float x[IA_ENTREES], float h[IA_CACHES], float p[IA_CLASSES]) {
  const float* w = a.poids;
  for (uint8_t j = 0; j < IA_CACHES; j++) {
    float s = *w++;
    for (uint8_t i = 0; i < IA_ENTREES; i++) s += *w++ * (2.0f * x[i] - 1.0f);
    h[j] = tanhf(s);
  }
  float haut = -1e30f;
  for (uint8_t k = 0; k < IA_CLASSES; k++) {
    float s = *w++;
    for (uint8_t j = 0; j < IA_CACHES; j++) s += *w++ * h[j];
    p[k] = s;
    // Une classe jamais montrée ne peut pas être choisie.
    if (a.parClasse[k] && s > haut) haut = s;
  }
  float somme = 0.0f;
  for (uint8_t k = 0; k < IA_CLASSES; k++) {
    p[k] = a.parClasse[k] ? expf(p[k] - haut) : 0.0f;
    somme += p[k];
  }
  for (uint8_t k = 0; k < IA_CLASSES; k++) p[k] /= somme;
}

static uint8_t meilleure(const float p[IA_CLASSES]) {
  uint8_t m = 0;
  for (uint8_t k = 1; k < IA_CLASSES; k++) {
    if (p[k] > p[m]) m = k;
  }
  return m;
}

static void entrees(const Exemple& e, float x[IA_ENTREES]) {
  for (uint8_t i = 0; i < IA_ENTREES; i++) x[i] = e.x[i] * (1.0f / 65535.0f);
}

bool ia_commencer(Ia& a, uint16_t epoques) {
  if (a.n < IA_EXEMPLES_MIN || ia_nb_classes(a) < 2) return false;
  a.graine = 2463534242u;
  for (uint16_t i = 0; i < IA_POIDS; i++) {
    a.poids[i] = ((float)(hasard(a.graine) % 2001) / 1000.0f - 1.0f) * 0.5f;
    a.elan[i] = 0.0f;
  }
  memset(a.courbe, 0, sizeof a.courbe);
  a.epoque = 0;
  a.epoques = epoques < IA_COURBE ? epoques : IA_COURBE;
  a.rang = 0;
  a.cumul = 0.0f;
  a.compte = 0;
  a.entraine = false;
  a.enCours = true;
  return true;
}

static void apprendre(Ia& a, const Exemple& e) {
  float x[IA_ENTREES], h[IA_CACHES], p[IA_CLASSES];
  entrees(e, x);
  propager(a, x, h, p);
  float juste = p[e.classe] > 1e-6f ? p[e.classe] : 1e-6f;
  a.cumul -= logf(juste);
  a.compte++;

  float pas = PAS_DEBUT + (PAS_FIN - PAS_DEBUT) * a.epoque / a.epoques;
  const uint16_t base = IA_CACHES * (IA_ENTREES + 1);
  float retour[IA_CACHES];
  memset(retour, 0, sizeof retour);
  for (uint8_t k = 0; k < IA_CLASSES; k++) {
    if (!a.parClasse[k]) continue;
    float g = p[k] - (k == e.classe ? 1.0f : 0.0f);
    uint16_t w = (uint16_t)(base + k * (IA_CACHES + 1));
    for (uint8_t j = 0; j < IA_CACHES; j++) retour[j] += g * a.poids[w + 1 + j];
    a.elan[w] = INERTIE * a.elan[w] - pas * g;
    a.poids[w] += a.elan[w];
    for (uint8_t j = 0; j < IA_CACHES; j++) {
      a.elan[w + 1 + j] = INERTIE * a.elan[w + 1 + j] - pas * g * h[j];
      a.poids[w + 1 + j] += a.elan[w + 1 + j];
    }
  }
  for (uint8_t j = 0; j < IA_CACHES; j++) {
    float g = retour[j] * (1.0f - h[j] * h[j]);
    uint16_t w = (uint16_t)(j * (IA_ENTREES + 1));
    a.elan[w] = INERTIE * a.elan[w] - pas * g;
    a.poids[w] += a.elan[w];
    for (uint8_t i = 0; i < IA_ENTREES; i++) {
      a.elan[w + 1 + i] = INERTIE * a.elan[w + 1 + i] - pas * g * (2.0f * x[i] - 1.0f);
      a.poids[w + 1 + i] += a.elan[w + 1 + i];
    }
  }
}

static void mesurer_justesse(Ia& a) {
  uint16_t bons[2] = {0, 0}, nb[2] = {0, 0};
  float x[IA_ENTREES], h[IA_CACHES], p[IA_CLASSES];
  for (uint16_t i = 0; i < a.n; i++) {
    uint8_t t = tenu_a_l_ecart(i) ? 1 : 0;
    entrees(a.ex[i], x);
    propager(a, x, h, p);
    nb[t]++;
    if (meilleure(p) == a.ex[i].classe) bons[t]++;
  }
  a.justesse = (uint8_t)(nb[0] ? (100u * bons[0] + nb[0] / 2) / nb[0] : 0);
  a.justesseTest = (uint8_t)(nb[1] ? (100u * bons[1] + nb[1] / 2) / nb[1] : 255);
}

bool ia_avancer(Ia& a, uint16_t nb) {
  if (!a.enCours) return false;
  while (nb--) {
    // Tirage au hasard parmi les exemples d'apprentissage.
    uint16_t i = (uint16_t)(hasard(a.graine) % a.n);
    if (tenu_a_l_ecart(i)) i--;
    apprendre(a, a.ex[i]);
    if (++a.rang >= a.n) {
      a.rang = 0;
      a.courbe[a.epoque] = (uint16_t)borne(1000.0f * a.cumul / a.compte + 0.5f, 0.0f, 65535.0f);
      a.cumul = 0.0f;
      a.compte = 0;
      if (++a.epoque >= a.epoques) {
        a.enCours = false;
        a.entraine = true;
        mesurer_justesse(a);
        return true;
      }
    }
  }
  return false;
}

uint8_t ia_reseau(const Ia& a, const float x[IA_ENTREES], float* confiance) {
  if (!a.entraine) return IA_AUCUNE;
  float h[IA_CACHES], p[IA_CLASSES];
  propager(a, x, h, p);
  uint8_t k = meilleure(p);
  if (confiance) *confiance = p[k];
  return k;
}

// ---------- Plus proches voisins ----------

uint8_t ia_voisins(const Ia& a, const float x[IA_ENTREES], float douceur, float* confiance, float* nouveaute) {
  if (a.n == 0) return IA_AUCUNE;
  float d[IA_VOISINS];
  uint8_t classe[IA_VOISINS];
  for (uint8_t v = 0; v < IA_VOISINS; v++) {
    d[v] = 1e30f;
    classe[v] = 0;
  }
  // Garde les plus proches, triés du plus proche au plus lointain.
  for (uint16_t i = 0; i < a.n; i++) {
    float s = distance2(a.ex[i], x);
    if (s >= d[IA_VOISINS - 1]) continue;
    int8_t v = IA_VOISINS - 1;
    while (v > 0 && d[v - 1] > s) {
      d[v] = d[v - 1];
      classe[v] = classe[v - 1];
      v--;
    }
    d[v] = s;
    classe[v] = a.ex[i].classe;
  }
  float voix[IA_CLASSES] = {0};
  float total = 0.0f;
  for (uint8_t v = 0; v < IA_VOISINS && v < a.n; v++) {
    float p = 1.0f / (d[v] + douceur);
    voix[classe[v]] += p;
    total += p;
  }
  uint8_t k = meilleure(voix);
  if (confiance) *confiance = voix[k] / total;
  if (nouveaute) *nouveaute = sqrtf(d[0]);
  return k;
}
