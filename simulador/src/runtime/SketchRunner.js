// Ejecuta un sketch .ino transpilado sobre una HAL. Permite: ejecutar, pausar, paso a paso (por sentencia),
// y consultar variables globales/locales. Todo en un único hilo, en tiempo virtual determinista.
import { compileSketch, CompileError } from '../lang/cpp2js.js';
import { createRuntime, $S, idiv, imod } from './arduino.js';

export { CompileError };

export class SketchRunner {
  /**
   * @param {string} source código .ino
   * @param {object} hal    implementación de la HAL (SimHal, ScriptedHal...)
   * @param {object} opts   { cpuUsPerStatement, seed }
   */
  breakpoints = new Set(); hitBreakpoint = 0;
  constructor(source, hal, opts = {}) {
    this.hal = hal;
    this.opts = { cpuUsPerStatement: 0, loopOverheadUs: 0, ...opts };
    this.compiled = compileSketch(source); // lanza CompileError
    this.meta = this.compiled.meta;
    this.reset();
  }

  reset() {
    this.stack = [];
    this.$ = createRuntime(this.hal, this.opts);
    this.prog = this.compiled.factory(this.$, $S, this.stack, idiv, imod);
    this.line = 0;
    this.phase = 'init';
    this.loopCount = 0;
    this.statements = 0;
    this.finished = false;
    this.error = null;
    const self = this;
    this.gen = (function* () {
      yield* self.prog.init();
      self.phase = 'setup';
      yield* self.prog.setup();
      self.phase = 'loop';
      for (;;) { self.loopCount++; yield -1; yield* self.prog.loop(); }
    })();
    if (this.hal.setIsrExecutor) this.hal.setIsrExecutor(fn => this._runIsr(fn));
  }

  _runIsr(fn) {
    const g = fn(); let r;
    while (!(r = g.next()).done) { /* las ISR no deben bloquear */ }
  }

  /** Ejecuta UNA sentencia. Devuelve la línea ejecutada (o -1 en el inicio de cada iteración de loop). */
  step() {
    if (this.finished) return 0;
    let r;
    try { r = this.gen.next(); } catch (e) { this.finished = true; this.error = e; throw e; }
    if (r.done) { this.finished = true; return 0; }
    this.statements++;
    if (r.value > 0) { this.line = r.value; if (this.opts.cpuUsPerStatement) this.hal.cpu(this.opts.cpuUsPerStatement); }
    else if (r.value === -1 && this.opts.loopOverheadUs) this.hal.cpu(this.opts.loopOverheadUs); // main(): for(;;) { loop(); serialEventRun(); }
    return r.value;
  }

  /** Ejecuta hasta que el reloj virtual alcance `untilUs`, o se agote el presupuesto de sentencias. */
  runUntil(untilUs, maxStatements = 200000) {
    let n = 0;
    this.hitBreakpoint = 0;
    while (this.hal.nowUs() < untilUs && n < maxStatements && !this.finished) {
      const l = this.step(); n++;
      // El generador cede la línea ANTES de ejecutarla: se detiene con la sentencia aún sin ejecutar.
      if (l > 0 && this.breakpoints.has(l)) { this.hitBreakpoint = l; break; }
    }
    return n;
  }

  /** Ejecuta hasta el inicio de la siguiente iteración de loop() */
  runOneLoop(maxStatements = 1e6) {
    let n = 0, r;
    do { r = this.step(); n++; } while (r !== -1 && !this.finished && n < maxStatements);
    return n;
  }

  setBreakpoints(lines) { this.breakpoints = new Set(lines); }
  toggleBreakpoint(line) { if (!this.breakpoints.delete(line)) this.breakpoints.add(line); return this.breakpoints.has(line); }

  globals() { return this.prog.getGlobals(); }
  setGlobal(name, v) { return this.prog.setGlobal(name, v); }
  /** variables locales de la función activa más interna */
  locals() {
    const top = this.stack[this.stack.length - 1];
    return top ? { fn: top[0], vars: top[1]() } : null;
  }
  /** variables locales de TODAS las funciones activas (de la más externa a la más interna) */
  frames() { return this.stack.map(f => ({ fn: f[0], vars: f[1]() })); }
}
