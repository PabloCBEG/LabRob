// HAL determinista para pruebas: misma frontera que SimHal pero con entradas "guionizadas".
// Se usa (1) en las pruebas unitarias del transpilador y (2) en la comparación con g++ (ver tests/).
// Reglas de tiempo (idénticas a tests/cpp/mock_arduino.h):
//  - digitalWrite/analogWrite/pinMode no consumen tiempo.
//  - delay(ms) / delayMicroseconds(us) avanzan el reloj.
//  - pulseIn(pin) devuelve 2000 + ((n*37 + pin*11) % 4000) us (n = nº de llamada en ese pin) y avanza el reloj.
//  - Serial: los envíos no consumen tiempo; readString() espera `timeout` ms.
export class ScriptedHal {
  constructor({ injections = [], echo } = {}) {
    this.t = 0; this.log = []; this.out = ''; this.pulseCount = {};
    this.injections = injections.map(x => ({ ...x, done: false })); this.rx = '';
    this.echo = echo || ((pin, n) => 2000 + ((n * 37 + pin * 11) % 4000));
    this.isr = new Map(); this.isrExec = null; this.nextIsr = 5000;
  }
  setIsrExecutor(f) { this.isrExec = f; }
  nowUs() { return this.t; }
  cpu() {}
  _inject() { for (const i of this.injections) if (!i.done && this.t >= i.atUs) { this.rx += i.str; i.done = true; } }
  _log(...a) { this.log.push([this.t, ...a].join('|')); }
  pinMode(p, m) { this._log('pinMode', p, m); }
  digitalWrite(p, v) { this._log('dw', p, v); }
  digitalRead() { return 0; }
  analogWrite(p, v) { this._log('aw', p, Math.max(0, Math.min(255, v))); }
  analogRead() { return 0; }
  analogReference() {}
  millis() { return Math.floor(this.t / 1000) >>> 0; }
  micros() { return this.t >>> 0; }
  // Cada 5 ms virtuales se disparan INT0 (pin 2) e INT1 (pin 3), igual que en el mock de C++
  advance(us) {
    const t1 = this.t + us;
    while (this.nextIsr < t1) { this.t = this.nextIsr; this.fireInterrupt(2); this.fireInterrupt(3); this.nextIsr += 5000; }
    this.t = t1;
  }
  delay(ms) { this.advance(ms * 1000); }
  delayMicroseconds(us) { this.advance(us); }
  pulseIn(pin) { const n = this.pulseCount[pin] = (this.pulseCount[pin] || 0) + 1; const d = this.echo(pin, n); this.advance(d); return d; }
  noInterrupts() {} interrupts() {}
  digitalPinToInterrupt(p) { return p; }
  attachInterrupt(n, fn) { this.isr.set(n, fn); }
  detachInterrupt(n) { this.isr.delete(n); }
  fireInterrupt(n) { const f = this.isr.get(n); if (f) this.isrExec(f); }
  serialBegin() {}
  serialFlush() {}
  serialAvailable() { this._inject(); return this.rx.length; }
  serialPeek() { this._inject(); return this.rx.length ? this.rx.charCodeAt(0) : -1; }
  serialRead() { this._inject(); if (!this.rx.length) return -1; const c = this.rx.charCodeAt(0); this.rx = this.rx.slice(1); return c; }
  serialWait(n, ms) { this.advance(ms * 1000); this._inject(); }
  serialWriteString(n, s) { this.out += s; this._log('P', JSON.stringify(s)); }
}
