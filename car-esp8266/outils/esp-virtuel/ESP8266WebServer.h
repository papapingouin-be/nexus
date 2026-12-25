#pragma once
#include <Arduino.h>
#include <LittleFS.h>
#include <map>
#include <vector>
enum HTTPMethod { HTTP_ANY, HTTP_GET, HTTP_HEAD, HTTP_POST };
#define CONTENT_LENGTH_UNKNOWN ((size_t)-1)
class ESP8266WebServer {
 public:
  typedef std::function<void(void)> THandlerFunction;
  explicit ESP8266WebServer(int) { inscrire(); }
  void inscrire();
  void begin() {}
  void handleClient() {}
  void on(const char* uri, HTTPMethod m, THandlerFunction f) { routes_.push_back({uri, m, f}); }
  void onNotFound(THandlerFunction f) { absent_ = f; }
  void collectHeaders(const char**, const size_t) {}
  const String& header(const char*) const { return vide_; }
  const String& uri() const { return uri_; }
  const String& arg(const char* n) const { auto a = args_.find(n); return a == args_.end() ? vide_ : a->second; }
  bool hasArg(const char* n) const { return args_.count(n) > 0; }
  void sendHeader(const char*, const char*, bool = false) {}
  void setContentLength(const size_t) {}
  void send(int code, const char* type = nullptr, const char* corps = "") { statut = code; if (type) typeCorps = type; reponse += corps; }
  void send_P(int code, PGM_P type, PGM_P corps, size_t n) { statut = code; typeCorps = type; reponse.append(corps, n); }
  void sendContent_P(PGM_P c, size_t n) { reponse.append(c, n); }
  void sendContent(const char* c) { reponse += c; }
  size_t streamFile(File& f, const char* type) { String s = f.readString(); send(200, type, s.c_str()); return s.length(); }

  // Appelé par virtuel.cpp à la place du réseau.
  void traiter(bool post, const char* uri, std::map<std::string, String> args);
  int statut = 0;
  std::string typeCorps, reponse;

 private:
  struct Route { std::string uri; HTTPMethod m; THandlerFunction f; };
  std::vector<Route> routes_;
  THandlerFunction absent_;
  std::map<std::string, String> args_;
  String uri_, vide_;
};
extern ESP8266WebServer* serveurVirtuel;
