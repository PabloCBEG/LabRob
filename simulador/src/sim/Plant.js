// Planta: puente en H L298N + 2 motores + cinemática diferencial + encoders + colisiones.
// Es una simulación CINEMÁTICA con motor de primer orden (sin dinámica de chasis ni deslizamiento).
import { platformOutline } from './config.js';
import { transformPoly, polysOverlap } from './geometry.js';
import { stepDynamic, paramsFromConfig } from './dynamics.js';

export class Plant {
  constructor(cfg, world) { this.cfg = cfg; this.world = world; this.reset({ x: 0, y: 0, th: 0 }); }

  setConfig(cfg) { this.cfg = cfg; this._footprint = null; this._dynP = null; }
  get footprint() { return this._footprint || (this._footprint = platformOutline(this.cfg)); }

  reset(pose) {
    this.pose = { ...pose };
    this.start = { ...pose };
    this.pin = {};                  // nivel lógico de cada pin
    this.pwm = {};                  // ciclo de trabajo 0..255 de los pines con analogWrite
    this.motors = {
      R: { w: 0, ang: 0, cmd: 0, duty: 0, dir: 0, mode: 'libre', rpm: 0 },
      L: { w: 0, ang: 0, cmd: 0, duty: 0, dir: 0, mode: 'libre', rpm: 0 },
    };
    this.v = 0; this.omega = 0;      // cm/s, rad/s
    this.dyn = { v: 0, w: 0, tauR: 0, tauL: 0 };   // estado del modelo dinámico (SI)
    this.edges = { R: 0, L: 0 };     // flancos de encoder pendientes de entregar a la ISR
    this.edgeAcc = { R: 0, L: 0 };
    this.edgeTotal = { R: 0, L: 0 };
    this.odometer = 0;
    this.collided = false; this.collisions = 0; this.blockedBy = null; this.lastContactT = null; this.lastCollision = null;
    this.t = 0;
  }

  /** Estado digital de un pin del Arduino */
  setDigital(pin, v) { this.pin[pin] = v ? 1 : 0; delete this.pwm[pin]; }
  setPwm(pin, v) { this.pwm[pin] = v; this.pin[pin] = v > 0 ? 1 : 0; }

  _duty(pin) {
    if (pin in this.pwm) return this.pwm[pin] / 255;
    return this.pin[pin] ? 1 : 0;
  }
  _drive(side) {
    const p = k => this.cfg['pin.' + k];
    const [en, inA, inB] = side === 'R' ? [p('ENA'), p('IN1'), p('IN2')] : [p('ENB'), p('IN3'), p('IN4')];
    const a = this.pin[inA] ? 1 : 0, b = this.pin[inB] ? 1 : 0;
    const duty = this._duty(en);
    const m = this.motors[side];
    m.duty = duty; m.pwmCmd = Math.round(duty * 255);
    if (duty <= 0) { m.dir = 0; m.mode = 'libre'; return 0; }   // EN en bajo: rueda libre
    if (a === b) { m.dir = 0; m.mode = 'freno'; return 0; }      // IN1=IN2: freno rápido del L298N
    m.dir = a ? 1 : -1; m.mode = a ? 'adelante' : 'atrás';
    const dz = this.cfg.motorDeadzone / 255;
    const u = Math.max(0, (duty - dz) / (1 - dz));
    const gain = side === 'R' ? this.cfg.motorAsymR : 1;
    return m.dir * u * gain * (this.cfg.motorMaxRpm * 2 * Math.PI / 60);   // rad/s objetivo
  }

  /** Avanza la física `us` microsegundos (se trocea en pasos de ≤1 ms) */
  step(us) {
    let left = us / 1e6;
    while (left > 1e-9) {
      const dt = Math.min(left, 0.001); left -= dt; this._step(dt);
      if (this.onSubstep) this.onSubstep(this.t);   // el registrador muestrea aquí: valores correctos aunque un delay() largo avance muchos ms de golpe
    }
  }
  _step(dt) {
    const c = this.cfg, r = c.wheelRadius;
    this.t += dt;
    if (c.model === 1) this._stepDynamic(dt);
    else for (const s of ['R', 'L']) {
      const m = this.motors[s];
      const target = this._drive(s);
      m.cmd = target;
      let tau = c.motorTau;
      if (m.mode === 'freno') tau = 0.03; else if (m.mode === 'libre') tau = c.motorCoastTau;
      m.w += (target - m.w) * (1 - Math.exp(-dt / tau));
      if (Math.abs(m.w) < 1e-4) m.w = 0;
    }
    const wR = this.motors.R.w, wL = this.motors.L.w;
    const vR = wR * r, vL = wL * r;
    let v = (vR + vL) / 2, om = (vR - vL) / c.track;
    // integración exacta del arco
    const p = this.pose, th0 = p.th;
    let nx, ny, nth = th0 + om * dt;
    if (Math.abs(om) < 1e-6) { nx = p.x + v * Math.cos(th0) * dt; ny = p.y + v * Math.sin(th0) * dt; }
    else { nx = p.x + (v / om) * (Math.sin(nth) - Math.sin(th0)); ny = p.y - (v / om) * (Math.cos(nth) - Math.cos(th0)); }
    // colisión: el chasis no atraviesa obstáculos (se detiene: no hay modelo de empuje)
    const hit = (v !== 0 || om !== 0) ? this._collide(nx, ny, nth) : null;
    if (hit) {
      if (!this.collided && this.t - (this.lastContactT ?? -9) > 1.0) { this.collisions++; this.lastCollision = { t: this.t, obstacle: hit }; }
      this.lastContactT = this.t;
      this.collided = true; this.blockedBy = hit;
      v = 0; om = 0;
      // la rueda patina/calado: se anula la velocidad para no seguir acumulando giro/encoder
      this.motors.R.w *= 0.2; this.motors.L.w *= 0.2;
      this.dyn.v = 0; this.dyn.w = 0;
    } else {
      this.collided = false; this.blockedBy = null;
      p.x = nx; p.y = ny; p.th = nth;
      this.odometer += Math.abs(v) * dt;
    }
    this.v = v; this.omega = om;
    for (const s of ['R', 'L']) {
      const m = this.motors[s];
      const dang = m.w * dt;       // rad de rueda
      m.ang += dang; m.rpm = m.w * 60 / (2 * Math.PI);
      this.edgeAcc[s] += Math.abs(dang) / (2 * Math.PI) * c.encoderEdges;
      const whole = Math.floor(this.edgeAcc[s]);
      if (whole > 0) { this.edges[s] += whole; this.edgeTotal[s] += whole; this.edgeAcc[s] -= whole; }
    }
  }

  /** Modelo dinámico (src/sim/dynamics.js): actualiza las velocidades de rueda a partir de las fuerzas */
  _stepDynamic(dt) {
    for (const s of ['R', 'L']) this._drive(s);   // actualiza modo/dirección/ciclo de trabajo de cada motor
    const P = this._dynP || (this._dynP = paramsFromConfig(this.cfg));
    const db = this.cfg.dynDeadband ? this.cfg.motorDeadzone / 255 : 0;   // banda muerta del PWM (supuesto, ver MODELO_FISICO.md)
    const adj = m => db > 0 ? { mode: m.mode, dir: m.dir, duty: Math.max(0, (m.duty - db) / (1 - db)) } : m;
    const inp = { R: adj(this.motors.R), L: adj(this.motors.L) };
    const o = stepDynamic(this.dyn, P, inp, dt);
    this.dyn.v = o.v; this.dyn.w = o.w; this.dyn.tauR = o.tauR; this.dyn.tauL = o.tauL;
    this.motors.R.w = o.wR; this.motors.L.w = o.wL;
    this.motors.R.cmd = o.tauR; this.motors.L.cmd = o.tauL;   // en el modelo dinámico 'cmd' guarda el par (N·m)
  }

  _collide(x, y, th) {
    const poly = transformPoly(this.footprint, x, y, th);
    for (const o of this.world.obstacles) if (polysOverlap(poly, o.poly)) return o;
    return null;
  }
  /** polígono actual de la plataforma en el mundo */
  worldFootprint() { return transformPoly(this.footprint, this.pose.x, this.pose.y, this.pose.th); }
}
