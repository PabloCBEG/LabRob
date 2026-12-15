// SOLUCION (profesor) - Reto 1b: girar 90 grados a la izquierda sobre el eje.
// Rueda derecha adelante, izquierda atras. Tiempo calibrado con el simulador.
int ENA = 10, IN1 = 9, IN2 = 8;
int ENB = 5,  IN3 = 7, IN4 = 6;

void setup() {
  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW);   // derecha adelante
  digitalWrite(IN3, LOW);  digitalWrite(IN4, HIGH);  // izquierda atras
  analogWrite(ENA, 150);
  analogWrite(ENB, 150);
  delay(455);
  analogWrite(ENA, 0);
  analogWrite(ENB, 0);
}
void loop() { }
