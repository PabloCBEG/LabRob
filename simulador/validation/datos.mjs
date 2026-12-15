// Lectura de la telemetría REAL del laboratorio (datos*.txt) y utilidades de comparación.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export function loadTelemetry(name) {
  const rows = fs.readFileSync(path.join(root, name), 'latin1').trim().split(/\r?\n/).map(l => l.trim().split(/\s+/).map(Number)).filter(r => r.length >= 6 && r.every(Number.isFinite));
  let t = 0; return rows.map(r => ({ t: (t += r[0]) / 1000, cols: r }));
}
/** Interpola la serie (t,v) en el instante x */
export function interp(series, x) {
  let lo = 0, hi = series.length - 1; if (x <= series[0].t) return series[0].v; if (x >= series[hi].t) return series[hi].v;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (series[m].t <= x) lo = m; else hi = m; }
  const a = series[lo], b = series[hi]; return a.v + (b.v - a.v) * (x - a.t) / (b.t - a.t || 1);
}
export const rms = a => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length);
