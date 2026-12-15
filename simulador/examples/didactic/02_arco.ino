// RETO 2 - Control independiente de las ruedas: dibuja un arco.
// Si la rueda izquierda va mas rapida que la derecha, el robot gira a la derecha, y viceversa.

int ENA = 10, IN1 = 9, IN2 = 8;   // motor derecho
int ENB = 5,  IN3 = 7, IN4 = 6;   // motor izquierdo

void adelante(int pwmDerecho, int pwmIzquierdo) {
  digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW);
  digitalWrite(IN3, HIGH); digitalWrite(IN4, LOW);
  analogWrite(ENA, pwmDerecho);
  analogWrite(ENB, pwmIzquierdo);
}

void parar() {
  analogWrite(ENA, 0);
  analogWrite(ENB, 0);
}

void setup() {
  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);

  adelante(190, 150);   // <-- prueba otros valores
  delay(3000);
  parar();
}

void loop() { }
