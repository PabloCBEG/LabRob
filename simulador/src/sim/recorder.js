// Registrador de experimentos: muestrea señales del simulador a periodo FIJO de tiempo virtual (determinista),
// exporta CSV con metadatos y paquetes JSON reproducibles, y compara ejecuciones. Módulo puro (sin DOM).
export const SIM_VERSION = '0.3';

/** Señales disponibles. get(sim) → número. Unidades en cm, s, grados salvo indicación. */
export const SIGNALS = [
  { key: 'x', label: 'Posición X', unit: 'cm', get: s => s.plant.pose.x },
  { key: 'y', label: 'Posición Y', unit: 'cm', get: s => s.plant.pose.y },
  { key: 'th', label: 'Orientación', unit: '°', get: s => s.plant.pose.th * 180 / Math.PI },
  { key: 'v', label: 'Velocidad lineal', unit: 'cm/s', get: s => s.plant.v },
  { key: 'om', label: 'Velocidad angular', unit: '°/s', get: s => s.plant.omega * 180 / Math.PI },
  { key: 'rpmR', label: 'RPM motor derecho', unit: 'rpm', get: s => s.plant.motors.R.rpm },
  { key: 'rpmL', label: 'RPM motor izquierdo', unit: 'rpm', get: s => s.plant.motors.L.rpm },
  { key: 'vR', label: 'Velocidad rueda derecha', unit: 'cm/s', get: s => s.plant.motors.R.w * s.cfg.wheelRadius },
  { key: 'vL', label: 'Velocidad rueda izquierda', unit: 'cm/s', get: s => s.plant.motors.L.w * s.cfg.wheelRadius },
  { key: 'pwmR', label: 'PWM derecho (con signo)', unit: '/255', get: s => s.plant.motors.R.dir * (s.plant.motors.R.pwmCmd || 0) },
  { key: 'pwmL', label: 'PWM izquierdo (con signo)', unit: '/255', get: s => s.plant.motors.L.dir * (s.plant.motors.L.pwmCmd || 0) },
  { key: 'encR', label: 'Pulsos encoder derecho', unit: 'flancos', get: s => s.plant.edgeTotal.R },
  { key: 'encL', label: 'Pulsos encoder izquierdo', unit: 'flancos', get: s => s.plant.edgeTotal.L },
  { key: 'dRealD', label: 'Distancia real sensor dcho.', unit: 'cm', get: s => s.hal.peek('d').trueDist ?? NaN },
  { key: 'dRealI', label: 'Distancia real sensor izdo.', unit: 'cm', get: s => s.hal.peek('i').trueDist ?? NaN },
  { key: 'dMedD', label: 'Distancia medida sensor dcho. (último disparo)', unit: 'cm', get: s => s.hal.lastMeas?.d ?? NaN },
  { key: 'dMedI', label: 'Distancia medida sensor izdo. (último disparo)', unit: 'cm', get: s => s.hal.lastMeas?.i ?? NaN },
  { key: 'colis', label: 'Colisiones acumuladas', unit: '', get: s => s.plant.collisions },
  { key: 'linea', label: 'Línea del programa en ejecución', unit: '', get: s => s.line || 0 },
  { key: 'tel1', label: 'Telemetría col. 2 (Serial3)', unit: '', get: s => s.lastTel?.[1] ?? NaN },
  { key: 'tel2', label: 'Telemetría col. 3', unit: '', get: s => s.lastTel?.[2] ?? NaN },
  { key: 'tel3', label: 'Telemetría col. 4 (consigna)', unit: '', get: s => s.lastTel?.[3] ?? NaN },
  { key: 'tel5', label: 'Telemetría col. 6 (señal de control 1)', unit: '', get: s => s.lastTel?.[5] ?? NaN },
  { key: 'tel6', label: 'Telemetría col. 7 (señal de control 2)', unit: '', get: s => s.lastTel?.[6] ?? NaN },
];
export const SIGNAL_BY_KEY = Object.fromEntries(SIGNALS.map(s => [s.key, s]));

export class Recorder {
  constructor(sim, { dt = 0.01, maxSamples = 60000 } = {}) { this.sim = sim; this.dt = dt; this.maxSamples = maxSamples; this.clear(); }
  clear() { this.t = []; this.data = Object.fromEntries(SIGNALS.map(s => [s.key, []])); this.next = 0; this.dropped = 0; }
  /** Llamar con el tiempo virtual (s) tras cada avance del reloj: toma las muestras que correspondan (periodo fijo → reproducible). */
  advanceTo(tSec) {
    while (this.next <= tSec + 1e-12) {
      if (this.t.length >= this.maxSamples) { this._decimate(); }
      this.t.push(+this.next.toFixed(9));
      for (const s of SIGNALS) this.data[s.key].push(s.get(this.sim));
      this.next += this.dt;
    }
  }
  _decimate() { // al llenarse, se conserva una de cada dos muestras (resolución a la mitad, duración doble)
    const keep = (a) => a.filter((_, i) => i % 2 === 0);
    this.t = keep(this.t); for (const k of Object.keys(this.data)) this.data[k] = keep(this.data[k]);
    this.dt *= 2; this.dropped++; this.next = this.t.length ? this.t[this.t.length - 1] + this.dt : 0;
  }
  get length() { return this.t.length; }
  /** Valor de la señal en el instante t (interpolación lineal) */
  at(key, t) {
    const T = this.t, V = this.data[key]; if (!T.length) return NaN;
    if (t <= T[0]) return V[0]; if (t >= T[T.length - 1]) return V[V.length - 1];
    let lo = 0, hi = T.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; }
    const a = V[lo], b = V[hi]; if (!Number.isFinite(a) || !Number.isFinite(b)) return a; return a + (b - a) * (t - T[lo]) / (T[hi] - T[lo]);
  }
  /** Metadatos para reproducir el experimento */
  meta() {
    const s = this.sim;
    return { simulador: SIM_VERSION, escenario: s.scenario?.id ?? null, reto: s.activeChallenge?.id ?? null, semilla: s.seed, perfil: s.profileId ?? 'defecto',
      modelo: s.cfg.model === 1 ? 'dinamico' : 'cinematico', periodo_muestreo_s: this.dt, config: { ...s.cfg }, programa: s.source };
  }
  /** CSV con cabecera de metadatos (líneas que empiezan por #) */
  toCSV(keys = SIGNALS.map(s => s.key)) {
    const m = this.meta(); const head = [`# LabRob experimento`, `# simulador=${m.simulador} escenario=${m.escenario} reto=${m.reto} semilla=${m.semilla} modelo=${m.modelo} perfil=${m.perfil}`,
      `# periodo_muestreo_s=${this.dt} muestras=${this.length}`, `# columnas: t[s]` + keys.map(k => `, ${k}[${SIGNAL_BY_KEY[k].unit}]`).join('')];
    const rows = this.t.map((t, i) => [t, ...keys.map(k => { const v = this.data[k][i]; return Number.isFinite(v) ? +v.toFixed(5) : ''; })].join(','));
    return head.join('\n') + '\n' + ['t', ...keys].join(',') + '\n' + rows.join('\n') + '\n';
  }
  /** Paquete JSON reproducible: metadatos + muestras */
  toBundle() { return { formato: 'labrob-experimento-1', meta: this.meta(), t: this.t, data: this.data }; }
  static fromBundle(b) { const r = new Recorder({}); r.dt = b.meta.periodo_muestreo_s; r.t = b.t; r.data = b.data; return r; }
}

/** Compara dos registros (referencia vs actual) para una señal: MAE, RMSE, error máx., sesgo sobre la rejilla de la referencia en su solape */
export function compareRuns(ref, cur, key) {
  const e = []; const t1 = cur.t[cur.t.length - 1] ?? 0;
  for (let i = 0; i < ref.t.length; i++) { if (ref.t[i] > t1) break; const a = ref.data[key][i], b = cur.at(key, ref.t[i]); if (Number.isFinite(a) && Number.isFinite(b)) e.push(b - a); }
  if (!e.length) return null; const ab = e.map(Math.abs);
  return { n: e.length, mae: ab.reduce((a, b) => a + b, 0) / e.length, rmse: Math.sqrt(e.reduce((a, b) => a + b * b, 0) / e.length), max: Math.max(...ab), sesgo: e.reduce((a, b) => a + b, 0) / e.length };
}
/** Estadísticos de una ventana [t0,t1] de una señal: mín, máx, media, desviación, pico a pico */
export function windowStats(rec, key, t0, t1) {
  const v = []; for (let i = 0; i < rec.t.length; i++) if (rec.t[i] >= t0 && rec.t[i] <= t1 && Number.isFinite(rec.data[key][i])) v.push(rec.data[key][i]);
  if (!v.length) return null; const mean = v.reduce((a, b) => a + b, 0) / v.length;
  return { n: v.length, min: Math.min(...v), max: Math.max(...v), media: mean, desv: Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length), pp: Math.max(...v) - Math.min(...v) };
}
