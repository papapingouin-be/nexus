#pragma once
#include <ESP8266WiFi.h>
enum class DNSReplyCode { NoError = 0 };
struct DNSServer {
  void setErrorReplyCode(const DNSReplyCode&) {}
  bool start(uint16_t, const char*, const IPAddress&) { return true; }
  void stop() {}
  void processNextRequest() {}
};
