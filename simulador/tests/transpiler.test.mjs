// Pruebas unitarias del transpilador C++(Arduino) -> JS y del runtime: tipos AVR, división entera,
// desbordamiento, cadenas, formato de float y errores de compilación con número de línea.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SketchRunner, CompileError } from '../src/runtime/SketchRunner.js';
import { ScriptedHal } from '../src/hal/ScriptedHal.js';

function run(body, { globals = '', loops = 1 } = {}) {
  const src = `${globals}\nvoid setup(){ Serial3.begin(38400); }\nvoid loop(){ ${body} }`;
  const hal = new ScriptedHal();
  const r = new SketchRunner(src, hal);
  for (let i = 0; i <= loops; i++) r.runOneLoop(); // la 1.ª llamada solo llega al inicio de loop()
  return hal.out;
}

test('división entera y float', () => {
  assert.equal(run('Serial3.println(7/2); Serial3.println(7/2.0);'), '3\r\n3.50\r\n');
});
test('int de 16 bits desborda como en AVR', () => {
  assert.equal(run('int a = 32767; a = a + 1; Serial3.println(a);'), '-32768\r\n');
});
test('long de 32 bits', () => {
  assert.equal(run('long a = 2147483647L; a = a + 1; Serial3.println(a);'), '-2147483648\r\n');
});
test('double == float de 32 bits (como en AVR)', () => {
  assert.equal(run('double x = 0.1; Serial3.println(x*3, 6);'), '0.300000\r\n');
});
test('println(float) usa 2 decimales por defecto', () => {
  assert.equal(run('float f = 3.14159; Serial3.println(f);'), '3.14\r\n');
});
test('operador ternario, if/else y bucles', () => {
  assert.equal(run('int s=0; for(int i=0;i<5;i++){ s += (i%2==0)? i : 0; } Serial3.println(s);'), '6\r\n');
  assert.equal(run('int i=0; while(i<3) i++; do { i--; } while(i>0); Serial3.println(i);'), '0\r\n');
});
test('arrays y switch', () => {
  assert.equal(run('int v[3] = {4,5,6}; int t=0; for(int i=0;i<3;i++) t+=v[i]; switch(t){case 15: Serial3.println("quince"); break; default: Serial3.println("otro");}'), 'quince\r\n');
});
test('funciones con retorno, abs, min, max, constrain, map', () => {
  assert.equal(run('Serial3.println(abs(-4)); Serial3.println(min(3,9)); Serial3.println(max(3,9)); Serial3.println(constrain(300,0,255)); Serial3.println(map(50,0,100,0,255));'), '4\r\n3\r\n9\r\n255\r\n127\r\n');
});
test('#define de objeto', () => {
  assert.equal(run('Serial3.println(N*2);', { globals: '#define N 21' }), '42\r\n');
});
test('variables globales persisten entre iteraciones de loop()', () => {
  assert.equal(run('c++; Serial3.println(c);', { globals: 'int c = 0;', loops: 3 }), '1\r\n2\r\n3\r\n');
});
test('String básico', () => {
  assert.equal(run('String s = "ab"; s += "cd"; Serial3.println(s.length()); Serial3.println(s);'), '4\r\nabcd\r\n');
});
test('errores de compilación llevan número de línea', () => {
  const hal = new ScriptedHal();
  assert.throws(() => new SketchRunner('void setup(){}\nvoid loop(){ int a = ; }', hal), e => e instanceof CompileError && e.line === 2);
});
test('el tiempo virtual avanza con delay()', () => {
  const hal = new ScriptedHal(); const r = new SketchRunner('void setup(){}\nvoid loop(){ delay(10); }', hal);
  r.runOneLoop(); r.runOneLoop(); r.runOneLoop();
  assert.ok(hal.t >= 20000, `t=${hal.t}`);
});

test('frames(): variables locales de todas las funciones activas, también anidadas', () => {
  const hal = new ScriptedHal();
  const r = new SketchRunner('int f(int a){ int b = a*2; delay(1); return b; }\nvoid setup(){}\nvoid loop(){ int x = 5; int y = f(x); }', hal);
  let found = null;
  for (let i = 0; i < 40 && !found; i++) { r.step(); const fr = r.frames(); if (fr.length >= 2 && fr.some(f => f.fn === 'f' && 'b' in f.vars)) found = fr; }
  assert.ok(found, 'no se vio la pila con loop() y f()');
  assert.deepEqual(found.map(f => f.fn).slice(-2), ['loop', 'f']);
});

test('enum: constantes consecutivas, valores explícitos y tipo alias de int', () => {
  assert.equal(run('Serial3.println(B); Serial3.println(D); Estado e = C; Serial3.println(e);', { globals: 'enum Estado { A, B, C = 7, D };' }), '1\r\n8\r\n7\r\n');
});
test('referencias (&): modifican la variable del llamador, incluidos elementos de array', () => {
  assert.equal(run('int a = 1; int v[2] = {5,6}; inc(a); inc(v[1]); Serial3.println(a); Serial3.println(v[1]);', { globals: 'void inc(int &x){ x += 10; }' }), '11\r\n16\r\n');
});
test('referencias: el argumento debe ser una variable del mismo tipo', () => {
  const hal = new ScriptedHal();
  assert.throws(() => new SketchRunner('void inc(int &x){x++;}\nvoid setup(){}\nvoid loop(){ inc(3); }', hal), e => e instanceof CompileError && e.line === 3);
  assert.throws(() => new SketchRunner('void inc(int &x){x++;}\nfloat f;\nvoid setup(){}\nvoid loop(){ inc(f); }', hal), e => e instanceof CompileError);
});
test('arrays multidimensionales con inicialización anidada', () => {
  assert.equal(run('int s=0; for(int i=0;i<2;i++) for(int j=0;j<3;j++) s+=m[i][j]; Serial3.println(s); Serial3.println(m[1][2]);', { globals: 'int m[2][3] = {{1,2,3},{4,5}};' }), '15\r\n0\r\n');
});
test('punteros, structs anidados y structs como parámetro siguen sin soportarse y lo dicen con la línea', () => {
  const hal = new ScriptedHal();
  assert.throws(() => new SketchRunner('struct P { int x; };\nvoid f(P p){}\nvoid setup(){}\nvoid loop(){}', hal), e => e instanceof CompileError && e.line === 2);
  assert.throws(() => new SketchRunner('struct P { int x; };\nstruct Q { P a; };\nvoid setup(){}\nvoid loop(){}', hal), e => e instanceof CompileError && e.line === 2);
  assert.throws(() => new SketchRunner('void setup(){}\nvoid loop(){ int *p; }', hal), e => e instanceof CompileError && e.line === 2);
});
