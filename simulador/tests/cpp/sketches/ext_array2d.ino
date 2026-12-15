int m[3][4] = {{1, 2, 3, 4}, {5, 6}, {9}};
float g[2][2] = {{0.5, 1.5}, {2.5, 3.5}};
byte t[2][3][2];
int paso = 0;
void setup() { Serial3.begin(38400); pinMode(10, OUTPUT); }
void loop() {
  int s = 0;
  for (int i = 0; i < 3; i++) for (int j = 0; j < 4; j++) { s += m[i][j]; m[i][j] += i + j + paso; }
  g[paso % 2][1] *= 1.5;
  t[paso % 2][paso % 3][1] = paso * 40;
  Serial3.print(s); Serial3.print(" "); Serial3.print(g[0][1]); Serial3.print(" "); Serial3.print(g[1][1]); Serial3.print(" ");
  Serial3.println(t[0][0][1] + t[1][1][1] + t[0][2][1]);
  analogWrite(10, s & 255); paso++; delay(2);
}
