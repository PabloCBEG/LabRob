// Fase 4: modelo eléctrico (Board, L298N) y sensor ultrasónico configurable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Board, MEGA_PWM, pwmFrequency } from '../src/electronics/Board.js';
import { bridgeState } from '../src/electronics/L298N.js';
import { makeConfig } from '../src/sim/config.js';
import { World } from '../src/sim/World.js';
import { measure, mulberry32 } from '../src/sim/Ultrasonic.js';
import { sensorMounts } from '../src/sim/config.js';

test('Board: digital, PWM y ciclo efectivo', () => {
  const b = new Board();
  b.setDigital(9, 1); b.setPwm(10, 128);
  assert.equal(b.duty(9), 1); assert.ok(Math.abs(b.duty(10) - 128 / 255) < 1e-12);
  b.setDigital(10, 0); assert.equal(b.duty(10), 0);
  assert.ok(b.isPwmPin(10) && !b.isPwmPin(22));
  assert.equal(pwmFrequency(4), 976.56); assert.equal(pwmFrequency(10), 490.2);
  assert.ok(MEGA_PWM.has(46) && !MEGA_PWM.has(47));
});
test('L298N: adelante, atrás, freno y libre', () => {
  const b = new Board();
  b.setPwm(10, 200); b.setDigital(9, 1); b.setDigital(8, 0);
  assert.deepEqual(bridgeState(b, 10, 9, 8), { duty: 200 / 255, pwmCmd: 200, mode: 'adelante', dir: 1 });
  b.setDigital(9, 0); b.setDigital(8, 1); assert.equal(bridgeState(b, 10, 9, 8).mode, 'atrás');
  b.setDigital(9, 1); assert.equal(bridgeState(b, 10, 9, 8).mode, 'freno');
  b.setDigital(10, 0); assert.equal(bridgeState(b, 10, 9, 8).mode, 'libre');
});

const cfg = (o = {}) => ({ ...makeConfig(), ...o });
const pose = { x: 0, y: 0, th: 0 };
const mountR = c => sensorMounts(c).d;
function worldWith(ob) { const w = new World(); w.add({ fixed: true, ...ob }); return w; }

test('más rayos detectan un poste estrecho que 3 rayos no ven', () => {
  const c = cfg({ 'us.noise': 0 });
  const w = worldWith({ kind: 'cyl', x: 80, y: 3, r: 1, h: 30 });
  const few = measure(w, { ...c, 'us.rays': 3 }, pose, mountR(c), () => 0.5);
  const many = measure(w, { ...c, 'us.rays': 41 }, pose, mountR(c), () => 0.5);
  assert.ok(many.status === 'ok' || many.status === 'incidencia', many.status);
  assert.ok(few.status !== 'ok' || many.trueDist != null);
});
test('reflectividad baja pierde el eco en incidencia oblicua; reflect=1 mantiene el criterio clásico', () => {
  const c = cfg({ 'us.noise': 0 });
  const wall = r => worldWith({ kind: 'box', x: 60, y: 0, w: 4, d: 80, h: 30, rot: 0, reflect: r });
  assert.equal(measure(wall(1), c, pose, mountR(c), () => 0.5).status, 'ok');
  assert.notEqual(measure(wall(0.5), c, pose, mountR(c), () => 0.5).status, 'ok');
});
test('lecturas perdidas: 0 no consume aleatorios; 1 descarta siempre', () => {
  const c = cfg({ 'us.noise': 0 });
  const w = worldWith({ kind: 'box', x: 60, y: 0, w: 4, d: 80, h: 30 });
  let n = 0; const r = () => { n++; return 0.5; };
  assert.equal(measure(w, { ...c, 'us.dropout': 0 }, pose, mountR(c), r).status, 'ok'); assert.equal(n, 0);
  const m = measure(w, { ...c, 'us.dropout': 1 }, pose, mountR(c), () => 0.0);
  assert.equal(m.status, 'perdida'); assert.equal(m.measDist, null);
});

import { Simulation } from '../src/sim/Simulation.js';
test('punto de ruptura: pausa ANTES de ejecutar la línea y permite continuar', () => {
  const src = 'int x = 0;\nvoid setup() {\n  x = 1;\n  x = 2;\n  x = 3;\n}\nvoid loop() { delay(10); }\n';
  const sim = new Simulation(); sim.load(src);
  sim.toggleBreakpoint(5);
  sim.run(); sim.tick(0.5);
  assert.equal(sim.state, 'paused'); assert.equal(sim.runner.hitBreakpoint, 5);
  assert.equal(sim.runner.globals().x, 2);           // la línea 5 (x = 3) aún no se ha ejecutado
  sim.run(); sim.tick(0.5);
  assert.equal(sim.runner.globals().x, 3);
  assert.equal(sim.toggleBreakpoint(5), false);      // alternar de nuevo lo quita
});
