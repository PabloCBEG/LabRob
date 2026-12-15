// Editor de código con resaltado de sintaxis C++/Arduino, números de línea, línea activa y marcas de error.
const KEYWORDS = new Set(['if', 'else', 'for', 'while', 'do', 'return', 'break', 'continue', 'switch', 'case', 'default']);
const TYPES = new Set(['void', 'int', 'long', 'short', 'char', 'float', 'double', 'bool', 'boolean', 'byte', 'word', 'unsigned', 'signed', 'const', 'volatile', 'static', 'String', 'uint8_t', 'uint16_t', 'uint32_t', 'int8_t', 'int16_t', 'int32_t', 'size_t']);
const API = new Set(['pinMode', 'digitalWrite', 'digitalRead', 'analogWrite', 'analogRead', 'delay', 'delayMicroseconds', 'millis', 'micros', 'pulseIn', 'attachInterrupt', 'detachInterrupt', 'digitalPinToInterrupt', 'abs', 'min', 'max', 'constrain', 'map', 'sqrt', 'atan', 'atan2', 'sin', 'cos', 'pow', 'random', 'setup', 'loop', 'Serial', 'Serial1', 'Serial2', 'Serial3']);
const CONST = new Set(['HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'CHANGE', 'RISING', 'FALLING', 'true', 'false', 'PI']);
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function highlight(src) {
  const re = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)|("(?:\\.|[^"\\])*")|('(?:\\.|[^'\\])')|(^[ \t]*#[^\n]*)|(\b\d+\.?\d*(?:[eE][-+]?\d+)?[uUlLfF]*\b|\b0[xX][0-9a-fA-F]+\b)|(\b[A-Za-z_]\w*\b)/gm;
  let out = '', last = 0, m;
  while ((m = re.exec(src))) {
    out += esc(src.slice(last, m.index)); last = re.lastIndex;
    const t = m[0];
    if (m[1]) out += `<span class="c">${esc(t)}</span>`;
    else if (m[2] || m[3]) out += `<span class="s">${esc(t)}</span>`;
    else if (m[4]) out += `<span class="p">${esc(t)}</span>`;
    else if (m[5]) out += `<span class="n">${esc(t)}</span>`;
    else if (KEYWORDS.has(t)) out += `<span class="k">${t}</span>`;
    else if (TYPES.has(t)) out += `<span class="t">${t}</span>`;
    else if (CONST.has(t)) out += `<span class="n">${t}</span>`;
    else if (API.has(t)) out += `<span class="f">${t}</span>`;
    else out += esc(t);
  }
  return out + esc(src.slice(last));
}

export class CodeEditor {
  constructor(root, { onChange = () => {}, onBreakpoint = () => {} } = {}) {
    this.bps = new Set(); this.onBreakpoint = onBreakpoint;
    this.onChange = onChange;
    root.classList.add('code-editor');
    root.innerHTML = `<pre class="ce-gutter" aria-hidden="true"></pre><div class="ce-body"><div class="ce-active"></div><div class="ce-err"></div><pre class="ce-hl" aria-hidden="true"></pre><textarea class="ce-ta" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off"></textarea></div>`;
    this.gutter = root.querySelector('.ce-gutter'); this.gutter.style.cursor = 'pointer'; this.gutter.title = 'Clic: punto de ruptura'; this.body = root.querySelector('.ce-body'); this.gutter.addEventListener('click', e => this._gutterClick(e));
    this.hl = root.querySelector('.ce-hl'); this.ta = root.querySelector('.ce-ta');
    this.active = root.querySelector('.ce-active'); this.errBar = root.querySelector('.ce-err');
    this.lineH = 20; this.errLine = 0; this.activeLine = 0;
    this.ta.addEventListener('input', () => { this._render(); this.onChange(this.value); });
    this.ta.addEventListener('scroll', () => this._sync());
    this.ta.addEventListener('keydown', e => {
      if (e.key === 'Tab') { e.preventDefault(); const s = this.ta.selectionStart, en = this.ta.selectionEnd; this.ta.setRangeText('  ', s, en, 'end'); this.ta.dispatchEvent(new Event('input')); }
    });
  }
  get value() { return this.ta.value; }
  set value(v) { this.ta.value = v; this._render(); this.errLine = 0; this.setActiveLine(0); this.setError(0); }
  _render() {
    const v = this.ta.value;
    this.hl.innerHTML = highlight(v) + '\n';
    const n = v.split('\n').length; let g = ''; for (let i = 1; i <= n; i++) g += (this.bps.has(i) ? '● ' : '') + i + '\n'; this.gutter.textContent = g;
    this._sync();
  }
  setBreakpoints(set) { this.bps = new Set(set); this._render(); }
  _gutterClick(e) {
    const y = e.clientY - this.gutter.getBoundingClientRect().top + this.ta.scrollTop - 6;
    const line = Math.floor(y / this.lineH) + 1;
    if (line >= 1) this.onBreakpoint(line);
  }
  _sync() {
    this.hl.style.transform = `translate(${-this.ta.scrollLeft}px, ${-this.ta.scrollTop}px)`;
    this.gutter.style.transform = `translateY(${-this.ta.scrollTop}px)`;
    this.active.style.transform = `translateY(${(this.activeLine - 1) * this.lineH - this.ta.scrollTop}px)`;
    this.errBar.style.transform = `translateY(${(this.errLine - 1) * this.lineH - this.ta.scrollTop}px)`;
  }
  setActiveLine(n) { this.activeLine = n; this.onActive?.(n); this.active.style.display = n > 0 ? 'block' : 'none'; this._sync(); if (n > 0) this._reveal(n); }
  setError(n) { this.errLine = n; this.errBar.style.display = n > 0 ? 'block' : 'none'; this._sync(); if (n > 0) this._reveal(n); }
  _reveal(n) {
    const y = (n - 1) * this.lineH, top = this.ta.scrollTop, h = this.ta.clientHeight;
    if (y < top + 20) this.ta.scrollTop = Math.max(0, y - 40); else if (y > top + h - 50) this.ta.scrollTop = y - h + 80;
  }
}
