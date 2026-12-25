#pragma once
#include <Arduino.h>
#include <map>
struct FSInfo { size_t totalBytes, usedBytes, blockSize, pageSize, maxOpenFiles, maxPathLength; };
extern std::map<std::string, std::string> fichiersVirtuels;
class File {
 public:
  File() : f_(nullptr), p_(0) {}
  explicit File(std::string* f) : f_(f), p_(0) {}
  operator bool() const { return f_ != nullptr; }
  size_t size() const { return f_->size(); }
  size_t write(const uint8_t* b, size_t n) { f_->append((const char*)b, n); return n; }
  size_t print(const char* s) { f_->append(s); return strlen(s); }
  int read(uint8_t* b, size_t n) {
    if (n > f_->size() - p_) n = f_->size() - p_;
    memcpy(b, f_->data() + p_, n);
    p_ += n;
    return (int)n;
  }
  String readString() { String s(f_->substr(p_)); p_ = f_->size(); return s; }
  void close() { f_ = nullptr; }
 private:
  std::string* f_;
  size_t p_;
};
struct FS {
  bool begin() { return true; }
  bool format() { fichiersVirtuels.clear(); return true; }
  bool exists(const char* c) { return fichiersVirtuels.count(c) > 0; }
  bool remove(const char* c) { return fichiersVirtuels.erase(c) > 0; }
  bool info(FSInfo& i) {
    i = FSInfo();
    i.totalBytes = 2072576;
    for (auto& f : fichiersVirtuels) i.usedBytes += f.second.size();
    return true;
  }
  File open(const char* c, const char* mode) {
    if (*mode == 'r' && !exists(c)) return File();
    std::string& f = fichiersVirtuels[c];
    if (*mode == 'w') f.clear();
    return File(&f);
  }
};
extern FS LittleFS;
