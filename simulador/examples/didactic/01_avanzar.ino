// RETO 1 - Avanzar 100 cm y parar.
// Usa solo la API del robot real: pinMode / digitalWrite / analogWrite / delay.
// ¡Ajusta el PWM y el tiempo hasta que el robot recorra 100 cm!

int ENA = 10;  // PWM motor derecho
int IN1 = 9;   // derecho adelante
int IN2 = 8;   // derecho atras
int ENB = 5;   // PWM motor izquierdo
int IN3 = 7;   // izquierdo adelante
int IN4 = 6;   // izquierdo atras

int pwm = 200;          // 0..255
int tiempo = 2000;      // ms de marcha  <-- AJUSTAR

void setup() {
  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);

  // ambos motores hacia delante
  digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW);
  digitalWrite(IN3, HIGH); digitalWrite(IN4, LOW);
  analogWrite(ENA, pwm);
  analogWrite(ENB, pwm);
  delay(tiempo);

  // parar
  analogWrite(ENA, 0);
  analogWrite(ENB, 0);
}

void loop() {
  // no hace nada: el movimiento ya ocurrio en setup()
}
