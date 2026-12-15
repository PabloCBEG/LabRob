// SOLUCION (profesor) - Lab asimetria: el motor derecho rinde ~6 % menos; se compensa con mas PWM en la rueda derecha.
int ENA = 10, IN1 = 9, IN2 = 8;
int ENB = 5,  IN3 = 7, IN4 = 6;
int trigd = 28, ecod = 26;

float medir() {
  digitalWrite(trigd, LOW);  delayMicroseconds(2);
  digitalWrite(trigd, HIGH); delayMicroseconds(10);
  digitalWrite(trigd, LOW);
  long d = pulseIn(ecod, HIGH, 30000);   // 30 ms de timeout: sin eco devuelve 0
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
}
void loop() {
  ruedas(210, 200);
}
