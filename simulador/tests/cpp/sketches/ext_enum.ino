enum Estado { PARADO, AVANZA, GIRA = 5, FIN };
enum Modo { M_A = -2, M_B, M_C = 10 } modo = M_B;
Estado e = PARADO;
int cuenta = 0;
void setup() { Serial3.begin(38400); pinMode(5, OUTPUT); }
void loop() {
  switch (e) {
    case PARADO: analogWrite(5, 0); if (++cuenta > 3) e = AVANZA; break;
    case AVANZA: analogWrite(5, 100 + cuenta); cuenta += 7; if (cuenta > 60) e = GIRA; break;
    case GIRA: analogWrite(5, 200); cuenta -= 11; if (cuenta < 10) e = FIN; break;
    case FIN: analogWrite(5, 1); e = PARADO; cuenta = modo + M_C; break;
  }
  Serial3.print(e); Serial3.print(" "); Serial3.print(cuenta); Serial3.print(" "); Serial3.println(FIN);
  delay(5);
}
