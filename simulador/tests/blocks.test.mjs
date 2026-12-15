// Los bloques generan C++ compatible: debe compilar con el transpilador y resolver el reto 4 (parar a 20 cm).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generate, mk, BLOCKS } from '../src/ui/blocks.js';
import { Simulation } from '../src/sim/Simulation.js';

test('todos los bloques generan código que compila', () => {
  const prog = { setup: [mk('adelante')], loop: Object.keys(BLOCKS).map(mk) };
  const s = new Simulation(); s.loadScenario('e4'); s.load(generate(prog)); // lanza CompileError si no compila
  assert.ok(s.runner);
});

test('bloques: «si distancia < 22 parar, si no avanzar» detiene el robot cerca de 20 cm', () => {
  const si = { type: 'si', p: { op: '<', cm: 22 }, kids: [mk('parar')], other: [{ ...mk('adelante'), p: { pwm: 90 } }] };
  const s = new Simulation(); s.loadScenario('e4'); s.setChallenge('stop20'); s.load(generate({ setup: [], loop: [si] })); s.run();
  s.runVirtual(60, { stopWhen: x => x.challengeResult?.done || x.challengeResult?.fail });
  assert.equal(s.plant.collisions, 0);
  assert.ok(s.hal.peek('d').trueDist < 30, `dist ${s.hal.peek('d').trueDist}`);
});

test('repetir y esperar generan un bucle for con delay', () => {
  const r = mk('repetir'); r.kids.push(mk('esperar'));
  assert.match(generate({ setup: [], loop: [r] }), /for \(int k = 0; k < 4; k\+\+\) \{\n\s+delay\(500\);/);
});

import { generateWithMap, EXAMPLE as EX2, blockId } from '../src/ui/blocks.js';
test('correspondencia bloque ↔ línea de C++: sin centinelas y con mapa coherente', () => {
  const prog = EX2(); const { code, map } = generateWithMap(prog);
  assert.ok(!code.includes('/*@'));
  const lines = code.split('\n');
  const first = prog.loop[0];
  const l = Object.keys(map).find(k => map[k] === blockId(first));
  assert.ok(l, 'el primer bloque tiene línea');
  assert.ok(/ruedas|delay|if|for|Serial3/.test(lines[l - 1]), lines[l - 1]);
  assert.equal(generateWithMap(prog).code, code);   // determinista
});
