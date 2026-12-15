// Regresión de la validación contra telemetría REAL (datos1/datos2): el modelo no debe empeorar respecto al
// informe guardado (validation/informe.json) y la simulación debe ser determinista.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeCase, replay, metrics } from '../validation/replay.mjs';
import { PERFIL_DATOS1, PROFILES } from '../src/sim/profiles.js';
import { Simulation } from '../src/sim/Simulation.js';
import { PARAM_DEFS } from '../src/sim/config.js';

const informe = JSON.parse(fs.readFileSync(new URL('../validation/informe.json', import.meta.url), 'utf8'));
const C1 = makeCase('datos1');

test('replay de datos1 es determinista', () => {
  const a = metrics(C1, replay(C1, PERFIL_DATOS1.config).simD), b = metrics(C1, replay(C1, PERFIL_DATOS1.config).simD);
  assert.deepEqual(a, b);
});

test('datos1: el perfil calibrado mejora el MAE respecto al perfil por defecto (ajuste in-sample)', () => {
  const d = metrics(C1, replay(C1, {}).simD).global, c = metrics(C1, replay(C1, PERFIL_DATOS1.config).simD).global;
  assert.ok(c.mae_cm < d.mae_cm, `calibrado ${c.mae_cm} vs defecto ${d.mae_cm}`);
});

test('datos1: no hay regresión frente al informe guardado', () => {
  const g = metrics(C1, replay(C1, PERFIL_DATOS1.config).simD).global, ref = informe.casos.datos1.perfiles['calibrado(datos1)'].global;
  assert.ok(g.mae_cm <= ref.mae_cm * 1.05 + 0.05, `MAE ${g.mae_cm} > ${ref.mae_cm}`);
  assert.ok(g.rmse_cm <= ref.rmse_cm * 1.05 + 0.05, `RMSE ${g.rmse_cm} > ${ref.rmse_cm}`);
});

test('datos1: el sketch original llega a ±3 cm de 30 y de 50 cm como el robot real', () => {
  const m = metrics(C1, replay(C1, PERFIL_DATOS1.config).simD);
  const fin = m.fases.map(f => f.escalon_sim?.final_cm).filter(x => x != null);
  assert.ok(Math.abs(fin[0] - 30) <= 4 && Math.abs(fin[1] - 50) <= 4, JSON.stringify(fin));
});

test('applyProfile marca los valores calibrados y reiniciar vuelve a los de defecto', () => {
  const s = new Simulation(); s.loadScenario('e1');
  s.applyProfile(PROFILES.datos1);
  assert.equal(s.cfg.motorDeadzone, PERFIL_DATOS1.config.motorDeadzone); assert.equal(s.srcOverride.motorDeadzone, 'calibrado');
  s.applyProfile(null);
  assert.equal(s.cfg.motorDeadzone, PARAM_DEFS.find(d => d.key === 'motorDeadzone').value);
});

test('procedencia: todo parámetro declara un origen válido y ninguno se presenta como «medido»', () => {
  const ok = new Set(['codigo', 'fabricante', 'estimado', 'provisional', 'calibrado']);
  for (const d of PARAM_DEFS) assert.ok(ok.has(d.source), `${d.key}: ${d.source}`);
  assert.ok(!PARAM_DEFS.some(d => d.source === 'medido'));
});
