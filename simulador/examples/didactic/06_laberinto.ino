// RETO 6 - Navegacion autonoma: disena tu propio algoritmo.
// Punto de partida: avanza recto y esquiva con el sensor frontal. Ampliala:
//  - mide los DOS sensores (derecho e izquierdo) y compara
//  - usa los encoders (pines 2 y 3) para saber cuanto has avanzado
//  - implementa una maquina de estados (AVANZAR, GIRAR, ...)

int ENA = 10, IN1 = 9, IN2 = 8;
int ENB = 5,  IN3 = 7, IN4 = 6;
int trigd = 28, ecod = 26;
int trigi = 24, ecoi = 22;

int estado = 0;   // 0 = avanzar, 1 = girar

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
  Serial3.begin(38400);
  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  pinMode(trigd, OUTPUT); pinMode(ecod, INPUT);
  pinMode(trigi, OUTPUT); pinMode(ecoi, INPUT);
}

void loop() {
  float dd = medir(trigd, ecod);
  float di = medir(trigi, ecoi);

  if (estado == 0) {
    if (dd < 30 || di < 30) estado = 1;
    else ruedas(150, 150);
  }
  if (estado == 1) {
    ruedas(130, -130);
    if (dd > 60 && di > 60) estado = 0;
  }
  Serial3.print(estado); Serial3.print(" ");
  Serial3.print(di); Serial3.print(" "); Serial3.println(dd);
}
