// Orquestador: mundo + planta + HAL virtual + programa del alumno.
import { World } from './World.js';
import { Plant } from './Plant.js';
import { SimHal } from './SimHal.js';
import { makeConfig, PARAM_DEFS } from './config.js';
import { Recorder, SIM_VERSION } from './recorder.js';
import { SketchRunner, CompileError } from '../runtime/SketchRunner.js';
import { getScenario, SCENARIOS } from './scenarios.js';
import { DEG } from './geometry.js';

export class Simulation {
  constructor({ config = {}, seed = 12345 } = {}) {
    this.cfg = makeConfig(config);
    this.world = new World();
    this.plant = new Plant(this.cfg, this.world);
    this.listeners = { serial: [], event: [], state: [], breakpoints: [] };
    this.hal = new SimHal(this.cfg, this.world, this.plant, {
      seed,
      onSerial: (n, s, t) => this._onSerial(n, s, t),
      onEvent: e => this.emit('event', e),
    });
    this.seed = seed; this.lastTel = null;
    this.recorder = new Recorder(this);
    this.plant.onSubstep = t => this.recorder.advanceTo(t);
    this.breakpoints = new Set(); this.runner = null; this.source = ''; this.state = 'idle'; this.speed = 1;
    this.scenario = null; this.telemetry = []; this.lastSerialLine = ''; this._lineBuf = '';
    this.activeChallenge = null; this.challengeResult = null; this.error = null; this.line = 0;
    this.events = [];
  }
  on(ev, fn) { this.listeners[ev].push(fn); return () => { this.listeners[ev] = this.listeners[ev].filter(f => f !== fn); }; }
  emit(ev, d) { if (ev === 'event') { this.events.push(d); if (this.events.length > 500) this.events.shift(); } for (const f of this.listeners[ev]) f(d); }
  get timeS() { return this.hal.t / 1e6; }

  /** Aplica un perfil de parámetros (src/sim/profiles.js) y recuerda qué valores son 'calibrados' */
  applyProfile(profile) {
    this.srcOverride = {}; this.setConfig(profile ? profile.config : Object.fromEntries(PARAM_DEFS.filter(d => d.group === 'Motores' || d.group === 'Dinámica').map(d => [d.key, d.value])));
    if (profile) for (const k of Object.keys(profile.config)) this.srcOverride[k] = profile.origen;
    this.profileId = profile ? profile.id : 'defecto'; this.reset();
  }
  setConfig(partial) { Object.assign(this.cfg, partial); this.plant.setConfig(this.cfg); this.hal.setConfig(this.cfg); }

  loadScenario(idOrObj) {
    const sc = typeof idOrObj === 'string' ? getScenario(idOrObj) : idOrObj;
    this.scenario = sc;
    if (this._scenarioRestore) this.setConfig(this._scenarioRestore);   // deshace el config del escenario anterior
    this._scenarioRestore = null;
    if (sc.config) { this._scenarioRestore = Object.fromEntries(Object.keys(sc.config).map(k => [k, this.cfg[k]])); this.setConfig(sc.config); }
    this.world.clear(); sc.build(this.world);
    if (sc.mount !== undefined) this.setConfig({ 'us.mount': sc.mount });
    this.activeChallenge = sc.challenges?.[0] || null;
    this.reset();
    return sc;
  }
  setChallenge(id) { this.activeChallenge = this.scenario?.challenges?.find(c => c.id === id) || null; this.challengeResult = null; this._ch = {}; }

  /** Compila el programa. Lanza CompileError con .line si hay errores. */
  load(source) {
    this.source = source;
    this.error = null;
    this.runner = new SketchRunner(source, this.hal, { cpuUsPerStatement: this.cfg['cpu.perStatement'], loopOverheadUs: 4 });
    this.runner.setBreakpoints(this.breakpoints);
    this.reset();
  }

  reset() {
    const s = this.scenario?.start || { x: 0, y: 0, deg: 0 };
    this.world.obstacles.forEach(o => { o.x = o._x0; o.y = o._y0; });
    this.plant.reset({ x: s.x, y: s.y, th: s.deg * DEG });
    this.hal.reset(); this.recorder.clear(); this.recorder.dt = 0.01; this.lastTel = null;
    this.world.obstacles.forEach(o => o._poly || 0);
    this.world.update(0);
    if (this.runner) this.runner.reset();
    this.telemetry = []; this.lastSerialLine = ''; this._lineBuf = ''; this.error = null; this.line = 0;
    this._ch = {}; this.challengeResult = null; this.events = [];
    this._setState('idle');
  }
  _setState(s) { if (this.state !== s) { this.state = s; this.emit('state', s); } }

  run() { if (!this.runner) return; if (this.state === 'error' || this.state === 'finished') return; this._setState('running'); }
  toggleBreakpoint(line) {
    if (!this.breakpoints.delete(line)) this.breakpoints.add(line);
    this.runner?.setBreakpoints(this.breakpoints); this.emit('breakpoints', [...this.breakpoints]);
    return this.breakpoints.has(line);
  }
  pause() { if (this.state === 'running') this._setState('paused'); }
  stop() { this.reset(); }

  /** Una sentencia (paso a paso). */
  stepStatement() {
    if (!this.runner || this.state === 'error') return;
    if (this.state === 'running') this.pause();
    this._guard(() => { let l; do { l = this.runner.step(); } while (l === -1 && !this.runner.finished); this.line = this.runner.line; });
    if (this.state === 'idle') this._setState('paused');
    this._evalChallenge();
  }
  /** Una iteración completa de loop(). */
  stepLoop() {
    if (!this.runner || this.state === 'error') return;
    if (this.state === 'running') this.pause();
    this._guard(() => { this.runner.runOneLoop(); this.line = this.runner.line; });
    if (this.state === 'idle') this._setState('paused');
    this._evalChallenge();
  }
  _guard(fn) {
    try { fn(); } catch (e) { this.error = e; this.emit('event', { t: this.hal.t, level: 'error', msg: `Error en ejecución: ${e.message}` }); this._setState('error'); }
  }

  /** Avanza `wallSec` segundos de reloj real (x velocidad). */
  tick(wallSec) {
    if (this.state !== 'running' || !this.runner) return;
    const target = this.hal.t + wallSec * this.speed * 1e6;
    this._guard(() => { this.runner.runUntil(target, 60000 * Math.max(1, this.speed)); this.line = this.runner.line; });
    if (this.runner.hitBreakpoint && this.state === 'running') {
      this.emit('event', { t: this.hal.t, level: 'info', msg: `Punto de ruptura en la línea ${this.runner.hitBreakpoint}` });
      this._setState('paused');
    }
    if (this.runner.finished && this.state === 'running') this._setState('finished');
    this._evalChallenge();
  }
  /** Ejecución sin interfaz (pruebas): corre `seconds` de tiempo virtual. */
  runVirtual(seconds, { stopWhen } = {}) {
    const end = this.hal.t + seconds * 1e6;
    this.state = 'running';
    while (this.hal.t < end && !this.runner.finished) {
      this.runner.runUntil(Math.min(end, this.hal.t + 20000));
      this._evalChallenge();
      if (stopWhen && stopWhen(this)) break;
      if (this.challengeResult?.done || this.challengeResult?.fail) { if (!stopWhen) break; }
    }
    return this;
  }
  _evalChallenge() {
    if (!this.activeChallenge || this.challengeResult?.done) return;
    this.challengeResult = this.activeChallenge.evaluate(this);
    if (this.challengeResult.done) this.emit('event', { t: this.hal.t, level: 'ok', msg: `✔ Reto superado: ${this.activeChallenge.title}` });
  }

  /** Paquete reproducible del experimento actual (metadatos + muestras). */
  exportExperiment() { return this.recorder.toBundle(); }
  /** Reproduce un paquete: mismo escenario, configuración, semilla y programa; devuelve la simulación (ejecutada `seconds` s virtuales). */
  static replayExperiment(bundle, seconds) {
    const m = bundle.meta; const s = new Simulation({ config: m.config, seed: m.semilla });
    s.loadScenario(m.escenario); if (m.reto) s.setChallenge(m.reto); s.load(m.programa); s.run(); s.runVirtual(seconds ?? bundle.t[bundle.t.length - 1]);
    return s;
  }
  /** Escribe por el puerto serie del robot (lo que enviaría el móvil por Bluetooth) */
  sendSerial(text, n = 3) { this.hal.serialInject(n, text); }

  _onSerial(n, str, t) {
    this.emit('serial', { n, str, t });
    this._lineBuf += str;
    let k;
    while ((k = this._lineBuf.indexOf('\n')) >= 0) {
      const line = this._lineBuf.slice(0, k).replace(/\r$/, ''); this._lineBuf = this._lineBuf.slice(k + 1);
      this.lastSerialLine = line;
      const cols = line.trim().split(/\s+/).map(Number);
      if (cols.length >= 5 && cols.every(x => Number.isFinite(x))) {
        this.lastTel = cols; this.telemetry.push({ t: t / 1e6, cols }); if (this.telemetry.length > 4000) this.telemetry.shift();
      }
    }
  }
}
export { SCENARIOS, CompileError };
