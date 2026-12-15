// Validación por REPETICIÓN (replay) de una prueba real (datos*.txt) con el sketch ORIGINAL correspondiente.
// Las referencias de control (col. 4) se reenvían por Serial3 en los mismos instantes. Se ejecuta el mismo .ino en el simulador, con las
// mismas referencias en los mismos instantes y la misma distancia inicial, y se compara la distancia medida.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { Simulation } from '../src/sim/Simulation.js';
import { loadTelemetry, interp, rms } from './datos.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
export const CASES = {
  datos1: { file: 'datos1.txt', sketch: 'modo1.ino', scenario: 'lab-frontal', col: 2 },
  datos2: { file: 'datos2.txt', sketch: 'modo2.ino', scenario: 'lab-frontal', col: 2 },
};
export function makeCase(name) {
  const C = CASES[name]; const real = loadTelemetry(C.file);
  const SRC = fs.readFileSync(path.join(here, '..', 'examples', 'original', C.sketch), 'utf8');
  const refChanges = []; for (let i = 1; i < real.length; i++) if (real[i].cols[3] !== real[i - 1].cols[3]) refChanges.push({ t: real[i - 1].t, ref: real[i].cols[3] });
  return { ...C, name, real, SRC, refChanges };
}
export function replay(C, config = {}, { seed = 1 } = {}) {
  const { real, SRC, refChanges, col } = C;
  const s = new Simulation({ config: { 'us.noise': 0.3, ...config }, seed });
  s.loadScenario(C.scenario);
  // coloca el robot para que la distancia verdadera inicial coincida con la primera medida real (col. 3)
  const d0 = real[0].cols[col];
  const err = s.hal.peek('d').trueDist - d0;
  s.scenario = { ...s.scenario, start: { ...s.scenario.start, x: s.scenario.start.x + err } };
  const log = []; let buf = '';
  s.on('serial', ({ str, t }) => { buf += str; let k; while ((k = buf.indexOf('\n')) >= 0) { const c = buf.slice(0, k).trim().split(/\s+/).map(Number); buf = buf.slice(k + 1); if (c.length >= 5 && c.every(Number.isFinite)) log.push({ t: t / 1e6, cols: c }); } });
  s.load(SRC); s.run();
  const todo = refChanges.slice();
  const end = real[real.length - 1].t;
  s.runVirtual(end + 2, { stopWhen: x => { while (todo.length && x.timeS >= todo[0].t) { x.sendSerial(String(todo.shift().ref)); } return false; } });
  const simD = log.map(r => ({ t: r.t, v: r.cols[col] }));
  return { sim: s, simD };
}

const med = a => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
/** Respuesta a escalón de una serie [{t,v}] tras el instante t0 hacia la referencia ref: sobreimpulso y tiempo de establecimiento (±tol cm) */
function escalon(serie, t0, t1, ref, tol = 3) {
  const seg = serie.filter(r => r.t >= t0 && r.t <= t1); if (seg.length < 5) return null;
  const v0 = seg[0].v, dir = Math.sign(ref - v0) || 1;
  const over = Math.max(0, ...seg.map(r => dir * (r.v - ref)));
  let ts = null; for (let i = seg.length - 1; i >= 0; i--) if (Math.abs(seg[i].v - ref) > tol) { ts = i === seg.length - 1 ? null : seg[i + 1].t - t0; break; } if (ts === null && Math.abs(seg[seg.length - 1].v - ref) <= tol && seg.every(r => Math.abs(r.v - ref) <= tol)) ts = 0;
  return { sobreimpulso_cm: +over.toFixed(1), establecimiento_s: ts === null ? 'no establece' : +ts.toFixed(1), final_cm: +seg[seg.length - 1].v.toFixed(1) };
}
/**
 * Métricas de la distancia medida (col. `col`): sim vs real. Errores en cm. `rmse` es sensible a lecturas atípicas del sensor
 * real (ecos perdidos, intervenciones del operador): se acompaña de MAE, mediana y máximo.
 */
export function metrics(C, simD) {
  const { real, refChanges, col } = C;
  const realD = real.map(r => ({ t: r.t, v: r.cols[col] }));
  const stat = rows => { const e = rows.map(r => interp(simD, r.t) - r.v); const ab = e.map(Math.abs); return { n: e.length, mae_cm: +(ab.reduce((a, b) => a + b, 0) / e.length).toFixed(2), rmse_cm: +rms(e).toFixed(2), mediana_abs_cm: +med(ab).toFixed(2), max_cm: +Math.max(...ab).toFixed(1), sesgo_cm: +(e.reduce((a, b) => a + b, 0) / e.length).toFixed(2) }; };
  const out = { global: stat(realD.filter(r => r.t > 0.5)), fases: [] };
  const edges = [0, ...refChanges.map(c => c.t), real[real.length - 1].t];
  for (let k = 0; k < edges.length - 1; k++) {
    const rows = realD.filter(r => r.t > edges[k] + 0.5 && r.t <= edges[k + 1]); if (!rows.length) continue;
    const ref = real.find(r => r.t >= edges[k + 1] - 1e-9)?.cols[3] ?? real[0].cols[3], refFase = k === 0 ? real[0].cols[3] : refChanges[k - 1].ref;
    const f = { desde_s: +edges[k].toFixed(1), hasta_s: +edges[k + 1].toFixed(1), referencia_cm: refFase, ...stat(rows) };
    if (k > 0) { f.escalon_real = escalon(realD, edges[k], edges[k + 1], refFase); f.escalon_sim = escalon(simD, edges[k], edges[k + 1], refFase); }
    out.fases.push(f);
  }
  return out;
}
