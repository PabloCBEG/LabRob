// Osciloscopio profesional: varias señales en carriles con escala automática, ventana temporal con zoom (rueda) y desplazamiento (arrastre),
// cursores A/B con diferencias y estadísticos, pausa, ejecución de referencia superpuesta con métricas, sincronía con la línea del programa,
// exportación CSV y paquete JSON reproducible. Preferencias persistentes (localStorage).
import { SIGNALS, SIGNAL_BY_KEY, Recorder, compareRuns, windowStats } from '../sim/recorder.js';

const COLORS = ['#4fc3f7', '#ffb74d', '#81c784', '#ce93d8', '#f06292', '#fff176', '#90a4ae', '#a1887f'];
const PREF = 'labrob.scope.v1';
const fmt = v => !Number.isFinite(v) ? '—' : Math.abs(v) >= 1000 ? v.toFixed(0) : Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(2);

export class Scope {
  constructor(canvas, sim, { onLine = () => {} } = {}) {
    this.sim = sim; this.canvas = canvas; this.onLine = onLine;
    const pref = (() => { try { return JSON.parse(localStorage.getItem(PREF)) || {}; } catch { return {}; } })();
    this.sel = pref.sel?.filter(k => SIGNAL_BY_KEY[k]) || ['dRealD', 'v', 'pwmR', 'pwmL'];
    this.win = pref.win ?? 20; this.live = true; this.t1 = 0; this.cA = null; this.cB = null; this.ref = null;
    this._build(); this._bind();
  }
  _save() { try { localStorage.setItem(PREF, JSON.stringify({ sel: this.sel, win: this.win })); } catch { /* sin almacenamiento */ } }
  _build() {
    const box = document.createElement('div'); box.className = 'scopebox';
    this.canvas.parentNode.insertBefore(box, this.canvas);
    const bar = document.createElement('div'); bar.className = 'scopebar';
    bar.innerHTML = `<details class="sigpick"><summary>Señales (${this.sel.length})</summary><div class="siglist">${SIGNALS.map((s, i) => `<label><input type="checkbox" data-k="${s.key}" ${this.sel.includes(s.key) ? 'checked' : ''}>${s.label} <small>${s.unit}</small></label>`).join('')}</div></details>
      <select class="winsel" title="Ventana temporal">${[2, 5, 10, 20, 60, 0].map(w => `<option value="${w}" ${w === this.win ? 'selected' : ''}>${w ? w + ' s' : 'todo'}</option>`).join('')}</select>
      <button data-a="live" title="Congelar / seguir">⏸ Congelar</button><button data-a="ref" title="Guardar la ejecución actual como referencia">Fijar referencia</button><button data-a="noref" hidden>Quitar ref.</button>
      <button data-a="csv" title="Exportar CSV con metadatos">CSV</button><button data-a="json" title="Paquete reproducible (JSON)">Experimento</button><button data-a="clr" title="Quitar cursores">Cursores ✕</button>`;
    const ro = document.createElement('div'); ro.className = 'scoperead';
    box.append(bar, this.canvas, ro); this.bar = bar; this.read = ro; this.box = box;
  }
  _bind() {
    const c = this.canvas;
    this.bar.querySelectorAll('input[data-k]').forEach(i => i.onchange = () => { this.sel = [...this.bar.querySelectorAll('input[data-k]:checked')].map(x => x.dataset.k).slice(0, 8); this.bar.querySelector('summary').textContent = `Señales (${this.sel.length})`; this._save(); this.draw(); });
    this.bar.querySelector('.winsel').onchange = e => { this.win = +e.target.value; this._save(); this.draw(); };
    this.bar.onclick = e => {
      const a = e.target.dataset?.a; if (!a) return;
      if (a === 'live') { this.live = !this.live; e.target.textContent = this.live ? '⏸ Congelar' : '▶ Seguir'; }
      if (a === 'ref') { this.ref = Recorder.fromBundle(JSON.parse(JSON.stringify(this.sim.recorder.toBundle()))); this.bar.querySelector('[data-a=noref]').hidden = false; }
      if (a === 'noref') { this.ref = null; e.target.hidden = true; }
      if (a === 'csv') this._download(`labrob_${this.sim.scenario?.id || 'exp'}.csv`, this.sim.recorder.toCSV(this.sel.length ? this.sel : undefined), 'text/csv');
      if (a === 'json') this._download(`labrob_${this.sim.scenario?.id || 'exp'}.json`, JSON.stringify(this.sim.exportExperiment()), 'application/json');
      if (a === 'clr') { this.cA = this.cB = null; }
      this.draw();
    };
    c.addEventListener('wheel', e => { e.preventDefault(); const f = e.deltaY > 0 ? 1.25 : 0.8; const span = this._span(); this.win = Math.max(0.5, Math.min(3600, span * f)); if (this.live) this.live = true; this._view = { t1: this.t1 }; this.bar.querySelector('.winsel').value = ''; this.draw(); }, { passive: false });
    let drag = null;
    c.addEventListener('pointerdown', e => { drag = { x: e.clientX, t1: this._t1(), moved: false }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 3) drag.moved = true; if (drag.moved) { this.live = false; this.bar.querySelector('[data-a=live]').textContent = '▶ Seguir'; this.t1 = drag.t1 - dx / this._plotW() * this._span(); this.draw(); } });
    c.addEventListener('pointerup', e => { if (drag && !drag.moved) { const t = this._xToT(e.clientX - c.getBoundingClientRect().left); if (e.shiftKey) this.cB = t; else { this.cA = t; this.onLine(Math.round(this.sim.recorder.at('linea', t))); } this.draw(); } drag = null; });
  }
  _download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
  _tEnd() { const r = this.sim.recorder; return r.t.length ? r.t[r.t.length - 1] : 0; }
  _span() { const r = this.sim.recorder; return this.win > 0 ? this.win : Math.max(1, this._tEnd() - (r.t[0] || 0)); }
  _t1() { return Math.max(this.live ? this._tEnd() : this.t1, Math.min(this._span(), 3600)); }   // el eje nunca muestra tiempos negativos
  _plotW() { return Math.max(10, this.canvas.clientWidth - 40); }
  _xToT(x) { return this._t1() - this._span() + (x - 36) / this._plotW() * this._span(); }

  draw() {
    const cv = this.canvas, dpr = Math.min(window.devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.font = '10px system-ui';
    const rec = this.sim.recorder; const keys = this.sel;
    if (rec.length < 2 || !keys.length) { g.fillStyle = '#8696ab'; g.fillText(keys.length ? 'Sin datos: ejecuta el programa' : 'Elige señales en «Señales»', 8, 16); this.read.textContent = ''; return; }
    const t1 = this._t1(), t0 = t1 - this._span(); if (!this.live) this.t1 = t1;
    const x0 = 36, pw = W - 40, laneH = (H - 14) / keys.length, tx = t => x0 + (t - t0) / (t1 - t0) * pw;
    const i0 = Math.max(0, lowerBound(rec.t, t0) - 1), i1 = Math.min(rec.t.length - 1, lowerBound(rec.t, t1) + 1);
    const stride = Math.max(1, Math.floor((i1 - i0) / (pw * 2)));
    keys.forEach((k, lane) => {
      const y0 = lane * laneH + 2, h = laneH - 4, col = COLORS[lane % COLORS.length], sg = SIGNAL_BY_KEY[k], V = rec.data[k];
      let lo = Infinity, hi = -Infinity; for (let i = i0; i <= i1; i += stride) { const v = V[i]; if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
      if (this.ref) for (let i = 0; i < this.ref.t.length; i += stride) { const v = this.ref.data[k][i]; if (this.ref.t[i] >= t0 && this.ref.t[i] <= t1 && Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
      if (!(hi > lo)) { lo = (Number.isFinite(lo) ? lo : 0) - 1; hi = lo + 2; } const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
      const ty = v => y0 + h - (v - lo) / (hi - lo) * h;
      g.strokeStyle = '#243040'; g.strokeRect(x0 + 0.5, y0 + 0.5, pw, h);
      g.fillStyle = '#8696ab'; g.fillText(fmt(hi), 2, y0 + 9); g.fillText(fmt(lo), 2, y0 + h - 1);
      // rejilla temporal
      const step = niceStep((t1 - t0) / 6); g.strokeStyle = '#1b2533'; for (let t = Math.ceil(t0 / step) * step; t < t1; t += step) { g.beginPath(); g.moveTo(tx(t), y0); g.lineTo(tx(t), y0 + h); g.stroke(); }
      const trace = (T, VV, ia, ib, dash) => { g.beginPath(); let pen = false; g.setLineDash(dash || []); for (let i = ia; i <= ib; i += stride) { const v = VV[i]; if (!Number.isFinite(v)) { pen = false; continue; } const x = tx(T[i]), y = ty(v); pen ? g.lineTo(x, y) : g.moveTo(x, y); pen = true; } g.stroke(); g.setLineDash([]); };
      if (this.ref) { g.strokeStyle = '#7f8c9a'; trace(this.ref.t, this.ref.data[k], Math.max(0, lowerBound(this.ref.t, t0) - 1), Math.min(this.ref.t.length - 1, lowerBound(this.ref.t, t1) + 1), [4, 3]); }
      g.strokeStyle = col; g.lineWidth = 1.4; trace(rec.t, V, i0, i1); g.lineWidth = 1;
      g.fillStyle = col; g.fillText(`${sg.label} [${sg.unit}]`, x0 + 4, y0 + 10);
      for (const [c, name] of [[this.cA, 'A'], [this.cB, 'B']]) if (c != null && c >= t0 && c <= t1) { g.strokeStyle = name === 'A' ? '#ff5252' : '#69f0ae'; g.beginPath(); g.moveTo(tx(c), y0); g.lineTo(tx(c), y0 + h); g.stroke(); const v = rec.at(k, c); g.fillStyle = name === 'A' ? '#ff8a80' : '#b9f6ca'; g.fillText(`${name}:${fmt(v)}`, Math.min(tx(c) + 3, W - 60), y0 + h - 3 - (name === 'B' ? 10 : 0)); }
    });
    g.fillStyle = '#8696ab'; const step = niceStep((t1 - t0) / 6); for (let t = Math.ceil(t0 / step) * step; t < t1; t += step) g.fillText(t.toFixed(step < 1 ? 1 : 0) + ' s', tx(t) - 8, H - 2);
    this._readout(keys);
  }
  _readout(keys) {
    const rec = this.sim.recorder; const p = [];
    if (this.cA != null) p.push(`A = ${this.cA.toFixed(3)} s (línea ${Math.round(rec.at('linea', this.cA))})`);
    if (this.cB != null) p.push(`B = ${this.cB.toFixed(3)} s`);
    if (this.cA != null && this.cB != null) {
      const [a, b] = this.cA < this.cB ? [this.cA, this.cB] : [this.cB, this.cA]; p.push(`Δt = ${(b - a).toFixed(3)} s (${(1 / Math.max(1e-9, b - a)).toFixed(2)} Hz)`);
      for (const k of keys) { const st = windowStats(rec, k, a, b), d = rec.at(k, this.cB) - rec.at(k, this.cA); if (st) p.push(`${k}: Δ=${fmt(d)} media=${fmt(st.media)} σ=${fmt(st.desv)} pp=${fmt(st.pp)}`); }
    }
    if (this.ref) for (const k of keys) { const m = compareRuns(this.ref, rec, k); if (m) p.push(`vs ref ${k}: MAE=${fmt(m.mae)} RMSE=${fmt(m.rmse)} máx=${fmt(m.max)}`); }
    this.read.textContent = p.length ? p.join('  ·  ') : 'Clic: cursor A · Mayús+clic: cursor B · rueda: zoom · arrastrar: desplazar';
  }
}
function lowerBound(a, x) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < x) lo = m + 1; else hi = m; } return lo; }
function niceStep(raw) { const p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }
