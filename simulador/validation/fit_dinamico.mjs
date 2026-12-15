// Calibración del modelo DINÁMICO con datos1.txt: 3 parámetros identificables con un ensayo frontal:
//   velocidad en vacío de la rueda, par de Coulomb (→ zona muerta emergente) y masa (→ transitorio).
// El resto (par de bloqueo, batería, inercias de rueda…) permanece provisional: NO identificable con estos datos.
import { makeCase, replay, metrics } from './replay.mjs';
const C1 = makeCase('datos1');
export const TAUC_FIJO = process.env.TAUC ? +process.env.TAUC : null;
export const DB = process.env.DB ? { dynDeadband: 1, motorDeadzone: +process.env.DB } : {};
export const toCfg = ([rpm, tauC, mass]) => ({ model: 1, ...DB, motorNoLoadRpm: rpm, motorFrictionTorque: TAUC_FIJO ?? tauC, robotMass: mass });
const cost = x => { if (x[0] < 50 || x[0] > 600 || x[1] < 0.001 || x[1] > 0.06 || x[2] < 0.2 || x[2] > 3) return 1e3; return metrics(C1, replay(C1, toCfg(x)).simD).global.rmse_cm; };
export function fit(x0 = [150, 0.01, 0.9], iters = 45) {
  let S = [x0, ...x0.map((v, i) => x0.map((w, j) => j === i ? w * 1.3 : w))].map(x => ({ x, f: cost(x) }));
  for (let k = 0; k < iters; k++) {
    S.sort((a, b) => a.f - b.f); const best = S[0], worst = S[S.length - 1];
    const c = x0.map((_, j) => S.slice(0, -1).reduce((s, p) => s + p.x[j], 0) / (S.length - 1));
    const pt = t => c.map((v, j) => v + t * (worst.x[j] - v)); const xr = pt(-1), fr = cost(xr);
    if (fr < best.f) { const xe = pt(-2), fe = cost(xe); S[S.length - 1] = fe < fr ? { x: xe, f: fe } : { x: xr, f: fr }; }
    else if (fr < S[S.length - 2].f) S[S.length - 1] = { x: xr, f: fr };
    else { const xc = pt(0.5), fc = cost(xc); if (fc < worst.f) S[S.length - 1] = { x: xc, f: fc }; else S = S.map((p, i) => i === 0 ? p : (() => { const x = p.x.map((v, j) => best.x[j] + 0.5 * (v - best.x[j])); return { x, f: cost(x) }; })()); }
  }
  S.sort((a, b) => a.f - b.f); return S[0];
}
if (import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const t0 = Date.now(); const b = fit(); console.log('rpm vacío, τ Coulomb, masa', b.x.map(v => +v.toFixed(4)), 'rmse', +b.f.toFixed(3), 's', (Date.now() - t0) / 1000);
  console.log(JSON.stringify(metrics(C1, replay(C1, toCfg(b.x)).simD), null, 1));
}
