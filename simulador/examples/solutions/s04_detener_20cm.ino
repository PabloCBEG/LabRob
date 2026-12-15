// SOLUCION (profesor) - Reto 4: detenerse a 20 cm. Aproximacion en dos fases:
// rapido hasta 45 cm, despacio hasta 21 cm y parada. (El motor tiene inercia: no se puede frenar de golpe.)
int ENA = 10, IN1 = 9, IN2 = 8;
int ENB = 5,  IN3 = 7, IN4 = 6;
int trigd = 28, ecod = 26;

float medir() {
  digitalWrite(trigd, LOW);  delayMicroseconds(2);
  digitalWrite(trigd, HIGH); delayMicroseconds(10);
  digitalWrite(trigd, LOW);
  long d = pulseIn(ecod, HIGH);
  return d / 58.0;
}
void mover(int pwm) {
  digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW);
  digitalWrite(IN3, HIGH); digitalWrite(IN4, LOW);
  analogWrite(ENA, pwm);
  analogWrite(ENB, pwm);
}
void setup() {
  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  pinMode(trigd, OUTPUT); pinMode(ecod, INPUT);
}
void loop() {
  float d = medir();
  if (d > 45)      mover(150);
  else if (d > 21) mover(80);
  else             mover(0);
}
