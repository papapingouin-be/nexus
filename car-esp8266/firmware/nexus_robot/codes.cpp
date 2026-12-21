#include "codes.h"
#include <stdio.h>
#include <string.h>

// 32 caractères, sans ambiguïtés (pas de 0/O ni 1/I).
static const char ALPHABET[33] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

static uint32_t fnv_octet(uint32_t h, uint8_t b) {
  h ^= b;
  h *= 16777619u;
  return h;
}

void code_derive(const uint8_t mac[6], const char* role, char out[CODE_LONGUEUR + 1]) {
  uint32_t h = 2166136261u;
  for (uint8_t i = 0; i < 6; i++) {
    h = fnv_octet(h, mac[i]);
  }
  for (const char* p = role; *p; p++) {
    h = fnv_octet(h, (uint8_t)*p);
  }
  // Mélange xorshift : chaque caractère dépend de tout ce qui précède.
  for (uint8_t i = 0; i < CODE_LONGUEUR; i++) {
    h ^= h << 13;
    h ^= h >> 17;
    h ^= h << 5;
    out[i] = ALPHABET[h % 32];
  }
  out[CODE_LONGUEUR] = '\0';
}

static char majuscule(char c) {
  return (c >= 'a' && c <= 'z') ? (char)(c - 'a' + 'A') : c;
}

bool code_egal(const char* saisi, const char* attendu) {
  if (!saisi || !attendu) return false;
  const char* a = saisi;
  const char* b = attendu;
  uint8_t n = 0;
  while (true) {
    while (*a == ' ' || *a == '-') a++;
    if (*a == '\0' || *b == '\0') break;
    if (majuscule(*a) != majuscule(*b)) return false;
    a++;
    b++;
    n++;
  }
  while (*a == ' ' || *a == '-') a++;
  return *a == '\0' && *b == '\0' && n == CODE_LONGUEUR;
}

void nom_reseau_defaut(const uint8_t mac[6], char out[16]) {
  snprintf(out, 16, "ROBOT_%02X%02X%02X", mac[3], mac[4], mac[5]);
}
