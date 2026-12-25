// Écriture de JSON dans un tampon fixe, sans allocation. Pur C++.
#pragma once
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>

class Json {
 public:
  Json(char* tampon, size_t capacite) : b_(tampon), cap_(capacite), n_(0), plein_(false) { b_[0] = '\0'; }

  // Ajoute un texte formaté. Si la place manque, le tampon garde ce qui tenait et complet() devient faux.
  void ajouter(const char* format, ...) __attribute__((format(printf, 2, 3))) {
    if (plein_) return;
    va_list a;
    va_start(a, format);
    int k = vsnprintf(b_ + n_, cap_ - n_, format, a);
    va_end(a);
    if (k < 0 || (size_t)k >= cap_ - n_) {
      plein_ = true;
      b_[n_] = '\0';
      return;
    }
    n_ += (size_t)k;
  }

  // Ajoute une chaîne entre guillemets, caractères spéciaux échappés.
  void chaine(const char* s) {
    ajouter("\"");
    for (; *s && !plein_; s++) {
      uint8_t c = (uint8_t)*s;
      if (c == '"' || c == '\\') ajouter("\\%c", c);
      else if (c == '\n') ajouter("\\n");
      else if (c < 0x20) ajouter("\\u%04x", c);
      else ajouter("%c", c);
    }
    ajouter("\"");
  }

  bool complet() const { return !plein_; }
  size_t taille() const { return n_; }
  size_t reste() const { return cap_ - n_; }
  const char* texte() const { return b_; }

 private:
  char* b_;
  size_t cap_;
  size_t n_;
  bool plein_;
};
