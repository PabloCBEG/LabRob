// RETO 4 - Detectar un obstaculo y detenerse a 20 cm.
// Control todo/nada: avanza mientras la distancia sea mayor que 20 cm.

int ENA = 10, IN1 = 9, IN2 = 8;
int ENB = 5,  IN3 = 7, IN4 = 6;
int trigd = 28, ecod = 26;

float distancia;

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
  Serial3.begin(38400);
  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  pinMode(trigd, OUTPUT); pinMode(ecod, INPUT);
}

void loop() {
  distancia = medir();
  if (distancia > 20) {
    mover(150);              // <-- el robot tiene inercia: quiza debas frenar antes
  } else {
    mover(0);
  }
  Serial3.println(distancia);
}
