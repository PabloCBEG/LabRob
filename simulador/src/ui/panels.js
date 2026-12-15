// Paneles de información: sensores, motores, variables, parámetros, retos, consola y osciloscopio.
import { PARAM_DEFS } from '../sim/config.js';
import { PROFILES } from '../sim/profiles.js';
import { SCENARIOS } from '../sim/scenarios.js';

const f = (v, d = 1) => (v == null || Number.isNaN(v) ? '—' : Number(v).toFixed(d));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const STATUS_TXT = { ok: 'eco válido', sin_eco: 'sin eco (fuera de alcance)', incidencia: 'eco perdido (incidencia oblicua)', cerca: 'demasiado cerca (<2 cm)' };

export class Panels {
  constructor(sim, ui) {
    this.sim = sim; this.ui = ui;
    this.el = { sensors: document.getElementById('tabSensors'), motors: document.getElementById('tabMotors'), vars: document.getElementById('tabVars'), chal: document.getElementById('tabChallenges'), params: document.getElementById('tabParams') };
    this.prevVars = {};
    this._buildSensors(); this._buildMotors(); this._buildParams();
  }

  /* ---- sensores */
  _buildSensors() {
    const mk = (key, name, pins) => `<div class="card" id="us-${key}"><h4>${name}<span class="st" data-f="status">—</span></h4>
      <div class="bar"><i data-f="bar"></i><b data-f="barMeas"></b></div>
      <div class="kv"><span>Distancia real (geométrica)</span><span data-f="real">—</span><span>Distancia medida (último disparo)</span><span data-f="meas">—</span><span>Eco (pulseIn)</span><span data-f="echo">—</span><span>÷58 → lo que calcula el código</span><span data-f="code">—</span><span>Error medido − real</span><span data-f="err">—</span><span>Disparos / hace</span><span data-f="cnt">—</span><span>Pines</span><span>${pins}</span><span>Obstáculo</span><span data-f="obs">—</span></div></div>`;
    this.el.sensors.innerHTML = mk('d', 'Ultrasonidos «derecho»', 'TRIG 28 · ECHO 26') + mk('i', 'Ultrasonidos «izquierdo»', 'TRIG 24 · ECHO 22') +
      `<div class="card"><h4>Ruido de medición</h4><div class="param" style="border:0"><label>Desviación típica σ (cm) <small style="display:block">0 = sensor ideal; el real fluctúa ±0.3 cm o más</small></label><input type="number" id="noiseQuick" step="0.1" min="0" max="5"></div>
      <div class="param" style="border:0"><label>Umbral de «obstáculo detectado» (cm)</label><input type="number" id="thrQuick" step="1" min="5" max="200" value="25"></div></div>`;
    this.el.sensors.querySelector('#noiseQuick').addEventListener('change', e => this.ui.setParam('us.noise', +e.target.value));
    this.el.sensors.querySelector('#thrQuick').addEventListener('change', e => this.sim.setConfig({ eventThresholdCm: +e.target.value }));
  }
  _updSensors() {
    const sim = this.sim, cfg = sim.cfg;
    const q = this.el.sensors.querySelector('#noiseQuick'); if (document.activeElement !== q) q.value = cfg['us.noise'];
    for (const key of ['d', 'i']) {
      const root = this.el.sensors.querySelector('#us-' + key); const $ = n => root.querySelector(`[data-f=${n}]`);
      const off = key === 'i' && !cfg['us.leftEnabled'];
      root.style.opacity = off ? 0.45 : 1;
      const p = sim.hal.peek(key), last = sim.hal.sensors[key].last;
      $('status').className = 'st ' + (off ? '' : p.status); $('status').textContent = off ? 'no instalado' : STATUS_TXT[p.status];
      $('real').textContent = p.trueDist != null && p.status !== 'incidencia' ? f(p.trueDist) + ' cm' : '—';
      const maxBar = 200; $('bar').style.width = Math.min(100, (p.trueDist ?? maxBar) / maxBar * 100) + '%';
      $('bar').style.background = p.status === 'ok' ? '' : '#7b8aa0';
      if (last && last.status !== 'sin_eco') { $('barMeas').style.left = Math.min(100, last.measDist / maxBar * 100) + '%'; $('barMeas').style.display = ''; } else $('barMeas').style.display = 'none';
      if (last) {
        $('meas').textContent = last.status === 'ok' || last.status === 'cerca' ? f(last.measDist, 2) + ' cm' : STATUS_TXT[last.status];
        $('echo').textContent = f(last.echoUs, 0) + ' µs';
        $('code').textContent = f(last.echoUs / 58, 1) + ' cm';
        $('err').textContent = last.trueDist != null && last.measDist != null ? (last.measDist - last.trueDist >= 0 ? '+' : '') + f(last.measDist - last.trueDist, 2) + ' cm' : '—';
        $('cnt').textContent = `${sim.hal.sensors[key].count} / ${f(sim.timeS - last.t / 1e6, 2)} s`;
        $('obs').textContent = last.hit?.obstacle?.label || last.hit?.obstacle?.kind || '—';
      } else { ['meas', 'echo', 'code', 'err', 'obs'].forEach(n => ($(n).textContent = '—')); $('cnt').textContent = '0'; }
    }
  }

  /* ---- motores */
  _buildMotors() {
    const m = (k, n, pins) => `<div class="card" id="mt-${k}"><h4>${n}<span class="st" data-f="mode">—</span></h4><div class="kv">
      <span>PWM (${pins.en})</span><span data-f="pwm">—</span><span>Sentido (${pins.a}/${pins.b})</span><span data-f="dir">—</span>
      <span>Velocidad angular</span><span data-f="rpm">—</span><span>Velocidad lineal de la rueda</span><span data-f="v">—</span>
      <span>Ángulo acumulado</span><span data-f="ang">—</span><span>Flancos de encoder (ISR)</span><span data-f="enc">—</span></div></div>`;
    this.el.motors.innerHTML = m('R', 'Motor derecho (ENA)', { en: 'pin 10', a: 'IN1 9', b: 'IN2 8' }) + m('L', 'Motor izquierdo (ENB)', { en: 'pin 5', a: 'IN3 7', b: 'IN4 6' }) +
      `<div class="card"><h4>Robot (modelo cinemático)</h4><div class="kv" id="chassisKv"></div></div><div class="card"><h4>Últimas órdenes a los pines</h4><div id="cmdlog" style="font:11px/1.5 var(--mono);color:#9fb0c6;max-height:140px;overflow:auto"></div></div>`;
  }
  _updMotors() {
    const p = this.sim.plant, hal = this.sim.hal;
    for (const s of ['R', 'L']) {
      const root = this.el.motors.querySelector('#mt-' + s); const $ = n => root.querySelector(`[data-f=${n}]`); const m = p.motors[s];
      $('mode').className = 'st ' + m.mode; $('mode').textContent = m.mode;
      $('pwm').textContent = `${m.pwmCmd ?? 0} / 255`; $('dir').textContent = m.dir > 0 ? 'adelante' : m.dir < 0 ? 'atrás' : '—';
      $('rpm').textContent = f(m.rpm, 1) + ' rpm'; $('v').textContent = f(m.w * this.sim.cfg.wheelRadius, 1) + ' cm/s';
      $('ang').textContent = f(m.ang * 180 / Math.PI, 0) + '°'; $('enc').textContent = `${p.edgeTotal[s]} (${hal.isrCount[s]})`;
    }
    const q = p.pose;
    this.el.motors.querySelector('#chassisKv').innerHTML = `<span>Posición x, y</span><span>${f(q.x)}, ${f(q.y)} cm</span><span>Orientación θ</span><span>${f(q.th * 180 / Math.PI, 1)}°</span><span>Velocidad lineal v</span><span>${f(p.v)} cm/s</span><span>Velocidad angular ω</span><span>${f(p.omega * 180 / Math.PI)} °/s</span><span>Recorrido</span><span>${f(p.odometer, 0)} cm</span><span>Colisiones</span><span>${p.collisions}</span><span>Tiempo simulado</span><span>${f(this.sim.timeS, 2)} s</span>`;
    const log = hal.cmdLog.slice(-8).reverse().map(c => `${(c.t / 1e6).toFixed(3)}s  ${c.name}(${c.pin}) = ${c.v}`).join('<br>');
    this.el.motors.querySelector('#cmdlog').innerHTML = log || '—';
  }

  /* ---- variables */
  _updVars() {
    const r = this.sim.runner; if (!r) { this.el.vars.innerHTML = '<p class="hint">Carga un programa.</p>'; return; }
    const g = r.globals(); const meta = r.meta; let h = `<div class="hint" style="margin-bottom:6px">Línea activa: <b>${this.sim.line || '—'}</b> · fase: ${r.phase} · iteraciones de loop(): ${r.loopCount}</div><table class="vars"><tr><th>Global</th><th>tipo</th><th>valor</th></tr>`;
    const fmt = v => Array.isArray(v) ? '[' + v.join(', ') + ']' : typeof v === 'number' ? (Number.isInteger(v) ? v : Number(v.toPrecision(7))) : JSON.stringify(v);
    const TN = { i16: 'int', u16: 'unsigned int', i32: 'long', u32: 'unsigned long', f32: 'float', str: 'String', bool: 'bool', i8: 'char', u8: 'byte' };
    for (const [k, v] of Object.entries(g)) { const ch = JSON.stringify(v) !== JSON.stringify(this.prevVars[k]); h += `<tr class="${ch ? 'chg' : ''}"><td>${esc(k)}</td><td class="t">${TN[meta.globals[k]?.type] || ''}</td><td>${esc(fmt(v))}</td></tr>`; }
    h += '</table>';
    for (const loc of r.frames().reverse()) { h += `<div class="group-title">Locales en ${esc(loc.fn)}()</div><table class="vars">`; for (const [k, v] of Object.entries(loc.vars)) h += `<tr><td>${esc(k)}</td><td class="t">${TN[meta.locals[loc.fn]?.[k]] || ''}</td><td>${esc(fmt(v))}</td></tr>`; h += '</table>'; }
    this.el.vars.innerHTML = h; this.prevVars = JSON.parse(JSON.stringify(g));
  }

  /* ---- parámetros */
  _buildParams() {
    const groups = {}; for (const d of PARAM_DEFS) (groups[d.group] ||= []).push(d);
    let h = `<p class="hint">Cada valor indica su origen: <span class="badge codigo">código</span> de los .ino, <span class="badge fabricante">fabricante</span> hoja de datos, <span class="badge calibrado">calibrado</span> identificado indirectamente con telemetría real, <span class="badge estimado">estimado</span> deducido de la foto o por criterio de ingeniería, <span class="badge provisional">provisional</span> sin respaldo (medir en el robot real). Ningún valor es «medido» directamente todavía.</p>
    <div class="param"><label for="profSel">Perfil de motor</label><select id="profSel"><option value="defecto">Por defecto (provisional)</option>${Object.values(PROFILES).map(p => `<option value="${p.id}">Calibrado con ${p.fuente}</option>`).join('')}</select><small>El perfil calibrado se ajustó con un solo experimento (ver docs/VALIDACION.md); no garantiza equivalencia física.</small></div>`;
    for (const [g, list] of Object.entries(groups)) {
      h += `<div class="group-title">${g}</div>`;
      for (const d of list) {
        const isPin = d.key.startsWith('pin.');
        h += `<div class="param"><label for="p_${d.key}">${esc(d.label)}<span class="badge ${this.sim.srcOverride?.[d.key] || d.source}">${(() => { const o = this.sim.srcOverride?.[d.key] || d.source; return o === 'codigo' ? 'código' : o; })()}</span></label>
          <input type="number" id="p_${d.key}" data-key="${d.key}" value="${d.value}" ${d.step ? `step="${d.step}"` : ''} ${d.min != null ? `min="${d.min}"` : ''} ${d.max != null ? `max="${d.max}"` : ''} ${isPin ? 'disabled' : ''}>
          <small>${esc(d.unit ? d.unit + ' · ' : '')}${esc(d.note || '')}</small></div>`;
      }
    }
    h += `<div style="margin-top:10px"><button id="btnParamReset">Valores por defecto</button></div>`;
    this.el.params.innerHTML = h;
    this.el.params.addEventListener('change', e => { const k = e.target.dataset?.key; if (k) this.ui.setParam(k, parseFloat(e.target.value)); });
    this.el.params.querySelector('#btnParamReset').onclick = () => { this.ui.resetParams(); this.sim.srcOverride = {}; this.el.params.querySelector('#profSel').value = 'defecto'; this._buildParams(); };
    this.el.params.querySelector('#profSel').onchange = e => { this.sim.applyProfile(PROFILES[e.target.value] || null); this._buildParams(); this.el.params.querySelector('#profSel').value = this.sim.profileId; };
  }
  syncParams() { for (const d of PARAM_DEFS) { const i = this.el.params.querySelector(`[data-key="${d.key}"]`); if (i && document.activeElement !== i) i.value = this.sim.cfg[d.key]; } }

  /* ---- retos */
  buildChallenges() {
    const sc = this.sim.scenario; if (!sc) return;
    let h = `<div class="card"><h4>${esc(sc.title)}</h4><p style="margin:0 0 6px">${esc(sc.description)}</p></div>`;
    h += (sc.challenges || []).map(c => `<div class="chal ${this.sim.activeChallenge === c ? 'on' : ''}" data-id="${c.id}"><span class="st" data-st="${c.id}">pendiente</span><div class="ttl">${esc(c.title)}</div><div class="hint">${esc(c.hint || '')}</div><div class="hint" data-msg="${c.id}"></div></div>`).join('');
    const ex = this.ui.examples.find(e => e.id === sc.example); if (ex) h += `<p class="hint">Programa sugerido: <a href="#" id="loadSuggested">${esc(ex.title)}</a></p>`;
    this.el.chal.innerHTML = h;
    this.el.chal.querySelectorAll('.chal').forEach(n => n.onclick = () => { this.sim.setChallenge(n.dataset.id); this.buildChallenges(); });
    const a = this.el.chal.querySelector('#loadSuggested'); if (a) a.onclick = e => { e.preventDefault(); this.ui.loadExample(sc.example); };
  }
  _updChallenges() {
    const r = this.sim.challengeResult, c = this.sim.activeChallenge; if (!c) return;
    const st = this.el.chal.querySelector(`[data-st="${c.id}"]`); const msg = this.el.chal.querySelector(`[data-msg="${c.id}"]`);
    if (!st) return; const card = st.closest('.chal');
    st.textContent = r?.done ? '✔ superado' : r?.fail ? '✖ fallido' : 'en curso'; st.className = 'st ' + (r?.done ? 'ok' : r?.fail ? 'cerca' : ''); card.classList.toggle('done', !!r?.done);
    if (msg) msg.textContent = r?.msg || '';
  }

  update() { this._updSensors(); this._updMotors(); this._updChallenges(); }
  updateSlow() { this._updVars(); this.syncParams(); }
}

/* ---- osciloscopio (como telemetria.m: sensores arriba, actuadores abajo) ---- */
export function drawScope(canvas, sim) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2); const W = canvas.clientWidth, H = canvas.clientHeight; if (!W || !H) return;
  if (canvas.width !== W * dpr) { canvas.width = W * dpr; canvas.height = H * dpr; }
  const g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const data = sim.telemetry; g.fillStyle = '#8696ab'; g.font = '10px system-ui';
  if (data.length < 2) { g.fillText('Telemetría (Serial3): imprime líneas numéricas «dt d1 d2 ref modo u1 u2»', 8, 16); return; }
  const n = data[0].cols.length; const t1 = data[data.length - 1].t, t0 = Math.max(data[0].t, t1 - 20);
  const pts = data.filter(d => d.t >= t0);
  const top = [1, 2, 3].filter(i => i < n), bot = [5, 6, 7].filter(i => i < n);
  const colors = ['#4fc3f7', '#ffb74d', '#81c784'];
  const panel = (y0, h, idx, title) => {
    let lo = Infinity, hi = -Infinity; for (const d of pts) for (const i of idx) { lo = Math.min(lo, d.cols[i]); hi = Math.max(hi, d.cols[i]); }
    if (!(hi > lo)) { hi = lo + 1; } const pad = (hi - lo) * 0.1; lo -= pad; hi += pad;
    g.strokeStyle = '#243040'; g.strokeRect(30.5, y0 + 0.5, W - 36, h - 2);
    g.fillStyle = '#8696ab'; g.fillText(title, 34, y0 + 11); g.fillText(hi.toFixed(0), 2, y0 + 10); g.fillText(lo.toFixed(0), 2, y0 + h - 4);
    idx.forEach((i, k) => { g.strokeStyle = colors[k % 3]; g.beginPath(); pts.forEach((d, j) => { const x = 30 + ((d.t - t0) / Math.max(1e-6, t1 - t0)) * (W - 36); const y = y0 + h - 2 - ((d.cols[i] - lo) / (hi - lo)) * (h - 6); j ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.fillStyle = colors[k % 3]; g.fillText('col ' + (i + 1), W - 44, y0 + 11 + k * 10); });
  };
  panel(2, H / 2 - 2, top, 'sensores / referencia'); panel(H / 2 + 2, H / 2 - 4, bot, 'actuadores (PWM)');
}

export class Log {
  constructor(el) { this.el = el; this.filters = { serial: true, sys: true }; this.serialBuf = ''; this.serialNode = null; this.count = 0; }
  _scroll() { const e = this.el; if (e.scrollHeight - e.scrollTop - e.clientHeight < 60) e.scrollTop = e.scrollHeight; }
  _trim() { while (this.el.childNodes.length > 600) this.el.removeChild(this.el.firstChild); }
  sys(level, msg, t) { const d = document.createElement('div'); d.className = 'l-' + level + ' sys'; d.hidden = !this.filters.sys; d.innerHTML = `<span class="ts">${t != null ? (t / 1e6).toFixed(2) + 's' : ''}</span>${esc(msg)}`; this.el.appendChild(d); this._trim(); this._scroll(); }
  serial(str, t) {
    this.serialBuf += str; let k;
    while ((k = this.serialBuf.indexOf('\n')) >= 0) {
      const line = this.serialBuf.slice(0, k).replace(/\r$/, ''); this.serialBuf = this.serialBuf.slice(k + 1);
      const d = document.createElement('div'); d.className = 'l-serial serial'; d.hidden = !this.filters.serial; d.innerHTML = `<span class="ts">${(t / 1e6).toFixed(2)}s</span>${esc(line)}`; this.el.appendChild(d); this._trim(); this._scroll();
    }
  }
  clear() { this.el.innerHTML = ''; this.serialBuf = ''; }
  setFilter(k, v) { this.filters[k] = v; this.el.querySelectorAll(k === 'serial' ? '.serial' : '.sys').forEach(n => (n.hidden = !v)); }
}
