// Mock mínimo de Arduino.h para compilar los .ino ORIGINALES con g++ y comparar su traza con la
// del transpilador (misma HAL "guionizada" que src/hal/ScriptedHal.js). No es un emulador de AVR:
// valida que el transpilador conserva la lógica (tipos de 16/32 bits y float de 32 bits incluidos).
#pragma once
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <string>
#include <vector>
#include <map>
#include <functional>

#define HIGH 1
#define LOW 0
#define INPUT 0
#define OUTPUT 1
#define CHANGE 1
#define A10 64
#define A11 65
#ifndef abs
#undef abs
#endif
#define abs(x) ((x)>0?(x):-(x))
#define PI 3.1415926535897932384626433832795f

typedef uint8_t byte;

struct Env {
  unsigned long long t = 0;
  std::vector<std::string> log;
  std::string out;
  std::map<int, int> pulseCount;
  struct Inj { unsigned long long at; std::string s; bool done; };
  std::vector<Inj> inj; std::string rx;
  void (*isr[2])() = {nullptr, nullptr};
  unsigned long long nextIsr = 5000;
  void injectNow() { for (auto &i : inj) if (!i.done && t >= i.at) { rx += i.s; i.done = true; } }
  void advance(unsigned long long us) {
    unsigned long long t1 = t + us;
    while (nextIsr < t1) { t = nextIsr; if (isr[0]) isr[0](); if (isr[1]) isr[1](); nextIsr += 5000; }
    t = t1;
  }
  void L(const char *op, long a, long b) { char buf[96]; snprintf(buf, sizeof buf, "%llu|%s|%ld|%ld", t, op, a, b); log.push_back(buf); }
};
extern Env env;

inline void pinMode(int p, int m) { env.L("pinMode", p, m); }
inline void digitalWrite(int p, int v) { env.L("dw", p, v); }
inline int digitalRead(int) { return 0; }
inline void analogWrite(int p, int v) { if (v < 0) v = 0; if (v > 255) v = 255; env.L("aw", p, v); }
inline unsigned long millis() { return (unsigned long)(env.t / 1000); }
inline unsigned long micros() { return (unsigned long)env.t; }
inline void delay(unsigned long ms) { env.advance((unsigned long long)ms * 1000ULL); }
inline void delayMicroseconds(unsigned int us) { env.advance(us); }
inline unsigned long pulseIn(int pin, int, unsigned long = 1000000UL) {
  int n = ++env.pulseCount[pin];
  unsigned long d = 2000 + ((n * 37 + pin * 11) % 4000);
  env.advance(d); return d;
}
inline int digitalPinToInterrupt(int p) { return p; }
inline void attachInterrupt(int p, void (*f)(), int) { env.isr[p == 2 ? 0 : 1] = f; }

class String {
 public:
  std::string s;
  String() {}
  String(const char *c) : s(c) {}
  String(const std::string &c) : s(c) {}
  unsigned int length() const { return s.size(); }
  char operator[](unsigned i) const { return i < s.size() ? s[i] : 0; }
};

// Algoritmo de Print::printFloat del core de Arduino (float de 32 bits)
inline std::string fmtFloat(float number, int digits = 2) {
  std::string o;
  if (std::isnan(number)) return "nan";
  if (std::isinf(number)) return number < 0 ? "-inf" : "inf";
  if (number > 4294967040.0f || number < -4294967040.0f) return "ovf";
  if (number < 0.0f) { o += '-'; number = -number; }
  float rounding = 0.5f;
  for (uint8_t i = 0; i < digits; ++i) rounding /= 10.0f;
  number += rounding;
  unsigned long int_part = (unsigned long)number;
  float remainder = number - (float)int_part;
  o += std::to_string(int_part);
  if (digits > 0) o += '.';
  while (digits-- > 0) { remainder *= 10.0f; unsigned int toPrint = (unsigned int)remainder; o += std::to_string(toPrint); remainder -= toPrint; }
  return o;
}

struct HardwareSerial {
  void begin(long) {}
  int available() { env.injectNow(); return (int)env.rx.size(); }
  String readString() {
    std::string s;
    for (;;) {
      env.injectNow(); s += env.rx; env.rx.clear();
      env.advance(1000000ULL); env.injectNow();
      if (env.rx.empty()) break;
    }
    return String(s);
  }
  void w(const std::string &x) { env.out += x; }
  template <class T> typename std::enable_if<std::is_integral<T>::value>::type print(T v) { w(std::to_string((long long)v)); }
  template <class T> typename std::enable_if<std::is_enum<T>::value>::type print(T v) { w(std::to_string((long long)(int16_t)v)); }  // Arduino: print(int) por promoción entera
  void print(float v, int d = 2) { w(fmtFloat(v, d)); }
  void print(const char *c) { w(c); }
  void print(const String &c) { w(c.s); }
  template <class T> void println(T v) { print(v); w("\r\n"); }
  void println() { w("\r\n"); }
};
extern HardwareSerial Serial3;

void setup();
void loop();
