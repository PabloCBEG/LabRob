// Equivalencia transpilador <-> compilador real: los .ino ORIGINALES (sin tocar) se compilan con g++ contra
// un mock de Arduino.h y se ejecutan con las mismas entradas guionizadas que el transpilador.
// Deben producir: misma secuencia de órdenes a pines (digitalWrite/analogWrite con su marca de tiempo)
// y el mismo texto por Serial3 (telemetría).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SketchRunner } from '../src/runtime/SketchRunner.js';
import { ScriptedHal } from '../src/hal/ScriptedHal.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const orig = path.join(here, '..', 'examples', 'original');
const hasGpp = spawnSync('g++', ['--version']).status === 0;

// reescribe los tipos a anchos de AVR (int=16 bits, long=32 bits) para el compilador de escritorio
// (el IDE de Arduino genera los prototipos automáticamente; aquí hacemos lo mismo)
function prototypes(src) {
  const re = /^(void|int|double|float|long|unsigned long|String|bool)\s+(\w+)\s*\(([^)]*)\)\s*\{/gm;
  const out = []; let m;
  while ((m = re.exec(src))) out.push(`${m[1]} ${m[2]}(${m[3]});`);
  return out.join('\n') + '\n';
}
function avrize(src) {
  return (prototypes(src) + src)
    .replace(/\bunsigned\s+long\b/g, 'uint32_t').replace(/\bunsigned\s+int\b/g, 'uint16_t')
    .replace(/\blong\b/g, 'int32_t').replace(/\bint\b/g, 'int16_t');
}

const INJ = [{ atUs: 300000, str: '75' }, { atUs: 2500000, str: '130' }];

const SKETCHES = [...['modo1', 'modo2', 'modo3', 'modo4', 'modo4_', 'modo5', 'modo6'].map(m => [m, path.join(orig, `${m}.ino`)]),
  ...['ext_enum', 'ext_ref', 'ext_array2d', 'ext_overload', 'ext_struct'].map(m => [m, path.join(here, 'cpp', 'sketches', `${m}.ino`)])];
for (const [modo, file] of SKETCHES) {
  test(`equivalencia g++ vs transpilador: ${modo}`, { skip: !hasGpp && 'g++ no disponible' }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eq-'));
    const ino = path.join(dir, `${modo}.h`);
    fs.writeFileSync(ino, avrize(fs.readFileSync(file, 'utf8')));
    const exe = path.join(dir, 'a.out');
    execFileSync('g++', ['-std=c++17', '-O0', '-w', '-ffp-contract=off', `-DSKETCH="${ino}"`, '-I', path.join(here, 'cpp'), path.join(here, 'cpp', 'main.cpp'), '-o', exe]);
    const N = 400;
    const stdout = execFileSync(exe, [String(N), ...INJ.map(i => `${i.atUs}:${i.str}`)], { maxBuffer: 1 << 26 }).toString();
    const [logTxt, outTxt] = stdout.split('#OUT\n');
    const refLog = logTxt.trim().split('\n').filter(Boolean);

    const hal = new ScriptedHal({ injections: INJ });
    const r = new SketchRunner(fs.readFileSync(file, 'utf8'), hal);
    for (let i = 0; i < N + 1; i++) r.runOneLoop();
    // la última iteración queda "arrancada" (-1) sin ejecutar: igual que en C++ tras N llamadas a loop()
    const jsLog = hal.log.filter(l => !l.includes('|P|'));
    assert.equal(jsLog.length, refLog.length, 'mismo número de órdenes a pines');
    for (let i = 0; i < refLog.length; i++) assert.equal(jsLog[i], refLog[i], `orden #${i}`);
    assert.equal(hal.out, outTxt, 'misma telemetría por Serial3');
    assert.ok(refLog.length > 100, 'la prueba ejerce el programa');
  });
}
