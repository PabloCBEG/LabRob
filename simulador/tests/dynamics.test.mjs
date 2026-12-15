// Invariantes físicas del modelo dinámico (src/sim/dynamics.js) y no regresión del modelo cinemático.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stepDynamic, paramsFromConfig } from '../src/sim/dynamics.js';
import { makeConfig } from '../src/sim/config.js';
import { Simulation } from '../src/sim/Simulation.js';

const P = paramsFromConfig(makeConfig());
const drive = (R, L, mode = 'adelante') => ({ R: { mode, dir: Math.sign(R) || 1, duty: Math.abs(R) }, L: { mode, dir: Math.sign(L) || 1, duty: Math.abs(L) } });
const run = (inp, secs, dt = 0.001, s0 = { v: 0, w: 0 }, p = P) => { let s = s0; for (let t = 0; t < secs; t += dt) s = stepDynamic(s, p, inp, dt); return s; };

test('en reposo y sin entrada se mantiene en reposo', () => {
  const s = run({ R: { mode: 'libre', dir: 0, duty: 0 }, L: { mode: 'libre', dir: 0, duty: 0 } }, 2);
  assert.ok(Math.abs(s.v) < 1e-9 && Math.abs(s.w) < 1e-9);
});
test('ruedas iguales: no hay guiñada; ruedas opuestas: no hay avance', () => {
  const a = run(drive(1, 1), 2); assert.ok(a.v > 0.1 && Math.abs(a.w) < 1e-9, JSON.stringify(a));
  const b = run(drive(1, -1), 2); assert.ok(Math.abs(b.v) < 1e-9 && Math.abs(b.w) > 0.5, JSON.stringify(b));
});
test('la velocidad en régimen crece con el ciclo de trabajo y no supera la de vacío', () => {
  const vs = [0.4, 0.6, 0.8, 1].map(d => run(drive(d, d), 3).v);
  for (let i = 1; i < vs.length; i++) assert.ok(vs[i] > vs[i - 1]);
  const vNoLoad = P.wNoLoad * P.r * (P.Vbat - P.Vdrop) / P.Vnom; assert.ok(vs[3] <= vNoLoad + 1e-9 && vs[3] > 0.5 * vNoLoad, `${vs[3]} vs ${vNoLoad}`);
});
test('zona muerta EMERGENTE: PWM bajo no mueve el robot; PWM suficiente sí', () => {
  assert.ok(Math.abs(run(drive(0.05, 0.05), 3).v) < 0.01);
  assert.ok(run(drive(0.6, 0.6), 3).v > 0.05);
});
test('marcha atrás es simétrica a la marcha adelante', () => {
  const f = run(drive(0.8, 0.8), 2), r = run(drive(-0.8, -0.8), 2); assert.ok(Math.abs(f.v + r.v) < 1e-6);
});
test('sin entrada la energía cinética decae monótonamente; el freno detiene antes que la rueda libre', () => {
  let s = { v: 0.4, w: 0 }, last = Infinity;
  for (let i = 0; i < 2000; i++) { s = stepDynamic(s, P, drive(0, 0, 'libre'), 0.001); const e = s.v * s.v; assert.ok(e <= last + 1e-12); last = e; }
  const t90 = mode => { let s = { v: 0.4, w: 0 }, t = 0; while (Math.abs(s.v) > 0.04 && t < 5) { s = stepDynamic(s, P, { R: { mode, dir: 0, duty: 0 }, L: { mode, dir: 0, duty: 0 } }, 0.001); t += 0.001; } return t; };
  assert.ok(t90('freno') < t90('libre'));
});
test('convergencia: el resultado casi no depende del paso de integración (1 ms vs 0.2 ms)', () => {
  const a = run(drive(0.8, 0.5), 1.5, 0.001), b = run(drive(0.8, 0.5), 1.5, 0.0002);
  assert.ok(Math.abs(a.v - b.v) / Math.abs(b.v) < 0.02 && Math.abs(a.w - b.w) / Math.abs(b.w) < 0.02, `${JSON.stringify(a)} ${JSON.stringify(b)}`);
});
test('la masa mayor alarga el transitorio y, sin rodadura (∝ m), no cambia el régimen permanente', () => {
  const P0 = { ...P, crr: 0 }, heavy = { ...P0, m: P.m * 3 };  // sin rodadura (∝ m) el régimen permanente no depende de la masa
  const t63 = p => { let s = { v: 0, w: 0 }, t = 0; const ss = run(drive(1, 1), 6, 0.001, undefined, p).v; while (s.v < 0.63 * ss && t < 6) { s = stepDynamic(s, p, drive(1, 1), 0.001); t += 0.001; } return [t, ss]; }; 
  const [t1, v1] = t63(P0), [t2, v2] = t63(heavy);
  assert.ok(t2 > t1 * 1.5); assert.ok(Math.abs(v1 - v2) / v1 < 0.05);
});

test('modelo cinemático (predeterminado) no cambia: model=0 por defecto', () => {
  assert.equal(makeConfig().model, 0);
});

const HEAD = `int ENA=10,IN1=9,IN2=8,ENB=5,IN3=7,IN4=6;
void setup(){pinMode(ENA,OUTPUT);pinMode(ENB,OUTPUT);pinMode(IN1,OUTPUT);pinMode(IN2,OUTPUT);pinMode(IN3,OUTPUT);pinMode(IN4,OUTPUT);}
void ruedas(int d,int i){digitalWrite(IN1,d>=0);digitalWrite(IN2,d<0);digitalWrite(IN3,i>=0);digitalWrite(IN4,i<0);analogWrite(ENA,abs(d));analogWrite(ENB,abs(i));}`;
test('integración en la planta (model=1): avance recto, giro sobre el eje y determinismo', () => {
  const go = body => { const s = new Simulation({ config: { model: 1 } }); s.loadScenario('e1'); s.load(HEAD + `void loop(){ ${body} delay(10);}`); s.run(); s.runVirtual(2); return s.plant.pose; };
  const a = go('ruedas(220,220);'); assert.ok(a.x > -150 + 15 && Math.abs(a.y) < 0.5 && Math.abs(a.th) < 0.01, JSON.stringify(a));
  const b = go('ruedas(180,-180);'); assert.ok(Math.hypot(b.x + 150, b.y) < 1.5 && Math.abs(b.th) > 0.5, JSON.stringify(b));
  assert.deepEqual(go('ruedas(220,220);'), a);
});
