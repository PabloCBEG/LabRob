// SOLUCION (profesor) - Reto 5: evitar obstaculos con los dos sensores delanteros.
// Avanza; si algun sensor ve algo a menos de 45 cm, gira hacia el lado mas libre hasta que ambos ven > 80 cm.
int ENA = 10, IN1 = 9, IN2 = 8;
int ENB = 5,  IN3 = 7, IN4 = 6;
int trigd = 28, ecod = 26;
int trigi = 24, ecoi = 22;
int girando = 0;        // 0 = avanzando, 1 = girando izquierda, 2 = girando derecha

float medir(int trig, int eco) {
  digitalWrite(trig, LOW);  delayMicroseconds(2);
  digitalWrite(trig, HIGH); delayMicroseconds(10);
  digitalWrite(trig, LOW);
  long d = pulseIn(eco, HIGH);
  return d / 58.0;
}
void ruedas(int dcha, int izda) {
  digitalWrite(IN1, dcha >= 0 ? HIGH : LOW);  digitalWrite(IN2, dcha >= 0 ? LOW : HIGH);
  digitalWrite(IN3, izda >= 0 ? HIGH : LOW);  digitalWrite(IN4, izda >= 0 ? LOW : HIGH);
  analogWrite(ENA, abs(dcha));
  analogWrite(ENB, abs(izda));
}
void setup() {
  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  pinMode(trigd, OUTPUT); pinMode(ecod, INPUT);
  pinMode(trigi, OUTPUT); pinMode(ecoi, INPUT);
}
void loop() {
  float dd = medir(trigd, ecod);
  float di = medir(trigi, ecoi);
  float m = min(dd, di);
  if (girando == 0 && m < 45) {
    girando = (di > dd) ? 1 : 2;
  }
  if (girando == 1) { ruedas(130, -130); if (m > 80) girando = 0; }
  else if (girando == 2) { ruedas(-130, 130); if (m > 80) girando = 0; }
  else ruedas(160, 160);
}
