#include "mock_arduino.h"
Env env; HardwareSerial Serial3;
#ifndef SKETCH
#error "define SKETCH"
#endif
#define double float
#include SKETCH
// uso: ./a.out N [atUs:texto ...]
int main(int argc, char **argv) {
  int N = atoi(argv[1]);
  for (int i = 2; i < argc; i++) { std::string a = argv[i]; auto k = a.find(':'); env.inj.push_back({(unsigned long long)atoll(a.substr(0, k).c_str()), a.substr(k + 1), false}); }
  setup();
  for (int i = 0; i < N; i++) loop();
  for (auto &l : env.log) printf("%s\n", l.c_str());
  printf("#OUT\n%s", env.out.c_str());
  return 0;
}
