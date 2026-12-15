struct Punto { int x, y; float peso; };
struct Ctl { int kp; long acc; } ctl = {3, 100};
Punto p0 = {2, 5, 1.5};
int n = 0;
void setup() { Serial3.begin(38400); pinMode(5, OUTPUT); pinMode(7, OUTPUT); }
void loop() {
  Punto q = {n, 7};
  q.x += p0.x * 2;
  p0.peso = p0.peso * 0.5 + q.y;
  ctl.acc += ctl.kp * q.x - n;
  n++;
  analogWrite(5, (ctl.acc + q.x) & 255);
  digitalWrite(7, (q.x + q.y) & 1);
  Serial3.print(q.x); Serial3.print(" "); Serial3.print(p0.peso); Serial3.print(" "); Serial3.println(ctl.acc);
  delay(5);
}
