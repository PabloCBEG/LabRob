// Aplicación: une simulación, escena 3D, editor y paneles.
import { Simulation, SCENARIOS, CompileError } from '../sim/Simulation.js';
import { PARAM_DEFS, makeConfig } from '../sim/config.js';
import { Scene3D } from './scene3d.js';
import { CodeEditor } from './editor.js';
import { BlockEditor } from './blocks.js';
import { Panels, Log } from './panels.js';
import { Scope } from './scope.js';
import { COMPONENTS } from './components.js';

const $ = id => document.getElementById(id);
const SCEN_OF = { 'original/modo1.ino': 'lab-frontal', 'original/modo2.ino': 'lab-frontal', 'original/modo3.ino': 'lab-lateral', 'original/modo4.ino': 'lab-lateral', 'original/modo4_.ino': 'lab-lateral', 'original/modo5.ino': 'e1', 'original/modo6.ino': 'e1',
  'didactic/01_avanzar.ino': 'e1', 'didactic/02_arco.ino': 'e2', 'didactic/03_medir.ino': 'e3', 'didactic/04_detener_20cm.ino': 'e4', 'didactic/05_evitar.ino': 'e5', 'didactic/06_laberinto.ino': 'e6' };
const GEOM_KEYS = /^(wheel|track|chassis|caster|us\.(mount|separation|forward|height|sideOffset|leftEnabled))/;

class App {
  constructor() {
    this.sim = new Simulation(); this.examples = []; this.currentExample = null; this.dirty = false;
    this.log = new Log($('log'));
    this.editor = new CodeEditor($('editor'), { onBreakpoint: n => this.sim.toggleBreakpoint(n), onChange: () => { this.dirty = true; $('compileMsg').textContent = 'sin compilar'; $('compileMsg').className = 'hint'; } });
    this.scene = new Scene3D($('viewport'), this.sim, { onSelectComponent: id => this.showInspector(id), onSelectObstacle: id => this.refreshObstacleFields(id) });
    this.panels = new Panels(this.sim, this);
    this.sim.on('breakpoints', l => this.editor.setBreakpoints(l));
    this.scope = new Scope($('scope'), this.sim, { onLine: n => { if (n > 0) this.editor.setActiveLine(n); } });
    this._bindSim(); this._bindUi(); this._restorePrefs();
  }

  async init() {
    const idx = await (await fetch('examples/index.json')).json(); this.examples = idx.programs;
    const sel = $('exampleSel'); let grp = null, og = null;
    for (const p of this.examples) { if (p.group !== grp) { og = document.createElement('optgroup'); og.label = p.group; sel.appendChild(og); grp = p.group; } const o = document.createElement('option'); o.value = p.id; o.textContent = p.title; og.appendChild(o); }
    const ss = $('scenarioSel'); for (const s of SCENARIOS) { const o = document.createElement('option'); o.value = s.id; o.textContent = s.title; ss.appendChild(o); }
    ss.value = 'lab-frontal';
    await this.setScenario('lab-frontal', false);
    await this.loadExample('original/modo1.ino', false);
    this.scene.setFollow(true); this.scene.setView('orbital');
    this.log.sys('info', 'Simulador listo. Pulsa «Ejecutar». El programa .ino se transpila y ejecuta sin modificarlo.');
    this._loop();
  }

  /* ---------- simulación ---------- */
  _bindSim() {
    this.sim.on('event', e => this.log.sys(e.level, e.msg, e.t));
    this.sim.on('serial', e => this.log.serial(e.str, e.t));
    this.sim.on('state', s => {
      const chip = $('stateChip'); chip.className = 'chip ' + s; chip.textContent = { idle: 'listo', running: 'ejecutando', paused: 'en pausa', error: 'error', finished: 'terminado' }[s] || s;
      if (s === 'idle') { this.editor.setActiveLine(0); this.scene.clearTrail(); }
      if (s === 'error') this.log.sys('error', 'Ejecución detenida por un error.');
    });
  }
  async setScenario(id, loadSuggested = true) {
    const sc = this.sim.loadScenario(id); $('scenarioSel').value = id;
    this.scene.rebuildRobot(); this.scene.frameWorld(); this.scene.clearTrail(); this.scene.setView(this.scene.view || 'orbital'); this.scene.selectObstacle(null);
    this.panels.buildChallenges(); this.log.sys('info', `Escenario: ${sc.title}. Montaje de sensores: ${this.sim.cfg['us.mount'] ? 'lateral derecho' : 'frontal'}.`);
    this.updateChallengeBanner();
    if (this.sim.source) { try { this.sim.load(this.sim.source); } catch (e) { /* ya avisado */ } }
  }
  async loadExample(id, switchScenario = true) {
    const txt = await (await fetch('examples/' + id)).text();
    this.currentExample = id; this.currentText = txt; $('exampleSel').value = id;
    this.editor.value = txt; this.dirty = false;
    const sc = SCEN_OF[id];
    if (switchScenario && sc && sc !== this.sim.scenario?.id) await this.setScenario(sc, false);
    this.compile();
    const ex = this.examples.find(e => e.id === id); if (ex?.note) this.log.sys('info', 'Nota: ' + ex.note);
  }
  compile() {
    try {
      this.sim.load(this.editor.value); this.editor.setError(0); this.dirty = false;
      $('compileMsg').textContent = 'compilado ✓'; $('compileMsg').className = 'hint ok'; this.panels._updVars(); this.scene.clearTrail();
      return true;
    } catch (e) {
      const line = e.line || 0; this.editor.setError(line);
      $('compileMsg').textContent = `Error${line ? ' en línea ' + line : ''}: ${e.message}`; $('compileMsg').className = 'hint err';
      this.log.sys('error', `Compilación: ${e.message}${line ? ` (línea ${line})` : ''}`); this.sim.runner = null; return false;
    }
  }
  ensureCompiled() { return (!this.sim.runner || this.dirty) ? this.compile() : true; }

  setParam(key, value) {
    if (Number.isNaN(value)) return; this.sim.setConfig({ [key]: value });
    if (GEOM_KEYS.test(key)) { clearTimeout(this._rb); this._rb = setTimeout(() => this.scene.rebuildRobot(), 150); }
    if (key === 'us.mount' || key === 'us.leftEnabled') this.scene._buildBeams();
  }
  resetParams() { const d = makeConfig(); this.sim.setConfig(d); this.scene.rebuildRobot(); this.panels.syncParams(); this.log.sys('info', 'Parámetros restaurados.'); }

  /* ---------- UI ---------- */
  _bindUi() {
    $('btnRun').onclick = () => { if (this.ensureCompiled()) { if (this.sim.state === 'finished') this.sim.reset(); this.sim.run(); } };
    $('btnPause').onclick = () => this.sim.pause();
    $('btnStep').onclick = () => { if (this.ensureCompiled()) { this.sim.stepStatement(); this.editor.setActiveLine(this.sim.line); } };
    $('btnLoop').onclick = () => { if (this.ensureCompiled()) { this.sim.stepLoop(); this.editor.setActiveLine(this.sim.line); } };
    $('btnStop').onclick = () => { this.sim.stop(); this.log.sys('info', 'Robot y programa reiniciados.'); };
    $('speedSel').onchange = e => { this.sim.speed = +e.target.value; };
    $('btnApply').onclick = () => { if (this.compile()) this.log.sys('ok', 'Programa cargado.'); };
    const showBlocks = on => { $('blocks').hidden = !on; $('editor').hidden = on; $('vwBlocks').classList.toggle('on', on); $('vwCode').classList.toggle('on', !on); };
    this.editor.onActive = n => { const b = this.blocks; if (b) b.highlightLine(b.mapSrc === this.editor.value ? n : 0); };
    this.blocks = new BlockEditor($('blocks'), { onGenerate: txt => { this.editor.value = txt; showBlocks(false); if (this.compile()) this.log.sys('ok', 'Código generado desde bloques y cargado.'); } });
    $('vwCode').onclick = () => showBlocks(false); $('vwBlocks').onclick = () => showBlocks(true);
    $('btnReload').onclick = () => { if (this.currentText != null) { this.editor.value = this.currentText; this.compile(); } };
    $('scenarioSel').onchange = e => this.setScenario(e.target.value);
    $('exampleSel').onchange = e => this.loadExample(e.target.value);
    $('viewSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('viewSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); this.scene.setView(b.dataset.view); };
    $('modeSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('modeSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); this.scene.setMode(b.dataset.mode); };
    $('chkFollow').onchange = e => this.scene.setFollow(e.target.checked);
    $('chkLabels').onchange = e => this.scene.setLabels(e.target.checked);
    $('chkBeams').onchange = e => this.scene.setBeams(e.target.checked);
    $('chkTrail').onchange = e => this.scene.setTrail(e.target.checked);
    $('chkMeasure').onchange = e => { if (e.target.checked && $('chkEdit').checked) { $('chkEdit').checked = false; $('chkEdit').onchange({ target: $('chkEdit') }); } this.scene.setMeasureMode(e.target.checked); };
    $('chkEdit').onchange = e => { if (e.target.checked && $('chkMeasure').checked) { $('chkMeasure').checked = false; this.scene.setMeasureMode(false); } this.scene.setEditMode(e.target.checked); $('editBar').hidden = !e.target.checked; if (!e.target.checked) this.scene.selectObstacle(null); };
    $('btnClear').onclick = () => this.log.clear();
    $('fltSerial').onchange = e => this.log.setFilter('serial', e.target.checked); $('fltSys').onchange = e => this.log.setFilter('sys', e.target.checked);
    $('serialForm').onsubmit = e => { e.preventDefault(); const v = $('serialInput').value; if (!v) return; this.sim.sendSerial(v + ($('chkNL').checked ? '\n' : '')); this.log.sys('info', `→ Serial3: "${v}"`, this.sim.hal.t); $('serialInput').value = ''; };
    $('sideTabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('sideTabs').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); document.querySelectorAll('.tabbody').forEach(t => (t.hidden = t.id !== b.dataset.tab)); };
    $('mobileTabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('mobileTabs').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); document.querySelectorAll('.pane').forEach(p => p.classList.toggle('show', p.id === b.dataset.pane)); setTimeout(() => this.scene.resize(), 30); };
    document.getElementById(this._mobileDefault = 'paneScene').classList.add('show');
    $('mobileTabs').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.pane === 'paneScene'));
    document.querySelector('[data-pane=paneCode]')?.classList.remove('on');
    // edición de obstáculos
    $('editBar').onclick = e => {
      const b = e.target.closest('button[data-add]'); if (b) return this.addObstacle(b.dataset.add);
      if (e.target.closest('#btnDel')) this.deleteSelected();
    };
    window.addEventListener('keydown', e => {
      if (e.target.matches('input,textarea,select')) return;
      if (e.key === 'F6') { e.preventDefault(); $('btnStop').click(); }
      if (e.key === 'F11') { e.preventDefault(); $('btnLoop').click(); }
      if (e.key === 'F7') { e.preventDefault(); $('btnPause').click(); }
      if (e.key === '?') this.log.sys('info', 'Atajos: F5 ejecutar · F7 pausar · F10 una sentencia · F11 una iteración de loop() · F6 parar · clic en el margen del editor: punto de ruptura · Mayús+clic en el osciloscopio: cursor B · Supr borra el obstáculo · Q/E giran el obstáculo.');
      if (e.key === 'F5') { e.preventDefault(); $('btnRun').click(); } if (e.key === 'F10') { e.preventDefault(); $('btnStep').click(); }
      if ((e.key === 'Delete' || e.key === 'Backspace') && this.scene.selectedObstacle) this.deleteSelected();
      if ((e.key === 'q' || e.key === 'e') && this.scene.selectedObstacle) { const o = this.sim.world.get(this.scene.selectedObstacle); this.sim.world.rotate(o.id, o.rot + (e.key === 'q' ? 15 : -15)); this.refreshObstacleFields(o.id); }
    });
    this.scene.renderer.domElement.addEventListener('dblclick', () => { /* reservado */ });
  }

  /** Preferencias de interfaz persistentes (localStorage): velocidad, opciones de vista y modo. */
  _restorePrefs() {
    const KEY = 'labrob.ui.v1', ids = ['chkFollow', 'chkLabels', 'chkBeams', 'chkTrail'];
    let pref = {}; try { pref = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* sin almacenamiento */ }
    if (pref.speed && [...$('speedSel').options].some(o => o.value === String(pref.speed))) { $('speedSel').value = pref.speed; $('speedSel').onchange({ target: $('speedSel') }); }
    for (const id of ids) if (typeof pref[id] === 'boolean' && $(id).checked !== pref[id]) { $(id).checked = pref[id]; $(id).onchange({ target: $(id) }); }
    if (pref.mode) $('modeSeg').querySelector(`[data-mode="${pref.mode}"]`)?.click();
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ speed: $('speedSel').value, mode: $('modeSeg').querySelector('.on')?.dataset.mode, ...Object.fromEntries(ids.map(i => [i, $(i).checked])) })); } catch { /* */ } };
    $('speedSel').addEventListener('change', save); $('modeSeg').addEventListener('click', () => setTimeout(save, 0)); ids.forEach(i => $(i).addEventListener('change', save));
  }

  addObstacle(kind) {
    const p = this.scene.centerFloorPoint(); const x = Math.round(p.x / 5) * 5, y = Math.round(-p.z / 5) * 5; const w = this.sim.world;
    let o;
    if (kind === 'box') o = w.add({ kind: 'box', x, y, w: 30, d: 30, h: 25, color: 0xb5651d, label: 'Caja' });
    if (kind === 'cyl') o = w.add({ kind: 'cyl', x, y, r: 15, h: 30, color: 0x4a7ab0, label: 'Cilindro' });
    if (kind === 'wall') o = w.add({ kind: 'wall', x, y, w: 120, d: 5, h: 30, label: 'Pared' });
    if (kind === 'mov') o = w.add({ kind: 'box', x, y, w: 20, d: 20, h: 25, color: 0xc0392b, label: 'Móvil', patrol: { dx: 0, dy: 60, speed: 12 } });
    this.scene.selectObstacle(o.id);
  }
  deleteSelected() { const id = this.scene.selectedObstacle; if (!id) return; this.sim.world.remove(id); this.scene.selectObstacle(null); this.refreshObstacleFields(null); }
  refreshObstacleFields(id) {
    const host = $('obsFields'); if (!id) { host.innerHTML = '<span class="hint">Pulsa un obstáculo para moverlo (Shift = rejilla), Q/E para rotar</span>'; return; }
    const o = this.sim.world.get(id); if (!o) { host.innerHTML = ''; return; }
    if (host.dataset.id !== id) {
      host.dataset.id = id;
      const f = (k, l, step = 1) => `<label>${l}<input type="number" data-k="${k}" step="${step}" value="${Math.round(o[k] * 10) / 10}"></label>`;
      host.innerHTML = `<b>${o.label || o.kind}</b>` + f('x', 'x') + f('y', 'y') + f('rot', 'rot°', 5) + (o.kind === 'cyl' ? f('r', 'r') : f('w', 'ancho') + f('d', 'fondo')) + f('h', 'alto') + ` <button id="btnDel" class="danger small">Eliminar</button>`;
      host.querySelectorAll('input').forEach(i => i.onchange = () => { const k = i.dataset.k; const v = parseFloat(i.value); if (!Number.isNaN(v)) this.sim.world.update_(o.id, { [k]: v }); });
    } else host.querySelectorAll('input').forEach(i => { if (document.activeElement !== i) i.value = Math.round(o[i.dataset.k] * 10) / 10; });
  }

  showInspector(id) {
    const box = $('inspector'); if (!id) { box.hidden = true; return; }
    const c = COMPONENTS[id]; if (!c) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = `<button class="x small" id="insX">✕</button><h3>${c.name}</h3><dl>
      <dt>Función</dt><dd>${c.func}</dd><dt>Ubicación</dt><dd>${c.where}</dd><dt>Relación con el sistema</dt><dd>${c.rel}</dd>
      <dt>Código que interactúa</dt><dd><code>${c.code}</code></dd><dt>Fiabilidad de la representación</dt><dd class="conf">${c.conf}</dd></dl>`;
    $('insX').onclick = () => { this.scene.selectComponent(null); };
  }

  updateChallengeBanner() {
    const b = $('challengeBanner'); const c = this.sim.activeChallenge; const r = this.sim.challengeResult;
    if (!c) { b.hidden = true; return; }
    b.hidden = false; b.className = 'banner' + (r?.done ? ' ok' : r?.fail ? ' fail' : '');
    b.textContent = (r?.done ? '✔ ' : r?.fail ? '✖ ' : '🎯 ') + c.title + (r?.msg ? ` — ${r.msg}` : '');
  }

  _loop() {
    let acc = 0, slow = 0, last = performance.now();
    const tick = () => {
      const now = performance.now(); const dt = Math.min(0.1, (now - last) / 1000); last = now;
      this.sim.tick(dt);
      if (this.sim.state === 'running' || this.sim.state === 'paused') this.editor.setActiveLine(this.sim.line);
      acc += dt; slow += dt;
      if (acc > 0.1) { acc = 0; this.panels.update(); this.scope.draw(); this.updateChallengeBanner(); this.refreshObstacleFields(this.scene.selectedObstacle); }
      if (slow > 0.25) { slow = 0; this.panels.updateSlow(); }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}

const app = new App();
window.labrob = { app, sim: app.sim, scene: app.scene };
app.init().catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', `<pre style="color:#f88;padding:20px">${e.stack}</pre>`); });
