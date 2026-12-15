// RETO 3 - Medir distancias con el sensor ultrasonico HC-SR04 (mismo codigo que usa el robot real).
// 1) TRIG a nivel alto ~10 us  2) ECHO devuelve un pulso cuya duracion es el tiempo de vuelo.
// distancia (cm) = duracion (us) / 58

int trigd = 28;   // sensor "derecho": disparo
int ecod  = 26;   // sensor "derecho": eco

long duracion;
float distancia;

void setup() {
  Serial3.begin(38400);          // telemetria por Bluetooth (Serial3)
  pinMode(trigd, OUTPUT);
  pinMode(ecod, INPUT);
}

void loop() {
  digitalWrite(trigd, LOW);
  delayMicroseconds(2);
  digitalWrite(trigd, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigd, LOW);

  duracion = pulseIn(ecod, HIGH);      // microsegundos de eco
  distancia = duracion / 58.0;         // centimetros

  Serial3.print("duracion (us): ");
  Serial3.print(duracion);
  Serial3.print("  distancia (cm): ");
  Serial3.println(distancia);
  delay(200);
}
