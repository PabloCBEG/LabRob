// HAL virtual: traduce las operaciones de pin/tiempo/serie del Arduino a la planta simulada.
// Reloj virtual determinista en µs: los HAL calls y las sentencias consumen tiempo y la física avanza con él.
import { measure, mulberry32 } from './Ultrasonic.js';
import { sensorMounts } from './config.js';

const MEGA_PWM = new Set([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 44, 45, 46]);
const MEGA_INT = { 2: 0, 3: 1, 21: 2, 20: 3, 19: 4, 18: 5 };

export class SimHal {
  constructor(cfg, world, plant, { onSerial = () => {}, onEvent = () => {}, seed = 12345 } = {}) {
    this.cfg = cfg; this.world = world; this.plant = plant;
    this.onSerial = onSerial; this.onEvent = onEvent; this.seed = seed;
    this.reset();
  }
  setConfig(cfg) { this.cfg = cfg; this.plant.setConfig(cfg); }

  reset() {
    this.t = 0; this.lastMeas = {};
    this.rand = mulberry32(this.seed);
    this.modes = {}; this.warned = new Set();
    this.rx = ['', '', '', '']; this.serialOn = [false, false, false, false];
    this.txEnd = [0, 0, 0, 0];
    this.isr = {}; this.isrExec = null; this.inIsr = false; this.isrCount = { R: 0, L: 0 };
    this.sensors = {
      d: { key: 'd', trig: false, riseT: 0, pending: null, last: null, count: 0, near: false },
      i: { key: 'i', trig: false, riseT: 0, pending: null, last: null, count: 0, near: false },
    };
    this.cmdLog = [];               // últimas órdenes a motores (para el panel)
    this.world.update(0);
  }
  setIsrExecutor(f) { this.isrExec = f; }

  warn(key, msg) { if (this.warned.has(key)) return; this.warned.add(key); this.onEvent({ t: this.t, level: 'warn', msg }); }
  nowUs() { return this.t; }

  /* ----------- tiempo ----------- */
  advance(us) {
    if (us <= 0) return;
    this.plant.step(us);
    this.t += us;
    this.world.update(this.t / 1e6);
    this._deliverEdges();
  }
  cpu(us) { this.advance(us); }
  _call() { this.advance(this.cfg['cpu.perCall']); }
  _deliverEdges() {
    if (this.inIsr || !this.isrExec) return;
    for (const [side, pin] of [['R', this.cfg['pin.ENCD']], ['L', this.cfg['pin.ENCI']]]) {
      const n = this.plant.edges[side];
      if (n <= 0) continue;
      this.plant.edges[side] = 0;
      const fn = this.isr[MEGA_INT[pin]];
      if (!fn) continue;
      this.inIsr = true;
      try { for (let k = 0; k < n; k++) { this.isrExec(fn); this.isrCount[side]++; } } finally { this.inIsr = false; }
    }
  }
  millis() { return Math.floor(this.t / 1000) >>> 0; }
  micros() { return (Math.floor(this.t / 4) * 4) >>> 0; }
  delay(ms) { this.advance(ms * 1000); }
  delayMicroseconds(us) { this.advance(us); }

  /* ----------- pines ----------- */
  _known(pin) {
    const c = this.cfg; const names = ['ENA', 'IN1', 'IN2', 'ENB', 'IN3', 'IN4', 'TRIGD', 'ECOD', 'TRIGI', 'ECOI', 'ENCD', 'ENCI'];
    return names.find(n => c['pin.' + n] === pin);
  }
  pinMode(pin, mode) { this.modes[pin] = mode; this._call(); }
  digitalWrite(pin, v) {
    const name = this._known(pin);
    if (this.modes[pin] !== 1 && this.modes[pin] !== undefined) this.warn('dw' + pin, `digitalWrite(${pin}) sobre un pin que no es OUTPUT: en el Arduino real solo activa/desactiva la resistencia pull-up.`);
    if (this.modes[pin] === undefined) this.warn('dwm' + pin, `digitalWrite(${pin}) sin pinMode(${pin}, OUTPUT) previo.`);
    if (!name) this.warn('nc' + pin, `El pin ${pin} no está conectado a ningún componente del robot.`);
    this.plant.setDigital(pin, v);
    this._trigEdge(pin, v);
    this._cmd(name);
    this._call();
  }
  digitalRead(pin) {
    const s = this._echoSensor(pin);
    let r = this.plant.pin[pin] ? 1 : 0;
    if (s) r = this._echoLevel(s);
    this._call();
    return r;
  }
  analogWrite(pin, v) {
    if (this.modes[pin] === undefined) this.warn('awm' + pin, `analogWrite(${pin}) sin pinMode(${pin}, OUTPUT) previo.`);
    v = Math.max(0, Math.min(255, v | 0));
    if (!MEGA_PWM.has(pin)) { this.warn('pwm' + pin, `El pin ${pin} del Arduino Mega no tiene PWM (analogWrite solo funciona en 2-13 y 44-46): se comporta como digital.`); this.plant.setDigital(pin, v >= 128); }
    else if (v === 0) this.plant.setDigital(pin, 0);
    else if (v === 255) this.plant.setDigital(pin, 1);
    else this.plant.setPwm(pin, v);
    if (!this._known(pin)) this.warn('nc' + pin, `El pin ${pin} no está conectado a ningún componente del robot.`);
    this._cmd(this._known(pin));
    this._call();
  }
  analogRead() { this.warn('ar', 'analogRead: el robot no tiene sensores analógicos conectados; devuelve 0.'); this._call(); return 0; }
  analogReference() {}
  noInterrupts() {} interrupts() {}
  _cmd(name) { if (name && /^(EN|IN)/.test(name)) this.cmdLog.push({ t: this.t, name, pin: this.cfg['pin.' + name], v: this.plant.pwm[this.cfg['pin.' + name]] ?? this.plant.pin[this.cfg['pin.' + name]] }); if (this.cmdLog.length > 60) this.cmdLog.shift(); }

  /* ----------- interrupciones ----------- */
  digitalPinToInterrupt(pin) { const n = MEGA_INT[pin]; if (n === undefined) { this.warn('int' + pin, `El pin ${pin} no admite interrupciones externas en el Mega (usar 2, 3, 18, 19, 20 o 21).`); return -1; } return n; }
  attachInterrupt(n, fn) { if (n >= 0) this.isr[n] = fn; }
  detachInterrupt(n) { delete this.isr[n]; }

  /* ----------- ultrasonidos ----------- */
  _sensorOf(pinKind, pin) {
    const c = this.cfg;
    if (pinKind === 'trig') return c['pin.TRIGD'] === pin ? this.sensors.d : c['pin.TRIGI'] === pin ? this.sensors.i : null;
    return c['pin.ECOD'] === pin ? this.sensors.d : c['pin.ECOI'] === pin ? this.sensors.i : null;
  }
  _echoSensor(pin) { return this._sensorOf('echo', pin); }
  _enabled(s) { return s.key === 'd' || this.cfg['us.leftEnabled']; }
  _trigEdge(pin, v) {
    const s = this._sensorOf('trig', pin); if (!s) return;
    if (v) { s.trig = true; s.riseT = this.t; return; }
    if (!s.trig) return;
    s.trig = false;
    const width = this.t - s.riseT;
    if (width >= this.cfg['us.triggerMinUs'] && this._enabled(s)) {
      s.pending = { rise: this.t + this.cfg['us.burstUs'], m: null };
    } else if (this._enabled(s)) {
      this.warn('trigw' + s.key, `Pulso TRIG de ${width.toFixed(0)} µs: demasiado corto (el HC-SR04 necesita ≥ ${this.cfg['us.triggerMinUs']} µs); el sensor no mide.`);
    }
  }
  _doMeasure(s) {
    const mounts = sensorMounts(this.cfg);
    const m = measure(this.world, this.cfg, this.plant.pose, mounts[s.key], this.rand);
    m.t = this.t; s.last = m; s.count++;
    (this.lastMeas ||= {})[s.key] = m.status === 'ok' ? m.measDist : NaN;
    const thr = this.cfg.eventThresholdCm ?? 25;
    const near = m.status === 'ok' && m.measDist < thr;
    if (near !== s.near) {
      s.near = near;
      this.onEvent({ t: this.t, level: 'info', msg: near ? `Sensor ${s.key === 'd' ? 'derecho' : 'izquierdo'}: obstáculo detectado a ${m.measDist.toFixed(1)} cm` : `Sensor ${s.key === 'd' ? 'derecho' : 'izquierdo'}: vía libre (> ${thr} cm)` });
    }
    return m;
  }
  _echoLevel(s) {
    const p = s.pending; if (!p) return 0;
    if (this.t < p.rise) return 0;
    if (!p.m) p.m = this._doMeasure(s);
    if (this.t < p.rise + p.m.echoUs) return 1;
    s.pending = null; return 0;
  }
  pulseIn(pin, state, timeout = 1000000) {
    const s = this._echoSensor(pin);
    if (!s) { this.warn('pi' + pin, `pulseIn(${pin}): ese pin no es la salida ECHO de ningún sensor; devuelve 0 tras ${timeout / 1000} ms.`); this.advance(timeout); return 0; }
    if (state !== 1) { this.advance(timeout); return 0; }
    const p = s.pending;
    if (!p) {
      this.warn('ptr' + s.key, `pulseIn(${pin}) sin disparar el sensor (TRIG): espera ${timeout / 1000} ms y devuelve 0.`);
      this.advance(timeout); return 0;
    }
    const wait = p.rise - this.t;
    if (wait < -2) { // el eco ya había empezado: pulseIn lo ignora y espera un flanco que no llega
      this.advance(timeout); s.pending = null; return 0;
    }
    if (wait > timeout) { this.advance(timeout); return 0; }
    if (wait > 0) this.advance(wait);
    const m = p.m || (p.m = this._doMeasure(s));
    s.pending = null;
    if (m.echoUs > timeout - Math.max(0, wait)) { this.advance(timeout - Math.max(0, wait)); return 0; }
    this.advance(m.echoUs);
    return Math.round(m.echoUs);
  }
  /** Lectura "ideal" (sin ruido, sin disparar) para mostrar en el panel; no altera el estado del programa */
  peek(key) {
    const mounts = sensorMounts(this.cfg);
    return measure(this.world, { ...this.cfg, 'us.noise': 0 }, this.plant.pose, mounts[key], () => 0.5);
  }

  /* ----------- puerto serie ----------- */
  serialBegin(n, baud) { this.serialOn[n] = true; this.baud = baud || this.cfg['serial.baud']; }
  serialFlush() {}
  serialAvailable(n) { return this.rx[n].length; }
  serialPeek(n) { return this.rx[n].length ? this.rx[n].charCodeAt(0) : -1; }
  serialRead(n) { if (!this.rx[n].length) return -1; const c = this.rx[n].charCodeAt(0); this.rx[n] = this.rx[n].slice(1); return c; }
  serialWait(n, ms) { this.advance(ms * 1000); }
  /** Desde la UI: texto recibido (p. ej. por Bluetooth) */
  serialInject(n, str) { this.rx[n] += str; }
  serialWriteString(n, str) {
    if (!this.serialOn[n]) this.warn('sb' + n, `Se escribe en Serial${n || ''} sin haber llamado a begin(): en el robot real no se transmite nada.`);
    const byteUs = 1e6 / ((this.baud || this.cfg['serial.baud']) / 10);
    const cap = this.cfg['serial.txBuffer'];
    for (let k = 0; k < str.length; k++) {
      const q = Math.max(0, (this.txEnd[n] - this.t) / byteUs);
      if (q >= cap) this.advance((q - (cap - 1)) * byteUs);   // print() bloquea con el búfer lleno
      this.txEnd[n] = Math.max(this.txEnd[n], this.t) + byteUs;
    }
    if (this.serialOn[n]) this.onSerial(n, str, this.t);
  }
}
