#pragma once
struct MDNSResponder {
  bool begin(const char*) { return true; }
  bool addService(const char*, const char*, uint16_t) { return true; }
  bool notifyAPChange() { return true; }
  bool update() { return true; }
};
extern MDNSResponder MDNS;
