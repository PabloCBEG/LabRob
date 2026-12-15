int k = 0;
int dobla(int x) { return x * 2; }
float dobla(float x) { return x * 2.5; }
int suma(int a, int b) { return a + b; }
int suma(int a, int b, int c) { return a + b + c; }
void marca(int &x) { x += 3; }
void marca(int &x, int n) { x += n; }
void setup() { Serial3.begin(38400); pinMode(5, OUTPUT); pinMode(7, OUTPUT); }
void loop() {
  int a = 4; float f = 1.5; byte b = 7;
  marca(a); marca(a, 10);
  k += suma(a, 2) + suma(a, 2, 3) + dobla(a) + dobla((int)b);
  Serial3.print(dobla(f)); Serial3.print(" ");
  Serial3.print(dobla(a)); Serial3.print(" ");
  Serial3.println(k);
  analogWrite(5, (k + dobla(a)) & 255); digitalWrite(7, suma(a, 1) & 1);
  delay(5);
}
