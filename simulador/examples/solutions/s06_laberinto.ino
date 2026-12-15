// SOLUCION (profesor) - Reto 6: circuito. Estrategia "gira a la izquierda ante cada obstaculo":
// avanza hasta ver una pared a < 30 cm, gira ~90 grados a la izquierda (tiempo calibrado) y sigue.
int ENA = 10, IN1 = 9, IN2 = 8;
int ENB = 5,  IN3 = 7, IN4 = 6;
int trigd = 28, ecod = 26;
int trigi = 24, ecoi = 22;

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
  if (min(dd, di) < 30) {
    ruedas(150, -150);
    delay(435);                 // ~90 grados a la izquierda
    ruedas(0, 0);
  } else {
    ruedas(170, 170);
  }
}
