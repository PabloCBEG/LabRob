// SOLUCION (profesor) - Reto 2: llegar a la zona de llegada con arcos (sin sensores).
// Recto -> arco a la izquierda -> arco a la derecha -> recto. Tiempos calibrados con el simulador.
int ENA = 10, IN1 = 9, IN2 = 8;
int ENB = 5,  IN3 = 7, IN4 = 6;

void adelante(int pwmDerecho, int pwmIzquierdo) {
  digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW);
  digitalWrite(IN3, HIGH); digitalWrite(IN4, LOW);
  analogWrite(ENA, pwmDerecho);
  analogWrite(ENB, pwmIzquierdo);
}

void setup() {
  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);

  adelante(200, 200); delay(1000);   // recto
  adelante(205, 180); delay(2500);   // izquierda (la rueda derecha va mas rapida)
  adelante(180, 205); delay(1500);   // derecha para enderezar
  adelante(200, 200); delay(4500);   // recto hasta la llegada
  adelante(0, 0);
}
void loop() { }
