// Calibración del motor con datos1.txt (Nelder-Mead sobre RMSE de la distancia medida).
// Parámetros identificables con estos datos: velocidad lineal a PWM 255 (vmax = r·ω, el radio de rueda NO es identificable
// por separado), zona muerta del PWM y constante de tiempo del motor. Con noise fijo y semilla fija.
import { makeCase, replay, metrics } from './replay.mjs';
const C1 = makeCase('datos1');
const R = 3.25; // radio provisional (solo para convertir vmax→rpm; el producto r·ω es lo identificado)
const toCfg = ([vmax, dz, tau]) => ({ motorMaxRpm: vmax / R * 60 / (2 * Math.PI), motorDeadzone: dz, motorTau: tau });
const cost = x => { if (x[0] < 5 || x[1] < 0 || x[1] > 120 || x[2] < 0.01 || x[2] > 1.5) return 1e3; const m = metrics(C1, replay(C1, toCfg(x)).simD); return m.global.rmse_cm; };
export function fit(x0 = [30, 30, 0.15], iters = 60) {
  let S = [x0, ...x0.map((v, i) => x0.map((w, j) => j === i ? w * 1.3 + 1 : w))].map(x => ({ x, f: cost(x) }));
  for (let k = 0; k < iters; k++) {
    S.sort((a, b) => a.f - b.f); const best = S[0], worst = S[S.length - 1];
    const c = x0.map((_, j) => S.slice(0, -1).reduce((s, p) => s + p.x[j], 0) / (S.length - 1));
    const pt = (t) => c.map((v, j) => v + t * (worst.x[j] - v));
    const xr = pt(-1), fr = cost(xr);
    if (fr < best.f) { const xe = pt(-2), fe = cost(xe); S[S.length - 1] = fe < fr ? { x: xe, f: fe } : { x: xr, f: fr }; }
    else if (fr < S[S.length - 2].f) S[S.length - 1] = { x: xr, f: fr };
    else { const xc = pt(0.5), fc = cost(xc); if (fc < worst.f) S[S.length - 1] = { x: xc, f: fc }; else S = S.map((p, i) => i === 0 ? p : (() => { const x = p.x.map((v, j) => best.x[j] + 0.5 * (v - best.x[j])); return { x, f: cost(x) }; })()); }
  }
  S.sort((a, b) => a.f - b.f); return S[0];
}
if (import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const t0 = Date.now(); const b = fit(); console.log('vmax cm/s, zona muerta, tau', b.x.map(v => +v.toFixed(3)), 'rmse', +b.f.toFixed(3), 's', (Date.now() - t0) / 1000);
  console.log(JSON.stringify(metrics(C1, replay(C1, toCfg(b.x)).simD), null, 1));
}
