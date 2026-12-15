// Núcleo Arduino emulado (equivalente al "Arduino core" que usa el robot real).
// Todo lo que toca hardware se delega en una HAL (ver ../hal/HAL.md). Aquí vive solo lo que en el
// robot real ya está implementado en software por el core: formato de Serial.print, String, matemáticas...

/* ---------------- String (los String de Arduino son cadenas inmutables a efectos del sketch) -------- */
// Mismo algoritmo que Print::printFloat del core de Arduino (aritmética de 32 bits, redondeo "half-up")
const f32r = Math.fround;
const fmtFloat = (v, dec = 2) => {
  if (Number.isNaN(v)) return 'nan';
  if (!Number.isFinite(v)) return v < 0 ? '-inf' : 'inf';
  if (v > 4294967040.0) return 'ovf';
  if (v < -4294967040.0) return 'ovf';
  let out = '';
  let n = v;
  if (n < 0) { out += '-'; n = -n; }
  let rounding = 0.5;
  for (let i = 0; i < dec; i++) rounding = f32r(rounding / 10);
  n = f32r(n + rounding);
  const ip = Math.trunc(n) >>> 0;
  let rem = f32r(n - ip);
  out += String(ip);
  if (dec > 0) out += '.';
  for (let i = 0; i < dec; i++) {
    rem = f32r(rem * 10);
    const d = Math.trunc(rem);
    out += String(d);
    rem = f32r(rem - d);
  }
  return out;
};
const fmtInt = (v, base = 10) => (base === 10 ? String(v) : (v >>> 0).toString(base).toUpperCase());

export const $S = {
  from(kind, v, extra) {
    switch (kind) {
      case 'f': return fmtFloat(v, extra === undefined ? 2 : extra);
      case 's': return v;
      case 'c': return String.fromCharCode(v & 255);
      case 'b': case 'i': default: return fmtInt(v, extra);
    }
  },
  cat: (a, b) => a + b,
  at: (s, i) => (i >= 0 && i < s.length ? (s.charCodeAt(i) << 24) >> 24 : 0),
  length: s => s.length,
  charAt: (s, i) => $S.at(s, i),
  toInt: s => { const m = /^\s*[-+]?\d+/.exec(s); return m ? parseInt(m[0], 10) | 0 : 0; },
  toFloat: s => { const m = /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(s); return m ? Math.fround(parseFloat(m[0])) : 0; },
  substring: (s, a, b) => s.substring(a, b === undefined ? s.length : b),
  indexOf: (s, x, from = 0) => s.indexOf(typeof x === 'number' ? String.fromCharCode(x) : x, from),
  lastIndexOf: (s, x) => s.lastIndexOf(typeof x === 'number' ? String.fromCharCode(x) : x),
  equals: (a, b) => (a === b ? 1 : 0),
  equalsIgnoreCase: (a, b) => (a.toLowerCase() === b.toLowerCase() ? 1 : 0),
  concat: (s, x) => s + (typeof x === 'number' ? $S.from('i', x) : x),
  trim: s => s.trim(), toUpperCase: s => s.toUpperCase(), toLowerCase: s => s.toLowerCase(),
  startsWith: (s, x) => (s.startsWith(x) ? 1 : 0), endsWith: (s, x) => (s.endsWith(x) ? 1 : 0),
  isEmpty: s => (s.length === 0 ? 1 : 0), c_str: s => s, toString: s => s,
  compareTo: (a, b) => (a < b ? -1 : a > b ? 1 : 0),
  remove: (s, i, n) => s.slice(0, i) + (n === undefined ? '' : s.slice(i + n)),
  replace: (s, a, b) => s.split(a).join(b),
};

export const idiv = (a, b) => (b === 0 ? 0 : Math.trunc(a / b));
export const imod = (a, b) => (b === 0 ? 0 : a % b);

/* ---------------- Serial (HardwareSerial) ---------------- */
class SerialPort {
  constructor(hal, n) { this.hal = hal; this.n = n; this.timeoutMs = 1000; }
  begin(baud) { this.hal.serialBegin(this.n, baud); }
  end() {}
  flush() { this.hal.serialFlush(this.n); }
  available() { return this.hal.serialAvailable(this.n); }
  availableForWrite() { return 63; }
  read() { return this.hal.serialRead(this.n); }
  peek() { return this.hal.serialPeek(this.n); }
  setTimeout(ms) { this.timeoutMs = ms; }
  /** Lee hasta que no llegan más caracteres durante `timeout` (como Stream::readString): bloquea ~1 s. */
  readString() {
    let s = '';
    for (;;) {
      let c;
      while ((c = this.hal.serialRead(this.n)) >= 0) s += String.fromCharCode(c);
      // Espera de timeout: llegan más caracteres durante la espera?
      this.hal.serialWait(this.n, this.timeoutMs);
      if (this.hal.serialAvailable(this.n) <= 0) break;
    }
    return s;
  }
  readStringUntil(term) {
    let s = '';
    for (;;) {
      let c = this.hal.serialRead(this.n);
      if (c < 0) { this.hal.serialWait(this.n, this.timeoutMs); c = this.hal.serialRead(this.n); if (c < 0) break; }
      if (c === term) break;
      s += String.fromCharCode(c);
    }
    return s;
  }
  parseInt() { const s = this.readString(); return $S.toInt(s); }
  parseFloat() { const s = this.readString(); return $S.toFloat(s); }
  find() { return 0; }
  _out(str) { this.hal.serialWriteString(this.n, str); return str.length; }
  write(v) {
    if (typeof v === 'string') return this._out(v);
    return this._out(String.fromCharCode(v & 255));
  }
  _fmt(kind, v, extra) {
    switch (kind) {
      case 's': return v;
      case 'c': return String.fromCharCode(v & 255);
      case 'f': return fmtFloat(v, extra === undefined ? 2 : extra);
      default: return fmtInt(v, extra === undefined ? 10 : extra);
    }
  }
  print(kind, v, extra) { return this._out(this._fmt(kind, v, extra)); }
  println(kind, v, extra) { return this._out((kind === null ? '' : this._fmt(kind, v, extra)) + '\r\n'); }
}

/* ---------------- Núcleo: construye el objeto `$` que usa el código transpilado ---------------- */
export function createRuntime(hal, opts = {}) {
  const $ = {};
  const f32 = Math.fround;
  $.Serial = new SerialPort(hal, 0); $.Serial1 = new SerialPort(hal, 1); $.Serial2 = new SerialPort(hal, 2); $.Serial3 = new SerialPort(hal, 3);

  for (const k of ['pinMode', 'digitalWrite', 'digitalRead', 'analogWrite', 'analogRead', 'analogReference',
    'millis', 'micros', 'delay', 'delayMicroseconds', 'pulseIn', 'noInterrupts', 'interrupts', 'detachInterrupt']) {
    $[k] = (...a) => hal[k](...a);
  }
  $.pulseInLong = (...a) => hal.pulseIn(...a);
  $.digitalPinToInterrupt = pin => hal.digitalPinToInterrupt(pin);
  $.attachInterrupt = (n, fn, mode) => hal.attachInterrupt(n, fn, mode);

  $.sqrt = x => f32(Math.sqrt(x)); $.sin = x => f32(Math.sin(x)); $.cos = x => f32(Math.cos(x)); $.tan = x => f32(Math.tan(x));
  $.asin = x => f32(Math.asin(x)); $.acos = x => f32(Math.acos(x)); $.atan = x => f32(Math.atan(x));
  $.atan2 = (y, x) => f32(Math.atan2(y, x)); $.pow = (a, b) => f32(Math.pow(a, b)); $.exp = x => f32(Math.exp(x));
  $.log = x => f32(Math.log(x)); $.log10 = x => f32(Math.log10(x)); $.floor = x => f32(Math.floor(x)); $.ceil = x => f32(Math.ceil(x));
  $.fabs = x => Math.abs(x); $.fmod = (a, b) => f32(a % b);
  $.round = x => (x >= 0 ? Math.trunc(x + 0.5) : Math.trunc(x - 0.5)) | 0;
  $.radians = x => f32(x * f32(Math.PI / 180)); $.degrees = x => f32(x * f32(180 / Math.PI));
  $.isnan = x => (Number.isNaN(x) ? 1 : 0); $.isinf = x => (Number.isFinite(x) || Number.isNaN(x) ? 0 : 1);
  // macros de Arduino.h: ((x)>0?(x):-(x)), etc.
  $.abs = x => (x > 0 ? x : -x);
  $.min = (a, b) => (a < b ? a : b); $.max = (a, b) => (a > b ? a : b);
  $.constrain = (x, a, b) => (x < a ? a : x > b ? b : x);
  $.sq = x => x * x;
  $.map = (x, a, b, c, d) => { const den = b - a; return den === 0 ? 0 : Math.trunc(((x - a) * (d - c)) / den) + c; };

  // random(): generador reproducible (semilla configurable)
  let seed = (opts.seed ?? 1) >>> 0;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  $.randomSeed = s => { seed = s >>> 0; };
  $.random = (a, b) => (b === undefined ? Math.floor(rnd() * a) : a + Math.floor(rnd() * (b - a)));
  return $;
}
