// ESP virtuel : la part de l'API Arduino ESP8266 (coeur 3.x) dont le firmware se sert.
// Les signatures suivent le vrai coeur ; le temps, les broches et la mémoire sont simulés (virtuel.cpp).
#pragma once
#include <ctype.h>
#include <math.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <functional>
#include <string>

#define IRAM_ATTR
#define PROGMEM
typedef const char* PGM_P;
class __FlashStringHelper;
#define FPSTR(p) (reinterpret_cast<const __FlashStringHelper*>(p))

#define LOW 0
#define HIGH 1
#define INPUT 0x00
#define INPUT_PULLUP 0x02
#define OUTPUT 0x01
#define RISING 0x01
#define A0 17
#define digitalPinToInterrupt(p) (((p) < 16) ? (p) : -1)

unsigned long millis();
unsigned long micros();
void delayMicroseconds(unsigned int us);
void pinMode(uint8_t broche, uint8_t mode);
void digitalWrite(uint8_t broche, uint8_t v);
int digitalRead(uint8_t broche);
int analogRead(uint8_t broche);
void analogWrite(uint8_t broche, int v);
void analogWriteFreq(uint32_t hz);
void analogWriteRange(uint32_t echelle);
void attachInterrupt(uint8_t broche, void (*f)(void), int mode);

class String {
 public:
  String(const char* s = "") : s_(s ? s : "") {}
  String(const __FlashStringHelper* s) : s_(reinterpret_cast<const char*>(s)) {}
  explicit String(const std::string& s) : s_(s) {}
  const char* c_str() const { return s_.c_str(); }
  unsigned int length() const { return (unsigned)s_.size(); }
  bool reserve(unsigned int n) { s_.reserve(n); return true; }
  long toInt() const { return atol(s_.c_str()); }
  float toFloat() const { return (float)atof(s_.c_str()); }
  String& operator+=(const char* s) { s_ += s; return *this; }
  String& operator+=(const String& s) { s_ += s.s_; return *this; }
  bool operator==(const char* s) const { return s_ == s; }
  bool operator==(const String& s) const { return s_ == s.s_; }
  char operator[](unsigned int i) const { return i < s_.size() ? s_[i] : 0; }
  bool startsWith(const String& s) const { return s_.compare(0, s.s_.size(), s.s_) == 0; }
  int indexOf(const char* s) const { size_t p = s_.find(s); return p == std::string::npos ? -1 : (int)p; }
  String substring(unsigned int a) const { return String(a < s_.size() ? s_.substr(a) : std::string()); }
  String substring(unsigned int a, unsigned int b) const { return String(a < s_.size() ? s_.substr(a, b - a) : std::string()); }

 private:
  std::string s_;
};

struct HardwareSerial {
  void begin(unsigned long) {}
  size_t println(const char* s = "") { return (size_t)::printf("%s\n", s); }
  size_t printf(const char* f, ...) __attribute__((format(printf, 2, 3))) {
    va_list a;
    va_start(a, f);
    int n = vprintf(f, a);
    va_end(a);
    return (size_t)n;
  }
};
extern HardwareSerial Serial;

struct EspClass {
  void restart();
  uint32_t getFreeHeap() { return 0; }
};
extern EspClass ESP;
