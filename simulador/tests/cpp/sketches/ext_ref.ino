void acumula(int &suma, int v) { suma += v; v = 0; }
void escala(float &x, float k) { x = x * k; }
void intercambia(int &a, int &b) { int t = a; a = b; b = t; }
void anida(int &q) { acumula(q, 3); q++; }
int total = 0; float f = 1.5; int v[3] = {4, 5, 6};
void setup() { Serial3.begin(38400); pinMode(9, OUTPUT); }
void loop() {
  acumula(total, 2); escala(f, 1.25); intercambia(v[0], v[2]); anida(v[1]); anida(total);
  int loc = 10; intercambia(loc, total);
  Serial3.print(total); Serial3.print(" "); Serial3.print(f); Serial3.print(" ");
  Serial3.print(v[0]); Serial3.print(v[1]); Serial3.print(v[2]); Serial3.print(" "); Serial3.println(loc);
  digitalWrite(9, total & 1); if (loc > 200) loc = 0; total = loc % 50; delay(3);
}
