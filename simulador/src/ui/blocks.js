// Programación por bloques: el modelo de bloques se traduce a un sketch .ino COMPATIBLE con el original
// (mismos pines y mismas rutinas `medir` / `ruedas` que usan los ejemplos). Los bloques no tienen semántica propia:
// lo que se ejecuta es siempre el C++ generado, visible y editable.
export const BLOCKS = {
  adelante: { label: 'avanzar', params: [{ k: 'pwm', def: 200, unit: 'PWM' }], code: p => `ruedas(${n(p.pwm)}, ${n(p.pwm)});` },
  atras: { label: 'retroceder', params: [{ k: 'pwm', def: 150, unit: 'PWM' }], code: p => `ruedas(-${Math.abs(n(p.pwm))}, -${Math.abs(n(p.pwm))});` },
  izquierda: { label: 'girar a la izquierda', params: [{ k: 'pwm', def: 150, unit: 'PWM' }], code: p => `ruedas(${Math.abs(n(p.pwm))}, -${Math.abs(n(p.pwm))});` },
  derecha: { label: 'girar a la derecha', params: [{ k: 'pwm', def: 150, unit: 'PWM' }], code: p => `ruedas(-${Math.abs(n(p.pwm))}, ${Math.abs(n(p.pwm))});` },
  ruedas: { label: 'ruedas', params: [{ k: 'd', def: 180, unit: 'derecha' }, { k: 'i', def: 120, unit: 'izquierda' }], code: p => `ruedas(${n(p.d)}, ${n(p.i)});` },
  parar: { label: 'parar motores', params: [], code: () => 'ruedas(0, 0);' },
  esperar: { label: 'esperar', params: [{ k: 'ms', def: 500, unit: 'ms' }], code: p => `delay(${Math.max(0, Math.round(n(p.ms)))});` },
  imprimir: { label: 'enviar distancia por Serial3', params: [], code: () => 'Serial3.println(medir(trigd, ecod));' },
  si: { label: 'si distancia', container: true, params: [{ k: 'op', def: '<', opts: ['<', '>'] }, { k: 'cm', def: 30, unit: 'cm' }], code: (p, body, other) => `if (medir(trigd, ecod) ${p.op === '>' ? '>' : '<'} ${n(p.cm)}) {\n${body}\n}${other ? ` else {\n${other}\n}` : ''}` },
  repetir: { label: 'repetir', container: true, once: true, params: [{ k: 'veces', def: 4, unit: 'veces' }], code: (p, body) => `for (int k = 0; k < ${Math.max(0, Math.round(n(p.veces)))}; k++) {\n${body}\n}` },
};
const n = v => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const ind = (s, d) => s.split('\n').map(l => (l ? '  '.repeat(d) + l : l)).join('\n');

/** bloque = { type, p:{...}, kids:[], other:[] } */
export function mk(type) { const b = BLOCKS[type]; const p = {}; for (const q of b.params) p[q.k] = q.def; return { type, p, kids: [], other: [] }; }

// Identidad estable de cada bloque (para la correspondencia bloque ↔ línea de C++)
const ids = new WeakMap(); let nextId = 1;
export const blockId = b => { if (!ids.has(b)) ids.set(b, nextId++); return ids.get(b); };

function genList(list, depth) {
  return list.map(b => {
    const d = BLOCKS[b.type];
    if (!d) return '';
    const tag = `/*@${blockId(b)}*/`;
    if (d.container) return ind(tag + d.code(b.p, genList(b.kids, 1), b.type === 'si' && b.other.length ? genList(b.other, 1) : ''), depth);
    return ind(tag + d.code(b.p), depth);
  }).filter(Boolean).join('\n');
}

/** Genera el sketch completo. `setup` se ejecuta una vez (al principio de loop con una bandera, como se haría a mano). */
export function generate(prog) { return generateWithMap(prog).code; }

/** Como `generate`, pero devuelve también `map`: línea de C++ (1-based) → id del bloque que la originó. */
export function generateWithMap(prog) {
  const raw = generateRaw(prog), map = {};
  const code = raw.split('\n').map((l, i) => l.replace(/\/\*@(\d+)\*\//g, (_, id) => { if (!(i + 1 in map)) map[i + 1] = Number(id); return ''; })).join('\n');
  return { code, map };
}
function generateRaw(prog) {
  const once = prog.setup.length ? `\n  if (!hecho) {\n${genList(prog.setup, 2)}\n    hecho = true;\n  }` : '';
  return `// Generado desde bloques. Mismo C++ que se sube al Arduino Mega del robot real.
int ENA = 10, IN1 = 9, IN2 = 8;
int ENB = 5,  IN3 = 7, IN4 = 6;
int trigd = 28, ecod = 26;
${prog.setup.length ? 'bool hecho = false;\n' : ''}
float medir(int trig, int eco) {
  digitalWrite(trig, LOW);  delayMicroseconds(2);
  digitalWrite(trig, HIGH); delayMicroseconds(10);
  digitalWrite(trig, LOW);
  long d = pulseIn(eco, HIGH);
  return d / 58.0;
}
void ruedas(int dcha, int izda) {
  digitalWrite(IN1, dcha >= 0 ? HIGH : LOW);  digitalWrite(IN2, dcha >= 0 ? LOW : HIGH);
  digitalWrite(IN3, izda >= 0 ? HIGH : LOW);  digitalWrite(IN4, izda >= 0 ? LOW : HIGH);
  analogWrite(ENA, abs(dcha));
  analogWrite(ENB, abs(izda));
}
void setup() {
  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  pinMode(trigd, OUTPUT); pinMode(ecod, INPUT);
  Serial3.begin(38400);
}
void loop() {${once}
${genList(prog.loop, 1)}
}
`;
}

export const EXAMPLE = () => ({
  setup: [],
  loop: [{ type: 'si', p: { op: '<', cm: 25 }, kids: [mk('parar')], other: [{ ...mk('adelante'), p: { pwm: 170 } }] }],
});

// ---------------- Interfaz (solo navegador) ----------------
export class BlockEditor {
  constructor(root, { onGenerate }) {
    this.root = root; this.onGenerate = onGenerate; this.prog = EXAMPLE();
    this.render();
  }
  render() {
    const pal = Object.entries(BLOCKS).map(([t, d]) => `<button data-add="${t}" title="Añadir al final de loop()">+ ${d.label}</button>`).join('');
    this.root.innerHTML = `<div class="bk-pal">${pal}</div>
      <div class="bk-sec"><b>Una sola vez (inicio)</b><div class="bk-list" data-list="setup"></div></div>
      <div class="bk-sec"><b>Siempre (loop)</b><div class="bk-list" data-list="loop"></div></div>
      <div class="bk-foot"><button class="primary" data-act="use">Generar C++ y cargar</button></div>`;
    for (const k of ['setup', 'loop']) this.root.querySelector(`[data-list="${k}"]`).append(...this._list(this.prog[k], k));
    const sel = document.createElement('select'); sel.innerHTML = '<option value="">+ añadir al inicio…</option>' + Object.entries(BLOCKS).filter(([, x]) => !x.container).map(([t, x]) => `<option value="${t}">${x.label}</option>`).join('');
    sel.onchange = () => { if (sel.value) { this.prog.setup.push(mk(sel.value)); this.render(); } };
    this.root.querySelector('[data-list="setup"]').after(sel);
    this.root.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { this.prog.loop.push(mk(b.dataset.add)); this.render(); });
    this.root.querySelector('[data-act="use"]').onclick = () => { const g = generateWithMap(this.prog); this.map = g.map; this.mapSrc = g.code; this.onGenerate(g.code); };
  }
  /** Resalta el bloque que generó la línea `line` del C++ en ejecución (si el código actual viene de estos bloques). */
  highlightLine(line) {
    this.root.querySelectorAll('.bk-active').forEach(e => e.classList.remove('bk-active'));
    const id = this.map && this.map[line];
    if (id) this.root.querySelector(`[data-bk="${id}"]`)?.classList.add('bk-active');
  }
  _list(list, path) {
    return list.map((b, i) => this._block(b, list, i));
  }
  _block(b, list, i) {
    const d = BLOCKS[b.type]; const el = document.createElement('div'); el.className = 'bk' + (d.container ? ' bk-c' : ''); el.dataset.bk = blockId(b);
    const head = document.createElement('div'); head.className = 'bk-h';
    head.append(Object.assign(document.createElement('span'), { textContent: d.label }));
    for (const q of d.params) {
      const inp = q.opts ? Object.assign(document.createElement('select'), { innerHTML: q.opts.map(o => `<option>${o}</option>`).join('') }) : Object.assign(document.createElement('input'), { type: 'number' });
      inp.value = b.p[q.k]; inp.oninput = () => { b.p[q.k] = q.opts ? inp.value : Number(inp.value); };
      head.append(inp, Object.assign(document.createElement('small'), { textContent: q.unit && !q.opts ? q.unit : '' }));
    }
    const mv = (txt, f) => { const x = document.createElement('button'); x.textContent = txt; x.className = 'bk-x'; x.onclick = f; return x; };
    head.append(mv('↑', () => { if (i > 0) { [list[i - 1], list[i]] = [list[i], list[i - 1]]; this.render(); } }),
      mv('↓', () => { if (i < list.length - 1) { [list[i + 1], list[i]] = [list[i], list[i + 1]]; this.render(); } }),
      mv('✕', () => { list.splice(i, 1); this.render(); }));
    el.append(head);
    if (d.container) {
      const sub = (lbl, arr) => {
        const w = document.createElement('div'); w.className = 'bk-sub'; w.append(Object.assign(document.createElement('small'), { textContent: lbl }));
        w.append(...this._list(arr, ''));
        const sel = document.createElement('select'); sel.innerHTML = '<option value="">+ añadir…</option>' + Object.entries(BLOCKS).filter(([, x]) => !x.container).map(([t, x]) => `<option value="${t}">${x.label}</option>`).join('');
        sel.onchange = () => { if (sel.value) { arr.push(mk(sel.value)); this.render(); } };
        w.append(sel); return w;
      };
      el.append(sub(b.type === 'si' ? 'entonces' : 'hacer', b.kids)); if (b.type === 'si') el.append(sub('si no', b.other));
    }
    return el;
  }
}
