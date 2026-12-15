// Transpilador del subconjunto de C++/Arduino que usan los .ino del laboratorio -> JavaScript.
//
// Objetivo: ejecutar EL MISMO fichero .ino del robot real, sin modificarlo.
// Se respeta la semántica de tipos de un AVR (Arduino Mega 2560):
//   int = 16 bits, long = 32 bits, double = float de 32 bits, división entera, etc.
// El código generado son funciones generadoras (function*): cada sentencia hace
// `yield <línea>`, lo que permite pausar, ejecutar paso a paso y resaltar la línea activa.

export class CompileError extends Error {
  constructor(msg, line) { super(msg); this.line = line; this.name = 'CompileError'; }
}

/* ------------------------------------------------------------------ preprocesado */
function preprocess(src) {
  const macros = new Map();
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const out = lines.map((ln, i) => {
    const m = /^\s*#\s*(\w+)\s*(.*)$/.exec(ln);
    if (!m) return ln;
    if (m[1] === 'define') {
      const d = /^(\w+)(\(?)\s*(.*)$/.exec(m[2]);
      if (!d) throw new CompileError('#define mal formado', i + 1);
      if (d[2] === '(') throw new CompileError('Macros con argumentos (#define f(x) ...) no soportadas en el simulador', i + 1);
      macros.set(d[1], d[3].replace(/\/\/.*$/, '').trim());
    } // #include, #ifdef... se ignoran
    return '';
  });
  return { text: out.join('\n'), macros };
}

/* ------------------------------------------------------------------ léxico */
const OPS3 = ['<<=', '>>='];
const OPS2 = ['++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '==', '!=', '<=', '>=', '&&', '||', '<<', '>>', '->', '::'];

function lex(text, macros) {
  const toks = [];
  let i = 0, line = 1;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && text[i + 1] === '/') { while (i < n && text[i] !== '\n') i++; continue; }
    if (c === '/' && text[i + 1] === '*') {
      i += 2;
      while (i < n && !(text[i] === '*' && text[i + 1] === '/')) { if (text[i] === '\n') line++; i++; }
      i += 2; continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i; while (j < n && /\w/.test(text[j])) j++;
      toks.push({ t: 'id', v: text.slice(i, j), line }); i = j; continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(text[i + 1] || ''))) {
      let j = i;
      let isFloat = false, val;
      if (c === '0' && /[xX]/.test(text[i + 1] || '')) {
        j = i + 2; while (j < n && /[0-9a-fA-F]/.test(text[j])) j++;
        val = parseInt(text.slice(i + 2, j), 16);
      } else if (c === '0' && /[bB]/.test(text[i + 1] || '')) {
        j = i + 2; while (j < n && /[01]/.test(text[j])) j++;
        val = parseInt(text.slice(i + 2, j), 2);
      } else {
        while (j < n && /[0-9]/.test(text[j])) j++;
        if (text[j] === '.') { isFloat = true; j++; while (j < n && /[0-9]/.test(text[j])) j++; }
        if (/[eE]/.test(text[j] || '') && /[-+0-9]/.test(text[j + 1] || '')) {
          isFloat = true; j += 2; while (j < n && /[0-9]/.test(text[j])) j++;
        }
        val = parseFloat(text.slice(i, j));
        if (!isFloat && c === '0' && j - i > 1) val = parseInt(text.slice(i, j), 8);
      }
      let suf = '';
      while (j < n && /[uUlLfF]/.test(text[j])) suf += text[j++];
      const lsuf = suf.toLowerCase();
      toks.push({ t: 'num', v: val, isFloat: isFloat || lsuf === 'f', long: lsuf.includes('l'), unsigned: lsuf.includes('u'), line });
      i = j; continue;
    }
    if (c === '"') {
      let j = i + 1, s = '';
      while (j < n && text[j] !== '"') {
        if (text[j] === '\\') { j++; const e = text[j]; s += e === 'n' ? '\n' : e === 't' ? '\t' : e === 'r' ? '\r' : e === '0' ? '\0' : e; }
        else s += text[j];
        j++;
      }
      toks.push({ t: 'str', v: s, line }); i = j + 1; continue;
    }
    if (c === "'") {
      let j = i + 1, s;
      if (text[j] === '\\') { const e = text[j + 1]; s = e === 'n' ? 10 : e === 't' ? 9 : e === 'r' ? 13 : e === '0' ? 0 : e.charCodeAt(0); j += 2; }
      else { s = text.charCodeAt(j); j++; }
      if (text[j] !== "'") throw new CompileError('Literal de carácter mal formado', line);
      toks.push({ t: 'chr', v: s, line }); i = j + 1; continue;
    }
    const o3 = text.slice(i, i + 3), o2 = text.slice(i, i + 2);
    if (OPS3.includes(o3)) { toks.push({ t: 'op', v: o3, line }); i += 3; continue; }
    if (OPS2.includes(o2)) { toks.push({ t: 'op', v: o2, line }); i += 2; continue; }
    if ('+-*/%=<>!&|^~?:;,.(){}[]'.includes(c)) { toks.push({ t: 'op', v: c, line }); i++; continue; }
    throw new CompileError(`Carácter no reconocido: '${c}'`, line);
  }
  toks.push({ t: 'eof', v: '<fin>', line });
  // expansión de macros objeto (#define NOMBRE valor)
  if (macros.size) {
    const expand = (tk, depth = 0) => {
      if (tk.t === 'id' && macros.has(tk.v) && depth < 8) {
        const sub = lex(macros.get(tk.v), new Map()).slice(0, -1).map(x => ({ ...x, line: tk.line }));
        return sub.flatMap(x => expand(x, depth + 1));
      }
      return [tk];
    };
    return toks.flatMap(t => expand(t));
  }
  return toks;
}

/* ------------------------------------------------------------------ tipos */
// Tipos internos: void bool i8 u8 i16 u16 i32 u32 f32 str  (+ 'Serial', 'fn')
const TYPE_WORDS = new Set(['void', 'bool', 'boolean', 'char', 'int', 'short', 'long', 'float', 'double', 'String', 'byte', 'word',
  'unsigned', 'signed', 'const', 'volatile', 'static', 'extern', 'register', 'inline',
  'uint8_t', 'uint16_t', 'uint32_t', 'int8_t', 'int16_t', 'int32_t', 'size_t']);
const QUALIFIERS = new Set(['const', 'volatile', 'static', 'extern', 'register', 'inline']);
const REAL_BASES = new Set(['void', 'bool', 'boolean', 'char', 'int', 'short', 'long', 'float', 'double', 'String', 'byte', 'word',
  'uint8_t', 'uint16_t', 'uint32_t', 'int8_t', 'int16_t', 'int32_t', 'size_t', 'unsigned', 'signed']);

function resolveType(words) {
  const w = words.filter(x => !QUALIFIERS.has(x));
  const uns = w.includes('unsigned');
  const longs = w.filter(x => x === 'long').length;
  const b = w.filter(x => x !== 'unsigned' && x !== 'signed' && x !== 'long');
  const base = b[0];
  if (base === 'void') return 'void';
  if (base === 'bool' || base === 'boolean') return 'bool';
  if (base === 'String') return 'str';
  if (base === 'float' || base === 'double') return 'f32';
  if (base === 'char') return uns ? 'u8' : 'i8';
  if (base === 'byte' || base === 'uint8_t') return 'u8';
  if (base === 'int8_t') return 'i8';
  if (base === 'word' || base === 'uint16_t') return 'u16';
  if (base === 'int16_t') return 'i16';
  if (base === 'uint32_t' || base === 'size_t') return 'u32';
  if (base === 'int32_t') return 'i32';
  if (base === 'short') return uns ? 'u16' : 'i16';
  if (longs > 0 || base === 'long') return uns ? 'u32' : 'i32';
  return uns ? 'u16' : 'i16'; // int / unsigned
}
const isInt = t => ['bool', 'i8', 'u8', 'i16', 'u16', 'i32', 'u32'].includes(t);
const isNum = t => isInt(t) || t === 'f32';

function arithType(a, b) {
  if (a === 'f32' || b === 'f32') return 'f32';
  if (a === 'u32' || b === 'u32') return 'u32';
  if (a === 'i32' || b === 'i32') return 'i32';
  if (a === 'u16' || b === 'u16') return 'u16';
  return 'i16';
}
function promote(t) { return (t === 'f32') ? 'f32' : (['i32', 'u32', 'u16'].includes(t) ? t : 'i16'); }

function wrap(t, code) {
  switch (t) {
    case 'i8': return `((${code})<<24>>24)`;
    case 'u8': return `((${code})&255)`;
    case 'i16': return `((${code})<<16>>16)`;
    case 'u16': return `((${code})&65535)`;
    case 'i32': return `((${code})|0)`;
    case 'u32': return `((${code})>>>0)`;
    case 'bool': return `((${code})?1:0)`;
    case 'f32': return `Math.fround(${code})`;
    default: return code;
  }
}
function coerce(code, from, to) {
  if (from === to || to === 'void' || !to) return code;
  if (to === 'str') return from === 'str' ? code : `$S.from(${JSON.stringify(kindOf(from))},${code})`;
  if (from === 'str') return code;
  if (to === 'f32') return from === 'f32' ? code : (isInt(from) && ['bool', 'i8', 'u8', 'i16', 'u16'].includes(from) ? code : `Math.fround(${code})`);
  if (isInt(to)) {
    if (to === 'bool') return `((${code})!==0?1:0)`;
    // ampliación segura sin envolver
    const widen = { i8: ['bool'], u8: ['bool'], i16: ['bool', 'i8', 'u8'], u16: ['bool', 'u8'], i32: ['bool', 'i8', 'u8', 'i16', 'u16'], u32: ['bool', 'u8', 'u16'] };
    if ((widen[to] || []).includes(from)) return code;
    return wrap(to, code);
  }
  return code;
}
function kindOf(t) { return t === 'f32' ? 'f' : t === 'str' ? 's' : t === 'i8' || t === 'u8' ? 'c' : t === 'bool' ? 'b' : 'i'; }

const JS_RESERVED = new Set(['break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof', 'new', 'null', 'return', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield', 'let', 'static', 'await', 'async', 'of', 'eval', 'arguments', 'undefined', 'NaN', 'Infinity', 'Math', 'Object', 'Array', 'String', 'Number']);
const jsName = n => (JS_RESERVED.has(n) || n === 'String') ? `${n}_` : n;

/* constantes de Arduino */
const CONSTS = {
  HIGH: [1, 'i16'], LOW: [0, 'i16'], INPUT: [0, 'i16'], OUTPUT: [1, 'i16'], INPUT_PULLUP: [2, 'i16'],
  true: [1, 'bool'], false: [0, 'bool'], NULL: [0, 'i16'], LED_BUILTIN: [13, 'i16'],
  CHANGE: [1, 'i16'], FALLING: [2, 'i16'], RISING: [3, 'i16'],
  DEC: [10, 'i16'], HEX: [16, 'i16'], BIN: [2, 'i16'], OCT: [8, 'i16'],
  PI: [Math.fround(Math.PI), 'f32'], M_PI: [Math.fround(Math.PI), 'f32'], HALF_PI: [Math.fround(Math.PI / 2), 'f32'], TWO_PI: [Math.fround(Math.PI * 2), 'f32'],
  DEG_TO_RAD: [Math.fround(Math.PI / 180), 'f32'], RAD_TO_DEG: [Math.fround(180 / Math.PI), 'f32'],
};
for (let i = 0; i < 16; i++) CONSTS['A' + i] = [54 + i, 'i16'];

/* funciones integradas: [tipo devuelto, tipos de los parámetros] */
const BUILTINS = {
  pinMode: ['void', ['i16', 'i16']], digitalWrite: ['void', ['i16', 'i16']], digitalRead: ['i16', ['i16']],
  analogWrite: ['void', ['i16', 'i16']], analogRead: ['i16', ['i16']], analogReference: ['void', ['i16']],
  millis: ['u32', []], micros: ['u32', []], delay: ['void', ['u32']], delayMicroseconds: ['void', ['u16']],
  pulseIn: ['u32', ['i16', 'i16', 'u32']], pulseInLong: ['u32', ['i16', 'i16', 'u32']],
  attachInterrupt: ['void', ['i16', 'fn', 'i16']], detachInterrupt: ['void', ['i16']],
  digitalPinToInterrupt: ['i16', ['i16']], noInterrupts: ['void', []], interrupts: ['void', []],
  sqrt: ['f32', ['f32']], sin: ['f32', ['f32']], cos: ['f32', ['f32']], tan: ['f32', ['f32']],
  asin: ['f32', ['f32']], acos: ['f32', ['f32']], atan: ['f32', ['f32']], atan2: ['f32', ['f32', 'f32']],
  pow: ['f32', ['f32', 'f32']], exp: ['f32', ['f32']], log: ['f32', ['f32']], log10: ['f32', ['f32']],
  floor: ['f32', ['f32']], ceil: ['f32', ['f32']], fabs: ['f32', ['f32']], fmod: ['f32', ['f32', 'f32']],
  round: ['i32', ['f32']], radians: ['f32', ['f32']], degrees: ['f32', ['f32']], sq: ['*', ['*']],
  isnan: ['bool', ['f32']], isinf: ['bool', ['f32']],
  random: ['i32', ['i32', 'i32']], randomSeed: ['void', ['u32']],
  map: ['i32', ['i32', 'i32', 'i32', 'i32', 'i32']],
  abs: ['*', ['*']], min: ['*', ['*', '*']], max: ['*', ['*', '*']], constrain: ['*', ['*', '*', '*']],
  F: ['str', ['str']], PSTR: ['str', ['str']],
};
const SERIALS = new Set(['Serial', 'Serial1', 'Serial2', 'Serial3']);
const SERIAL_METHODS = {
  begin: 'void', end: 'void', available: 'i16', read: 'i16', peek: 'i16', readString: 'str', readStringUntil: 'str',
  parseInt: 'i32', parseFloat: 'f32', setTimeout: 'void', flush: 'void', print: 'u32', println: 'u32', write: 'u32',
  availableForWrite: 'i16', find: 'bool',
};
const STR_METHODS = {
  length: 'u16', charAt: 'i8', toInt: 'i32', toFloat: 'f32', substring: 'str', indexOf: 'i16', lastIndexOf: 'i16',
  equals: 'bool', equalsIgnoreCase: 'bool', concat: 'bool', trim: 'void', toUpperCase: 'void', toLowerCase: 'void',
  startsWith: 'bool', endsWith: 'bool', isEmpty: 'bool', c_str: 'str', toString: 'str', compareTo: 'i16', remove: 'void', replace: 'void',
};

/* ------------------------------------------------------------------ parser */
class Parser {
  constructor(toks) { this.toks = toks; this.p = 0; this.userTypes = new Set(); this.structs = new Map(); this.structVars = new Map(); }
  get cur() { return this.toks[this.p]; }
  peek(k = 1) { return this.toks[Math.min(this.p + k, this.toks.length - 1)]; }
  err(msg, tk = this.cur) { throw new CompileError(msg, tk.line); }
  isOp(v, tk = this.cur) { return tk.t === 'op' && tk.v === v; }
  isId(v, tk = this.cur) { return tk.t === 'id' && tk.v === v; }
  eat(v) { if (this.isOp(v)) { this.p++; return true; } return false; }
  expect(v) { if (!this.eat(v)) this.err(`Se esperaba '${v}' y se encontró '${this.cur.v}'`); }
  ident() { if (this.cur.t !== 'id') this.err(`Se esperaba un identificador y se encontró '${this.cur.v}'`); return this.toks[this.p++].v; }

  atTypeStart(k = 0) {
    const tk = this.peek(k);
    return tk.t === 'id' && (TYPE_WORDS.has(tk.v) || this.userTypes.has(tk.v) || this.structs.has(tk.v));
  }
  parseType() {
    const words = []; const line = this.cur.line;
    if (this.cur.t === 'id' && this.structs.has(this.cur.v)) { const nm = this.toks[this.p++].v; return { t: 'struct', struct: nm, isConst: false, line }; }
    while (this.cur.t === 'id' && (TYPE_WORDS.has(this.cur.v) || this.userTypes.has(this.cur.v))) words.push(this.toks[this.p++].v);
    if (!words.some(w => REAL_BASES.has(w) || this.userTypes.has(w))) this.err('Tipo no válido', this.toks[this.p - 1] || this.cur);
    if (this.isOp('*')) this.err('Los punteros no están soportados en el simulador', this.cur);
    return { t: resolveType(words), isConst: words.includes('const'), line };
  }

  parseProgram() {
    const items = [];
    while (this.cur.t !== 'eof') {
      if (this.isId('enum')) { items.push(...this.parseEnum()); continue; }
      if (this.isId('struct')) { items.push(...this.parseStruct()); continue; }
      if (this.isId('class') || this.isId('typedef') || this.isId('template') || this.isId('namespace'))
        this.err(`'${this.cur.v}' no está soportado en el simulador (subconjunto C de Arduino)`);
      if (this.eat(';')) continue;
      const line = this.cur.line;
      const type = this.parseType();
      const name = this.ident();
      if (this.isOp('(')) items.push(this.parseFunction(type, name, line));
      else { const v = this.parseVarRest(type, name, line, true); if (v.k === 'varmulti') items.push(...v.items); else items.push(v); }
    }
    return items;
  }
  /** struct Nombre { tipo a, b; ... } [variables];  Campos escalares; cada variable se aplana en variables `v$campo`. */
  parseStruct() {
    const line = this.cur.line; this.p++;
    const name = this.ident();
    if (!this.isOp('{')) this.err('Solo se admite «struct Nombre { campos };»', this.cur);
    this.expect('{');
    const fields = [];
    while (!this.isOp('}')) {
      const ft = this.parseType(); if (ft.t === 'struct') this.err('Structs anidados no soportados', this.cur);
      for (;;) {
        const fn = this.ident();
        if (this.isOp('[')) this.err('Arrays dentro de un struct no soportados', this.cur);
        fields.push({ type: ft.t, name: fn }); if (!this.eat(',')) break;
      }
      this.expect(';');
    }
    this.expect('}');
    this.structs.set(name, fields);
    const out = [];
    if (this.cur.t === 'id') { const nm = this.ident(); const v = this.parseVarRest({ t: 'struct', struct: name, isConst: false, line }, nm, line, true); out.push(...(v.k === 'varmulti' ? v.items : [v])); }
    else this.expect(';');
    return out;
  }
  /** enum [Nombre] { A, B = 5, C };  → constantes int globales; «Nombre» pasa a ser un alias de int */
  parseEnum() {
    const line = this.cur.line; this.p++;
    if (this.isId('class') || this.isId('struct')) this.err('enum class no está soportado (usar enum de C)');
    if (this.cur.t === 'id' && !this.isOp('{')) { this.userTypes.add(this.cur.v); this.p++; }
    this.expect('{');
    const vars = []; let prev = null;
    while (!this.isOp('}')) {
      const nl = this.cur.line; const name = this.ident(); let init;
      if (this.eat('=')) init = this.parseAssign();
      else init = prev === null ? { k: 'num', v: 0, line: nl } : { k: 'bin', op: '+', l: { k: 'id', name: prev, line: nl }, r: { k: 'num', v: 1, line: nl }, line: nl };
      vars.push({ name, arr: null, init, line: nl }); prev = name;
      if (!this.eat(',')) break;
    }
    this.expect('}');
    // «enum E {...} variable;» declara variables del tipo
    const out = [{ k: 'var', type: 'i16', isConst: true, vars, line, isGlobal: true }];
    if (this.cur.t === 'id') { const nm = this.ident(); out.push(this.parseVarRest({ t: 'i16', isConst: false, line }, nm, line, true)); } else this.expect(';');
    return out;
  }
  parseFunction(ret, name, line) {
    this.expect('(');
    const params = [];
    if (this.isId('void') && this.isOp(')', this.peek())) this.p++;
    while (!this.isOp(')')) {
      const t = this.parseType(); if (t.t === 'struct') this.err('Pasar structs como parámetro no está soportado (usa sus campos)', this.cur);
      let ref = false; if (this.isOp('&')) { this.p++; ref = true; }
      const pname = this.ident();
      if (this.isOp('[')) this.err('Parámetros de tipo array no soportados', this.cur);
      params.push({ type: t.t, name: pname, ref });
      if (!this.eat(',')) break;
    }
    this.expect(')');
    if (this.eat(';')) return { k: 'proto', name, line };
    const body = this.parseBlock();
    return { k: 'func', ret: ret.t, name, params, body, line };
  }
  parseVarRest(type, firstName, line, isGlobal) {
    const vars = [];
    let name = firstName;
    for (;;) {
      let arr = null, dims = null;
      if (this.eat('[')) { arr = this.isOp(']') ? 'auto' : this.parseExpr(); this.expect(']'); }
      while (arr && this.eat('[')) { (dims ||= []).push(this.parseExpr()); this.expect(']'); }   // arrays multidimensionales
      let init = null;
      if (this.eat('=')) init = this.isOp('{') ? this.parseInitList() : this.parseAssign();
      vars.push({ name, arr, dims, init, line: this.cur.line });
      if (this.eat(',')) { name = this.ident(); continue; }
      break;
    }
    this.expect(';');
    if (type.t === 'struct') {
      const fields = this.structs.get(type.struct), items = [];
      for (const v of vars) {
        if (v.arr) this.err('Arrays de structs no soportados', this.cur);
        if (this.structVars.has(v.name) && this.structVars.get(v.name) !== type.struct) this.err(`El nombre '${v.name}' ya se usa con otro tipo de struct`, this.cur);
        this.structVars.set(v.name, type.struct);
        if (v.init && v.init.k !== 'initlist') this.err('Un struct solo se inicializa con {a, b, ...}', this.cur);
        const inits = v.init ? v.init.items : [];
        fields.forEach((f, i) => items.push({ k: 'var', type: f.type, isConst: type.isConst, vars: [{ name: `${v.name}$${f.name}`, arr: null, dims: null, init: inits[i] || null, line: v.line }], line, isGlobal }));
      }
      return { k: 'varmulti', items, line };
    }
    return { k: 'var', type: type.t, isConst: type.isConst, vars, line, isGlobal };
  }
  parseInitList() {
    this.expect('{'); const items = [];
    while (!this.isOp('}')) { items.push(this.isOp('{') ? this.parseInitList() : this.parseAssign()); if (!this.eat(',')) break; }
    this.expect('}');
    return { k: 'initlist', items };
  }

  parseBlock() {
    const line = this.cur.line;
    this.expect('{'); const body = [];
    while (!this.isOp('}')) { if (this.cur.t === 'eof') this.err('Falta cerrar una llave }'); body.push(this.parseStmt()); }
    this.expect('}');
    return { k: 'block', body, line };
  }
  parseStmt() {
    const tk = this.cur, line = tk.line;
    if (this.isOp('{')) return this.parseBlock();
    if (this.eat(';')) return { k: 'empty', line };
    if (tk.t === 'id') {
      switch (tk.v) {
        case 'if': {
          this.p++; this.expect('('); const c = this.parseExpr(); this.expect(')');
          const th = this.parseStmt(); let el = null;
          if (this.isId('else')) { this.p++; el = this.parseStmt(); }
          return { k: 'if', c, th, el, line };
        }
        case 'while': { this.p++; this.expect('('); const c = this.parseExpr(); this.expect(')'); return { k: 'while', c, body: this.parseStmt(), line }; }
        case 'do': {
          this.p++; const body = this.parseStmt();
          if (!this.isId('while')) this.err("Se esperaba 'while' tras el cuerpo de do"); this.p++;
          this.expect('('); const c = this.parseExpr(); this.expect(')'); this.expect(';');
          return { k: 'dowhile', c, body, line };
        }
        case 'for': {
          this.p++; this.expect('(');
          let init = null;
          if (this.atTypeStart()) { const ty = this.parseType(); const nm = this.ident(); init = this.parseVarRest(ty, nm, line, false); if (init.k === 'varmulti') this.err('Un struct no puede declararse dentro de for(...)', this.cur); }
          else if (this.eat(';')) init = null;
          else { init = { k: 'expr', e: this.parseExpr(), line }; this.expect(';'); }
          const c = this.isOp(';') ? null : this.parseExpr(); this.expect(';');
          const inc = this.isOp(')') ? null : this.parseExpr(); this.expect(')');
          return { k: 'for', init, c, inc, body: this.parseStmt(), line };
        }
        case 'return': { this.p++; const e = this.isOp(';') ? null : this.parseExpr(); this.expect(';'); return { k: 'return', e, line }; }
        case 'break': this.p++; this.expect(';'); return { k: 'break', line };
        case 'continue': this.p++; this.expect(';'); return { k: 'continue', line };
        case 'switch': {
          this.p++; this.expect('('); const e = this.parseExpr(); this.expect(')'); this.expect('{');
          const cases = [];
          while (!this.isOp('}')) {
            let label;
            if (this.isId('case')) { this.p++; label = this.parseTernary(); } else if (this.isId('default')) { this.p++; label = null; } else this.err("Se esperaba 'case' o 'default'");
            this.expect(':');
            const body = [];
            while (!this.isOp('}') && !this.isId('case') && !this.isId('default')) body.push(this.parseStmt());
            cases.push({ label, body });
          }
          this.expect('}');
          return { k: 'switch', e, cases, line };
        }
        case 'goto': this.err('goto no está soportado');
      }
      if (this.atTypeStart() && !this.isOp('(', this.peek())) {
        const ty = this.parseType(); const nm = this.ident();
        return this.parseVarRest(ty, nm, line, false);
      }
    }
    const e = this.parseExpr(); this.expect(';');
    return { k: 'expr', e, line };
  }

  parseExpr() { return this.parseAssign(); }
  parseAssign() {
    const l = this.parseTernary();
    if (this.cur.t === 'op' && ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='].includes(this.cur.v)) {
      const op = this.toks[this.p++].v; const r = this.parseAssign();
      return { k: 'assign', op, l, r, line: l.line };
    }
    return l;
  }
  parseTernary() {
    const c = this.parseBin(0);
    if (this.eat('?')) { const a = this.parseAssign(); this.expect(':'); const b = this.parseAssign(); return { k: 'cond', c, a, b, line: c.line }; }
    return c;
  }
  parseBin(minPrec) {
    const PREC = { '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7, '<<': 8, '>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10 };
    let l = this.parseUnary();
    for (;;) {
      const tk = this.cur;
      if (tk.t !== 'op' || !(tk.v in PREC) || PREC[tk.v] < minPrec || PREC[tk.v] === undefined) break;
      const prec = PREC[tk.v]; this.p++;
      const r = this.parseBin(prec + 1);
      l = { k: 'bin', op: tk.v, l, r, line: tk.line };
    }
    return l;
  }
  parseUnary() {
    const tk = this.cur;
    if (tk.t === 'op') {
      if (['-', '+', '!', '~'].includes(tk.v)) { this.p++; return { k: 'un', op: tk.v, e: this.parseUnary(), line: tk.line }; }
      if (tk.v === '++' || tk.v === '--') { this.p++; return { k: 'incdec', op: tk.v, prefix: true, e: this.parseUnary(), line: tk.line }; }
      if (tk.v === '&' || tk.v === '*') this.err('Punteros/direcciones (& *) no soportados', tk);
      if (tk.v === '(' && this.atTypeStart(1)) {
        // cast C: (tipo)expr
        const save = this.p; this.p++;
        const ty = this.parseType();
        if (this.eat(')')) return { k: 'cast', to: ty.t, e: this.parseUnary(), line: tk.line };
        this.p = save;
      }
    }
    if (tk.t === 'id' && tk.v === 'sizeof') this.err('sizeof no soportado');
    return this.parsePostfix();
  }
  parsePostfix() {
    let e = this.parsePrimary();
    for (;;) {
      const tk = this.cur;
      if (this.isOp('(')) {
        this.p++; const args = [];
        while (!this.isOp(')')) { args.push(this.parseAssign()); if (!this.eat(',')) break; }
        this.expect(')');
        e = { k: 'call', callee: e, args, line: tk.line };
      } else if (this.isOp('[')) { this.p++; const idx = this.parseExpr(); this.expect(']'); e = { k: 'index', obj: e, idx, line: tk.line }; }
      else if (this.isOp('.')) {
        this.p++; const prop = this.ident();
        if (e.k === 'id' && this.structVars.has(e.name)) {
          const fields = this.structs.get(this.structVars.get(e.name));
          if (!fields.some(f => f.name === prop)) this.err(`El struct '${this.structVars.get(e.name)}' no tiene el campo '${prop}'`, tk);
          e = { k: 'id', name: `${e.name}$${prop}`, line: tk.line };
        } else e = { k: 'member', obj: e, prop, line: tk.line };
      }
      else if (this.isOp('++') || this.isOp('--')) { this.p++; e = { k: 'incdec', op: tk.v, prefix: false, e, line: tk.line }; }
      else break;
    }
    return e;
  }
  parsePrimary() {
    const tk = this.cur;
    if (tk.t === 'num') { this.p++; return { k: 'num', v: tk.v, isFloat: tk.isFloat, long: tk.long, unsigned: tk.unsigned, line: tk.line }; }
    if (tk.t === 'str') { this.p++; let s = tk.v; while (this.cur.t === 'str') s += this.toks[this.p++].v; return { k: 'str', v: s, line: tk.line }; }
    if (tk.t === 'chr') { this.p++; return { k: 'chr', v: tk.v, line: tk.line }; }
    if (this.isOp('(')) { this.p++; const e = this.parseExpr(); this.expect(')'); return { k: 'paren', e, line: tk.line }; }
    if (tk.t === 'id') {
      if ((TYPE_WORDS.has(tk.v) || this.userTypes.has(tk.v)) && this.isOp('(', this.peek())) { // int(x), float(x), String(x)
        const ty = this.parseType(); this.expect('(');
        const args = []; while (!this.isOp(')')) { args.push(this.parseAssign()); if (!this.eat(',')) break; } this.expect(')');
        return { k: 'ctor', to: ty.t, args, line: tk.line };
      }
      this.p++; return { k: 'id', name: tk.v, line: tk.line };
    }
    this.err(`Expresión inesperada: '${tk.v}'`);
  }
}

/* ------------------------------------------------------------------ generador de código */
class Gen {
  constructor(items) {
    this.items = items;
    this.globals = new Map();   // nombre -> {t, arr}
    this.funcs = new Map();     // nombre -> primera firma {ret, params}
    this.overloads = new Map(); // nombre -> [firmas] (sobrecarga)
    this.fn = null;
    this.scopes = [];
    this.tmp = 0;
    this.localTypes = {};
  }
  e(msg, line) { throw new CompileError(msg, line); }

  gen() {
    const out = [];
    // 1) registrar firmas
    const counts = new Map(); for (const it of this.items) if (it.k === 'func') counts.set(it.name, (counts.get(it.name) || 0) + 1);
    for (const it of this.items) {
      if (it.k === 'func') {
        const sig = { ret: it.ret, params: it.params.map(p => p.type), refs: it.params.map(p => !!p.ref), defined: true };
        const list = this.overloads.get(it.name) || [];
        if (list.some(o => o.params.join() === sig.params.join() && o.refs.join() === sig.refs.join())) this.e(`Función '${it.name}' definida dos veces`, it.line);
        // Sobrecarga: con varias definiciones del mismo nombre cada una recibe un nombre JS propio (nombre$k)
        sig.js = (counts.get(it.name) > 1) ? `${it.name}$${list.length}` : jsName(it.name);
        list.push(sig); this.overloads.set(it.name, list); it.js = sig.js;
        if (!this.funcs.has(it.name)) this.funcs.set(it.name, sig);
      } else if (it.k === 'proto') { /* se ignora */ }
      else if (it.k === 'var') {
        for (const v of it.vars) {
          if (this.globals.has(v.name)) this.e(`Variable global '${v.name}' declarada dos veces`, it.line);
          this.globals.set(v.name, { t: it.type, arr: !!v.arr, nd: v.dims ? v.dims.length + 1 : 1, isConst: it.isConst });
        }
      }
    }
    if (!this.funcs.has('setup')) this.e("Falta la función void setup()", 1);
    if (!this.funcs.has('loop')) this.e("Falta la función void loop()", 1);
    // 2) declaraciones globales (cero-inicializadas)
    const gnames = [];
    for (const it of this.items) if (it.k === 'var') for (const v of it.vars) {
      gnames.push(v.name);
      out.push(`let ${jsName(v.name)} = ${this.zero(it.type, v)};`);
    }
    // 3) inicializadores en orden (generador)
    const init = [];
    this.fn = { hoist: [], tmp: 0, name: '$init' }; this.scopes = [new Map()];
    for (const it of this.items) if (it.k === 'var') for (const v of it.vars) {
      if (v.init) init.push(this.genVarInit(jsName(v.name), it.type, v, true));
    }
    const hoistInit = this.fn.hoist.length ? `let ${this.fn.hoist.join(',')};` : '';
    out.push(`function* $init(){ ${hoistInit} ${init.join('\n')} }`);
    // 4) funciones
    for (const it of this.items) if (it.k === 'func') out.push(this.genFunc(it));
    const fnMap = [...this.funcs.entries()].map(([n, f]) => `${JSON.stringify(n)}:${f.js}`).join(',');
    const gget = gnames.map(n => `${JSON.stringify(n)}:${jsName(n)}`).join(',');
    const gset = gnames.map(n => `case ${JSON.stringify(n)}: ${this.globals.get(n).arr ? 'return false' : `${jsName(n)}=v; return true`};`).join(' ');
    out.push(`return { init:$init, setup, loop, fns:{${fnMap}}, getGlobals:()=>({${gget}}), setGlobal:(n,v)=>{switch(n){${gset} default: return false;}} };`);
    const meta = {
      globals: Object.fromEntries([...this.globals].map(([k, v]) => [k, { type: v.t, array: v.arr }])),
      locals: this.localTypes,
    };
    return { code: out.join('\n'), meta };
  }

  zero(t, v) {
    if (v.arr) {
      if (v.arr === 'auto') return `[]`;
      const n = this.constInt(v.arr), z = t === 'str' ? '""' : 0;
      if (v.dims) { const ds = v.dims.map(d => this.constInt(d)); const mk = (k) => k === ds.length ? String(z) : `Array.from({length:${ds[k]}},()=>${mk(k + 1)})`; return `Array.from({length:${n}},()=>${mk(0)})`; }
      return `new Array(${n}).fill(${z})`;
    }
    return t === 'str' ? '""' : '0';
  }
  constInt(ex) {
    if (ex.k === 'num') return ex.v;
    if (ex.k === 'paren') return this.constInt(ex.e);
    if (ex.k === 'id' && CONSTS[ex.name]) return CONSTS[ex.name][0];
    if (ex.k === 'bin') { const a = this.constInt(ex.l), b = this.constInt(ex.r); return ex.op === '+' ? a + b : ex.op === '-' ? a - b : ex.op === '*' ? a * b : Math.trunc(a / b); }
    this.e('El tamaño de un array debe ser una constante', ex.line);
  }

  /** Resolución de sobrecarga: coste 0 = tipo idéntico, 1 = conversión numérica; las referencias exigen tipo exacto y lvalue. */
  resolveOverload(name, gs, line) {
    const cands = (this.overloads.get(name) || []).filter(o => o.params.length === gs.length);
    const all = this.overloads.get(name) || [];
    if (!cands.length) { const f = all[0]; this.e(`'${name}' espera ${f.params.length} argumento(s) y recibe ${gs.length}`, line); }
    const num = t => t !== 'str' && t !== 'fn' && t !== 'Serial';
    const scored = [];
    for (const o of cands) {
      let cost = 0, ok = true;
      o.params.forEach((pt, i) => {
        const g = gs[i];
        if (o.refs[i]) { if (!g.lval || g.t !== pt) ok = false; }
        else if (g.t !== pt) { if (num(g.t) && num(pt)) cost += 1; else if (g.t === 'str' || pt === 'str') cost += 1; else ok = false; }
      });
      if (ok) scored.push({ o, cost });
    }
    if (!scored.length) {
      if (all.length === 1) { // un solo candidato: mensajes de error específicos como antes
        const f = all[0]; gs.forEach((g, i) => { if (f.refs[i]) { if (!g.lval) this.e(`El argumento ${i + 1} de '${name}' se pasa por referencia y debe ser una variable`, line); this.e(`El argumento ${i + 1} de '${name}' se pasa por referencia: el tipo debe coincidir exactamente`, line); } });
      }
      this.e(`Ninguna sobrecarga de '${name}' acepta esos argumentos`, line);
    }
    scored.sort((a, b) => a.cost - b.cost);
    if (scored.length > 1 && scored[0].cost === scored[1].cost) this.e(`Llamada ambigua a '${name}': varias sobrecargas aceptan esos argumentos con la misma conversión`, line);
    return scored[0].o;
  }

  newTmp() { const n = `$t${this.fn.tmp++}`; this.fn.hoist.push(n); return n; }

  genFunc(f) {
    this.fn = { hoist: [], tmp: 0, name: f.name, ret: f.ret, locals: [] };
    this.scopes = [new Map()];
    const params = f.params.map(p => {
      const js0 = this.declareLocal(p.name, p.type, false, true, p.ref);
      return js0;
    });
    const body = this.genStmts(f.body.body);
    const loc = this.fn.locals; // {c, js}
    const hoist = [...loc.map(l => `${l.js}=${l.t === 'str' ? '""' : '0'}`).filter(s => !params.includes(s.split('=')[0])), ...this.fn.hoist];
    const getter = `()=>({${loc.map(l => `${JSON.stringify(l.c)}:${l.js}${l.ref ? '.v' : ''}`).join(',')}})`;
    this.localTypes[f.name] = Object.fromEntries(loc.map(l => [l.c, l.t]));
    return `function* ${f.js}(${params.join(',')}){ ${hoist.length ? 'let ' + hoist.join(',') + ';' : ''} $st.push([${JSON.stringify(f.name)},${getter}]); try { ${body} } finally { $st.pop(); } }`;
  }
  declareLocal(name, t, arr, isParam, ref = false, nd = 1) {
    const cur = this.scopes[this.scopes.length - 1];
    if (cur.has(name) && !isParam) this.e(`Variable '${name}' ya declarada en este bloque`, 0);
    let js = jsName(name);
    if (this.fn.locals.some(l => l.js === js)) js = `${js}$${this.fn.locals.length}`;
    cur.set(name, { js, t, arr, ref, nd });
    this.fn.locals.push({ c: name, js, t, ref });
    return js;
  }
  lookup(name) {
    for (let i = this.scopes.length - 1; i >= 0; i--) if (this.scopes[i].has(name)) return this.scopes[i].get(name);
    if (this.globals.has(name)) { const g = this.globals.get(name); return { js: jsName(name), t: g.t, arr: g.arr, nd: g.nd, global: true }; }
    return null;
  }

  genStmts(list) { return list.map(s => this.genStmt(s)).join('\n'); }
  genBlock(s) {
    this.scopes.push(new Map());
    const code = s.k === 'block' ? this.genStmts(s.body) : this.genStmt(s);
    this.scopes.pop();
    return `{ ${code} }`;
  }

  genVarInit(js, type, v, isGlobal) {
    if (!v.init) return '';
    if (v.arr) {
      if (v.init.k !== 'initlist') this.e('Un array se inicializa con { ... }', v.line);
      if (v.dims) {
        const ds = [this.constInt(v.arr), ...v.dims.map(d => this.constInt(d))], z = type === 'str' ? '""' : '0';
        const build = (init, k) => {
          const items = (init?.items || []).map(it => k === ds.length - 1 ? (() => { const g = this.expr(it); return coerce(g.c, g.t, type); })() : build(it, k + 1));
          while (items.length < ds[k]) items.push(k === ds.length - 1 ? z : build(null, k + 1));
          return `[${items.join(',')}]`;
        };
        return `${js} = ${build(v.init, 0)};`;
      }
      const n = v.arr === 'auto' ? v.init.items.length : this.constInt(v.arr);
      const items = v.init.items.map(it => { const g = this.expr(it); return coerce(g.c, g.t, type); });
      while (items.length < n) items.push(type === 'str' ? '""' : '0');
      return `${js} = [${items.join(',')}];`;
    }
    const g = this.expr(v.init);
    return `${js} = ${coerce(g.c, g.t, type)};`;
  }

  genStmt(s) {
    const y = `yield ${s.line};`;
    switch (s.k) {
      case 'empty': return '';
      case 'block': return this.genBlock(s);
      case 'varmulti': return s.items.map(i => this.genStmt(i)).join('\n');
      case 'var': {
        const parts = [y];
        for (const v of s.vars) {
          let arrSize = v.arr;
          const js = this.declareLocal(v.name, s.type, !!v.arr, false, false, v.dims ? v.dims.length + 1 : 1);
          const z = this.zero(s.type, v);
          if (v.arr) parts.push(`${js} = ${z};`);
          else if (!v.init) parts.push(`${js} = ${s.type === 'str' ? '""' : '0'};`);
          if (v.init) parts.push(this.genVarInit(js, s.type, v, false));
        }
        return parts.join(' ');
      }
      case 'expr': return `${y} ${this.expr(s.e, true).c};`;
      case 'if': {
        const c = this.expr(s.c);
        return `${y} if (${c.c}) ${this.genBlock(s.th)}${s.el ? ' else ' + this.genBlock(s.el) : ''}`;
      }
      case 'while': return `${y} while (${this.expr(s.c).c}) { yield ${s.line}; ${this.genBlockInner(s.body)} }`;
      case 'dowhile': return `${y} do { yield ${s.line}; ${this.genBlockInner(s.body)} } while (${this.expr(s.c).c});`;
      case 'for': {
        this.scopes.push(new Map());
        let init = '';
        if (s.init) init = s.init.k === 'var' ? this.genStmt(s.init).replace(/^yield \d+;\s*/, '') : `${this.expr(s.init.e, true).c};`;
        const c = s.c ? this.expr(s.c).c : 'true';
        const inc = s.inc ? this.expr(s.inc, true).c : '';
        const body = this.genBlockInner(s.body);
        this.scopes.pop();
        return `${y} ${init} for (; ${c}; ${inc}) { yield ${s.line}; ${body} }`;
      }
      case 'return': {
        if (!s.e) return `${y} return;`;
        const g = this.expr(s.e);
        return `${y} return ${coerce(g.c, g.t, this.fn.ret)};`;
      }
      case 'break': return `${y} break;`;
      case 'continue': return `${y} continue;`;
      case 'switch': {
        const g = this.expr(s.e);
        const cs = s.cases.map(c => {
          this.scopes.push(new Map());
          const lab = c.label ? `case ${this.expr(c.label).c}:` : 'default:';
          const b = this.genStmts(c.body);
          this.scopes.pop();
          return `${lab} ${b}`;
        }).join('\n');
        return `${y} switch (${g.c}) { ${cs} }`;
      }
    }
    this.e('Sentencia no soportada: ' + s.k, s.line);
  }
  genBlockInner(s) {
    this.scopes.push(new Map());
    const code = s.k === 'block' ? this.genStmts(s.body) : this.genStmt(s);
    this.scopes.pop();
    return code;
  }

  /* ---- expresiones: devuelven {c: código JS, t: tipo} */
  expr(n, stmt = false) {
    switch (n.k) {
      case 'paren': { const g = this.expr(n.e); return { c: `(${g.c})`, t: g.t }; }
      case 'num': {
        if (n.isFloat) return { c: String(Math.fround(n.v)), t: 'f32' };
        const t = n.long || n.v > 32767 ? (n.unsigned || n.v > 2147483647 ? 'u32' : 'i32') : (n.unsigned ? 'u16' : 'i16');
        return { c: String(n.v), t };
      }
      case 'chr': return { c: String(n.v), t: 'i8' };
      case 'str': return { c: JSON.stringify(n.v), t: 'str' };
      case 'id': {
        const loc = this.lookup(n.name);
        if (loc) {
          if (loc.arr) return { c: loc.js, t: loc.t, isArr: true, nd: loc.nd || 1 };
          return { c: loc.ref ? `${loc.js}.v` : loc.js, t: loc.t, lval: true };
        }
        if (CONSTS[n.name]) return { c: String(CONSTS[n.name][0]), t: CONSTS[n.name][1] };
        if (SERIALS.has(n.name)) return { c: `$.${n.name}`, t: 'Serial' };
        if (this.funcs.has(n.name)) return { c: this.funcs.get(n.name).js, t: 'fn' };
        this.e(`'${n.name}' no está declarado`, n.line);
      }
      case 'index': {
        const o = this.expr(n.obj), i = this.expr(n.idx);
        if (o.t === 'str' && !o.isArr) return { c: `$S.at(${o.c},${i.c})`, t: 'i8' };
        if (!o.isArr) this.e('Solo se pueden indexar arrays o String', n.line);
        if ((o.nd || 1) > 1) return { c: `${o.c}[${i.c}]`, t: o.t, isArr: true, nd: o.nd - 1 };
        return { c: `${o.c}[${i.c}]`, t: o.t, lval: true };
      }
      case 'cast': { const g = this.expr(n.e); return { c: coerce(g.c, g.t, n.to), t: n.to }; }
      case 'ctor': {
        if (n.to === 'str') {
          if (n.args.length === 0) return { c: '""', t: 'str' };
          const g = this.expr(n.args[0]); const ex = n.args[1] ? ',' + this.expr(n.args[1]).c : '';
          return { c: `$S.from(${JSON.stringify(kindOf(g.t))},${g.c}${ex})`, t: 'str' };
        }
        const g = this.expr(n.args[0]); return { c: coerce(g.c, g.t, n.to), t: n.to };
      }
      case 'un': {
        const g = this.expr(n.e);
        if (n.op === '!') return { c: `(${g.c}?0:1)`, t: 'bool' };
        if (g.t === 'str') this.e('Operador inválido sobre String', n.line);
        const t = promote(g.t);
        if (n.op === '-') return { c: t === 'f32' ? `(-${g.c})` : wrap(t, `-${g.c}`), t };
        if (n.op === '+') return { c: g.c, t };
        if (n.op === '~') return { c: wrap(t, `~${g.c}`), t };
        break;
      }
      case 'incdec': {
        const g = this.expr(n.e);
        if (!g.lval) this.e('Solo se puede incrementar una variable', n.line);
        const d = n.op === '++' ? '+' : '-';
        const upd = g.t === 'f32' ? `Math.fround(${g.c}${d}1)` : wrap(g.t, `${g.c}${d}1`);
        if (n.prefix || stmt) return { c: `(${g.c} = ${upd})`, t: g.t };
        const tmp = this.newTmp();
        return { c: `(${tmp} = ${g.c}, ${g.c} = ${upd}, ${tmp})`, t: g.t };
      }
      case 'bin': return this.binary(n);
      case 'cond': {
        const c = this.expr(n.c), a = this.expr(n.a), b = this.expr(n.b);
        const t = a.t === 'str' || b.t === 'str' ? 'str' : arithType(a.t, b.t);
        return { c: `(${c.c} ? ${coerce(a.c, a.t, t)} : ${coerce(b.c, b.t, t)})`, t };
      }
      case 'assign': return this.assign(n);
      case 'member': this.e('Acceso a miembro sin llamada no soportado', n.line);
      case 'call': return this.call(n);
    }
    this.e('Expresión no soportada: ' + n.k, n.line);
  }

  binary(n) {
    const l = this.expr(n.l), r = this.expr(n.r);
    const op = n.op;
    if (op === '&&' || op === '||') return { c: `((${l.c})${op}(${r.c})?1:0)`, t: 'bool' };
    if (l.t === 'str' || r.t === 'str') {
      if (op === '+') return { c: `$S.cat(${this.asStr(l)},${this.asStr(r)})`, t: 'str' };
      if (['==', '!=', '<', '>', '<=', '>='].includes(op)) return { c: `(${l.c}${op === '==' ? '===' : op === '!=' ? '!==' : op}${r.c}?1:0)`, t: 'bool' };
      this.e(`Operador '${op}' no válido con String`, n.line);
    }
    if (['==', '!=', '<', '>', '<=', '>='].includes(op)) {
      const jsop = op === '==' ? '===' : op === '!=' ? '!==' : op;
      return { c: `(${l.c}${jsop}${r.c}?1:0)`, t: 'bool' };
    }
    if (op === '<<' || op === '>>') {
      const t = promote(l.t);
      if (op === '<<') return { c: wrap(t, `${l.c}<<${r.c}`), t };
      return { c: wrap(t, t === 'u16' || t === 'u32' ? `${l.c}>>>${r.c}` : `${l.c}>>${r.c}`), t };
    }
    const t = arithType(l.t, r.t);
    const lc = l.c, rc = r.c;
    if (['&', '|', '^'].includes(op)) return { c: wrap(t, `${lc}${op}${rc}`), t };
    if (t === 'f32') {
      if (op === '%') this.e('El operador % no es válido con números decimales', n.line);
      return { c: `Math.fround(${lc}${op}${rc})`, t };
    }
    if (op === '/') return { c: wrap(t, `$idiv(${lc},${rc})`), t };
    if (op === '%') return { c: wrap(t, `$imod(${lc},${rc})`), t };
    if (op === '*' && (t === 'i32' || t === 'u32')) return { c: wrap(t, `Math.imul(${lc},${rc})`), t };
    return { c: wrap(t, `${lc}${op}${rc}`), t };
  }
  asStr(g) { return g.t === 'str' ? g.c : `$S.from(${JSON.stringify(kindOf(g.t))},${g.c})`; }

  assign(n) {
    const l = this.expr(n.l);
    if (!l.lval) this.e('El lado izquierdo de la asignación debe ser una variable', n.line);
    if (n.op === '=') {
      const r = this.expr(n.r);
      return { c: `(${l.c} = ${coerce(r.c, r.t, l.t)})`, t: l.t };
    }
    const bop = n.op.slice(0, -1);
    const r = this.expr(n.r);
    if (l.t === 'str') {
      if (bop !== '+') this.e(`Operador '${n.op}' no válido con String`, n.line);
      return { c: `(${l.c} = $S.cat(${l.c},${this.asStr(r)}))`, t: 'str' };
    }
    const fake = { k: 'bin', op: bop, l: { k: '$raw', g: l }, r: { k: '$raw', g: r }, line: n.line };
    const b = this.binaryRaw(bop, l, r, n.line);
    return { c: `(${l.c} = ${coerce(b.c, b.t, l.t)})`, t: l.t };
  }
  binaryRaw(op, l, r, line) {
    const save = this.expr;
    // reutiliza binary() con nodos ya generados
    const self = this;
    const node = { k: 'bin', op, l: { k: '$raw', g: l }, r: { k: '$raw', g: r }, line };
    this.expr = function (nn, st) { return nn.k === '$raw' ? nn.g : save.call(self, nn, st); };
    try { return this.binary(node); } finally { this.expr = save; }
  }

  call(n) {
    const cal = n.callee;
    // método: obj.metodo(args)
    if (cal.k === 'member') {
      const o = this.expr(cal.obj);
      const m = cal.prop;
      if (o.t === 'Serial') {
        if (!(m in SERIAL_METHODS)) this.e(`Serial.${m}() no está soportado en el simulador`, n.line);
        const args = n.args.map(a => this.expr(a));
        if (m === 'print' || m === 'println') {
          if (args.length === 0) return { c: `${o.c}.${m}(null)`, t: 'u32' };
          const a0 = args[0];
          const extra = args[1] ? ',' + args[1].c : '';
          return { c: `${o.c}.${m}(${JSON.stringify(kindOf(a0.t))},${a0.c}${extra})`, t: 'u32' };
        }
        return { c: `${o.c}.${m}(${args.map(a => a.c).join(',')})`, t: SERIAL_METHODS[m] };
      }
      if (o.t === 'str') {
        if (!(m in STR_METHODS)) this.e(`String.${m}() no está soportado en el simulador`, n.line);
        const args = n.args.map(a => this.expr(a).c).join(',');
        const mut = ['trim', 'toUpperCase', 'toLowerCase', 'remove', 'replace', 'concat'];
        if (mut.includes(m)) {
          if (!o.lval) this.e(`.${m}() solo puede aplicarse a una variable String`, n.line);
          return { c: `(${o.c} = $S.${m}(${o.c}${args ? ',' + args : ''}), 1)`, t: STR_METHODS[m] === 'void' ? 'void' : 'bool' };
        }
        return { c: `$S.${m}(${o.c}${args ? ',' + args : ''})`, t: STR_METHODS[m] };
      }
      this.e(`Llamada a método no soportada: .${m}()`, n.line);
    }
    if (cal.k !== 'id') this.e('Llamada a función no soportada', n.line);
    const name = cal.name;
    // función definida por el usuario
    if (this.funcs.has(name)) {
      const gs0 = n.args.map(a => this.expr(a));
      const f = this.resolveOverload(name, gs0, n.line);
      const args = gs0.map((g, i) => {
        if (f.refs[i]) {
          if (!g.lval) this.e(`El argumento ${i + 1} de '${name}' se pasa por referencia y debe ser una variable`, n.line);
          if (g.t !== f.params[i]) this.e(`El argumento ${i + 1} de '${name}' se pasa por referencia: el tipo debe coincidir exactamente`, n.line);
          return /^[\w$]+\.v$/.test(g.c) ? g.c.slice(0, -2) : `({get v(){return ${g.c}}, set v($x){${g.c}=$x}})`;
        }
        return coerce(g.c, g.t, f.params[i]);
      });
      return { c: `(yield* ${f.js}(${args.join(',')}))`, t: f.ret };
    }
    if (name === 'F' || name === 'PSTR') return this.expr(n.args[0]);
    const b = BUILTINS[name];
    if (!b) this.e(`La función '${name}' no existe (ni en el programa ni en la API de Arduino soportada)`, n.line);
    const [ret, ptypes] = b;
    if (n.args.length > ptypes.length || n.args.length < (name === 'random' ? 1 : name === 'pulseIn' || name === 'pulseInLong' ? 2 : ptypes.length))
      this.e(`'${name}' recibe ${ptypes.length} argumento(s)`, n.line);
    const gs = n.args.map(a => this.expr(a));
    if (ptypes[0] === '*') { // genéricas: abs, min, max, constrain, sq
      let t = gs.map(g => g.t).reduce((a, c) => arithType(a, c));
      if (name === 'abs') t = promote(gs[0].t);
      const cs = gs.map(g => coerce(g.c, g.t, t));
      const fn = { abs: 'abs', min: 'min', max: 'max', constrain: 'constrain', sq: 'sq' }[name];
      return { c: wrap(t, `$.${fn}(${cs.join(',')})`), t };
    }
    const args = gs.map((g, i) => ptypes[i] === 'fn' ? g.c : coerce(g.c, g.t, ptypes[i]));
    if (name === 'attachInterrupt') {
      if (gs[1].t !== 'fn') this.e('attachInterrupt necesita el nombre de una función', n.line);
      return { c: `$.attachInterrupt(${args[0]}, ${args[1]}, ${args[2]})`, t: 'void' };
    }
    if (name === 'random') return { c: `$.random(${args.join(',')})`, t: 'i32' };
    return { c: `$.${name}(${args.join(',')})`, t: ret };
  }
}

/* ------------------------------------------------------------------ API pública */
/** Compila un sketch. Devuelve {factory, js, meta}; factory($) devuelve el programa. Lanza CompileError. */
export function compileSketch(source) {
  const { text, macros } = preprocess(source);
  const toks = lex(text, macros);
  const items = new Parser(toks).parseProgram();
  const { code, meta } = new Gen(items).gen();
  let factory;
  try {
    // eslint-disable-next-line no-new-func
    factory = new Function('$', '$S', '$st', '$idiv', '$imod', code);
  } catch (e) { throw new CompileError('Error interno del transpilador: ' + e.message, 0); }
  return { factory, js: code, meta };
}
