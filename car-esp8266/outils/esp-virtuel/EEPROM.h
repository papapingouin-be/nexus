#pragma once
#include <Arduino.h>
struct EEPROMClass {
  uint8_t d[4096];
  void begin(size_t) {}
  bool commit() { return true; }
  template <typename T> T& get(int a, T& t) { memcpy(&t, d + a, sizeof t); return t; }
  template <typename T> const T& put(int a, const T& t) { memcpy(d + a, &t, sizeof t); return t; }
};
extern EEPROMClass EEPROM;
