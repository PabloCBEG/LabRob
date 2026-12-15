// SOLUCION (profesor) - Reto 1a: avanzar 100 cm. Tiempo calibrado con el simulador (PWM 200).
int ENA = 10, IN1 = 9, IN2 = 8;
int ENB = 5,  IN3 = 7, IN4 = 6;

void setup() {
  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW);
  digitalWrite(IN3, HIGH); digitalWrite(IN4, LOW);
  analogWrite(ENA, 200);
  analogWrite(ENB, 200);
  delay(2750);
  analogWrite(ENA, 0);
  analogWrite(ENB, 0);
}
void loop() { }
