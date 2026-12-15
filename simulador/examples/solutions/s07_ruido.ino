// SOLUCION (profesor) - Lab ruido: descarta lecturas de 0 (sin eco) y promedia 3 validas antes de decidir.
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
float medirFiltrada() {
  float suma = 0; int n = 0;
  for (int i = 0; i < 6 && n < 3; i++) {
    float d = medir();
    if (d > 2) { suma += d; n++; }      // 0 = lectura perdida
    delay(10);
  }
  return n > 0 ? suma / n : 999;
}
void loop() {
  float d = medirFiltrada();
  if (d > 70)       ruedas(150, 150);
  else if (d > 36)  ruedas(80, 80);
  else              ruedas(0, 0);
}
