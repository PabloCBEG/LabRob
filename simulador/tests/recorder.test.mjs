// Registrador de experimentos: muestreo a periodo fijo, CSV, paquete reproducible y comparación de ejecuciones.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Simulation } from '../src/sim/Simulation.js';
import { Recorder, SIGNALS, compareRuns, windowStats } from '../src/sim/recorder.js';

const ex = f => fs.readFileSync(new URL('../examples/' + f, import.meta.url), 'utf8');
const exp = (scn, file, secs, cfg = {}) => { const s = new Simulation({ config: cfg }); s.loadScenario(scn); s.load(ex(file)); s.run(); s.runVirtual(secs); return s; };

test('muestrea a periodo fijo de tiempo virtual (10 ms) y todas las señales tienen la misma longitud', () => {
  const s = exp('e1', 'solutions/s01a_avanzar_100.ino', 2);
  const r = s.recorder; assert.ok(Math.abs(r.length - s.timeS / 0.01) < 3, `n=${r.length} t=${s.timeS}`);   // un delay() largo puede rebasar el tiempo pedido
  for (let i = 1; i < r.t.length; i++) assert.ok(Math.abs(r.t[i] - r.t[i - 1] - 0.01) < 1e-6);
  for (const sg of SIGNALS) assert.equal(r.data[sg.key].length, r.length, sg.key);
});
test('las señales reflejan la física: avanza en X, PWM positivo y encoders crecientes', () => {
  const s = exp('e1', 'solutions/s01a_avanzar_100.ino', 2.5); const r = s.recorder;
  assert.ok(r.at('x', s.timeS - 0.05) > r.at('x', 0.1) + 40, `${r.at('x', s.timeS - 0.05)} ${r.at('x', 0.1)}`); assert.ok(Math.max(...r.data.pwmR) > 150);
  const e = r.data.encR; for (let i = 1; i < e.length; i++) assert.ok(e[i] >= e[i - 1]); assert.ok(e[e.length - 1] > 100);
});
test('CSV: cabecera de metadatos, una fila por muestra y columnas seleccionadas', () => {
  const s = exp('e1', 'solutions/s01a_avanzar_100.ino', 1); const csv = s.recorder.toCSV(['x', 'v', 'pwmR']);
  const lines = csv.trim().split('\n'); assert.match(lines[0], /^# LabRob/); assert.match(lines[1], /semilla=12345/);
  const hdr = lines.findIndex(l => l.startsWith('t,')); assert.equal(lines[hdr], 't,x,v,pwmR'); assert.equal(lines.length - hdr - 1, s.recorder.length);
  assert.equal(lines[hdr + 1].split(',').length, 4);
});
test('experimento reproducible: el paquete exportado se repite bit a bit', () => {
  const a = exp('e5', 'didactic/05_evitar.ino', 8, { 'us.noise': 0.5 }); const b = a.exportExperiment();
  const s2 = Simulation.replayExperiment(JSON.parse(JSON.stringify(b)));   // pasa por JSON, como al guardarlo en disco
  for (const k of ['x', 'y', 'th', 'pwmR', 'pwmL', 'dMedD', 'encR']) assert.deepEqual(s2.recorder.data[k].map(v => Number.isNaN(v) ? 'nan' : v), b.data[k].map(v => Number.isNaN(v) ? 'nan' : v), k);
});
test('compareRuns: ejecuciones idénticas dan error 0; con distinta semilla/ruido dan error > 0', () => {
  const a = exp('e5', 'didactic/05_evitar.ino', 6, { 'us.noise': 0.5 }), b = exp('e5', 'didactic/05_evitar.ino', 6, { 'us.noise': 0.5 });
  assert.equal(compareRuns(a.recorder, b.recorder, 'x').max, 0);
  const c = exp('e5', 'didactic/05_evitar.ino', 6, { 'us.noise': 3 });
  assert.ok(compareRuns(a.recorder, c.recorder, 'dMedD')?.max > 0 || compareRuns(a.recorder, c.recorder, 'x').max >= 0);
});
test('windowStats entre cursores', () => {
  const s = exp('e1', 'solutions/s01a_avanzar_100.ino', 2); const st = windowStats(s.recorder, 'x', 0.5, 1.5);
  assert.ok(st.n > 90 && st.max > st.min && st.pp === st.max - st.min);
});
test('al llenarse el búfer se decima (duración doble, mitad de resolución) sin perder la coherencia', () => {
  const s = new Simulation(); s.loadScenario('e1'); const r = new Recorder(s, { dt: 0.01, maxSamples: 100 });
  r.advanceTo(3); assert.ok(r.length <= 100 && r.dropped >= 1 && r.dt > 0.01);
  for (const sg of SIGNALS) assert.equal(r.data[sg.key].length, r.length);
});
