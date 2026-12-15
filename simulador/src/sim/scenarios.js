// Escenarios progresivos y retos. Cada reto solo usa capacidades que el robot real tiene:
// 2 motores con PWM, 2 sensores HC-SR04, 2 encoders y el puerto serie (Bluetooth).
import { pointInPoly } from './geometry.js';

const stoppedFor = (sim, key, sec) => {
  const st = (sim._ch ||= {});
  const moving = Math.abs(sim.plant.v) > 0.3 || Math.abs(sim.plant.omega) > 0.02;
  if (moving) st[key] = null; else if (st[key] == null) st[key] = sim.timeS;
  return st[key] != null && sim.timeS - st[key] >= sec;
};
const inZone = (sim, z) => pointInPoly(sim.plant.pose.x, sim.plant.pose.y, [[z.x - z.w / 2, z.y - z.d / 2], [z.x + z.w / 2, z.y - z.d / 2], [z.x + z.w / 2, z.y + z.d / 2], [z.x - z.w / 2, z.y + z.d / 2]]);
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

export const SCENARIOS = [
  {
    id: 'lab-frontal', title: 'Laboratorio: pared al frente (modos 1 y 2)', level: 0, mount: 0, example: 'original/modo1.ino',
    description: 'Pared a 2 m. Es la situación de los modos 1 y 2 del robot real: el programa debe acercarse a la referencia (100 cm por defecto) y detenerse.',
    start: { x: -230, y: 0, deg: 0 },
    build(w) { w.addArena(600, 300); w.add({ kind: 'wall', fixed: true, label: 'Pared de pruebas', x: 0, y: 0, w: 6, d: 240, h: 30 }); },
    challenges: [{
      id: 'ref100', title: 'Detenerse a 100 cm (±7) de la pared', hint: 'Ejecuta modo1.ino sin tocarlo. Con el motor real (y el simulado) la zona muerta del PWM impide llegar exactamente: el robot real también se queda a 104-106 cm.',
      evaluate(sim) {
        const m = sim.hal.peek('d'); const ok = m.trueDist != null && Math.abs(m.trueDist - 100) <= 7;
        const still = stoppedFor(sim, 'a', 2);
        return { done: ok && still, msg: `distancia real ${m.trueDist == null ? '—' : m.trueDist.toFixed(1)} cm (objetivo 100 ± 7)` };
      },
    }],
  },
  {
    id: 'lab-lateral', title: 'Laboratorio: pared a la derecha (modos 3 y 4)', level: 0, mount: 1, example: 'original/modo3.ino',
    description: 'Pared larga a la derecha y sensores delantero/trasero: modo 3 (paralelo a la pared) y modo 4 (distancia de 50 cm). El robot empieza ligeramente desalineado.',
    start: { x: -230, y: -25, deg: -8 },
    build(w) { w.addArena(600, 300); w.add({ kind: 'wall', fixed: true, label: 'Pared lateral', x: 0, y: -75, w: 520, d: 5, h: 30 }); },
    challenges: [{
      id: 'paralelo', title: 'Avanzar paralelo a la pared (±3°) durante 5 s', hint: 'Mantén el ángulo phi cerca de 0.',
      evaluate(sim) {
        const st = (sim._ch ||= {});
        const dth = Math.abs(angDiff(sim.plant.pose.th, 0)) * 180 / Math.PI;
        const moving = sim.plant.v > 3;
        if (moving && dth < 3) st.par = st.par ?? sim.timeS; else st.par = null;
        return { done: st.par != null && sim.timeS - st.par >= 5, msg: `desviación ${dth.toFixed(1)}°` };
      },
    }],
  },
  {
    id: 'e1', title: '1 · Movimiento y orientación', level: 1, mount: 0, example: 'didactic/01_avanzar.ino',
    description: 'Arena vacía. Aprende a mover el robot: avanzar, girar y parar usando solo digitalWrite() y analogWrite().',
    start: { x: -150, y: 0, deg: 0 },
    build(w) { w.addArena(400, 300); w.zones.push({ id: 'goal', type: 'goal', x: -50, y: 0, w: 20, d: 60, label: 'Meta' }); w.zones.push({ id: 'start', type: 'start', x: -150, y: 0, w: 26, d: 26, label: 'Salida' }); },
    challenges: [
      { id: 'avanzar100', title: 'Avanzar 100 cm y parar', hint: 'Mide cuánto tarda el robot en recorrer 100 cm a un PWM dado y usa delay().',
        evaluate(sim) { const p = sim.plant.pose; const dx = p.x + 150, dy = p.y; const ok = Math.abs(dx - 100) <= 5 && Math.abs(dy) <= 8; return { done: ok && stoppedFor(sim, 'b', 1), msg: `avance ${dx.toFixed(1)} cm (objetivo 100 ± 5)` }; } },
      { id: 'giro90', title: 'Girar 90° a la izquierda sobre su eje', hint: 'Una rueda adelante y la otra atrás; ¿cuánto tiempo?',
        evaluate(sim) { const p = sim.plant.pose; const a = angDiff(p.th, Math.PI / 2) * 180 / Math.PI; const moved = Math.hypot(p.x + 150, p.y); return { done: Math.abs(a) <= 5 && moved < 8 && stoppedFor(sim, 'c', 1), msg: `giro ${(p.th * 180 / Math.PI).toFixed(1)}° (objetivo 90 ± 5)` }; } },
    ],
  },
  {
    id: 'e2', title: '2 · Control independiente de las ruedas', level: 2, mount: 0, example: 'didactic/02_arco.ino',
    description: 'Dos PWM distintos producen un arco. Llega a la zona de llegada con una trayectoria curva sin tocar los bloques.',
    start: { x: -170, y: -90, deg: 0 },
    build(w) {
      w.addArena(440, 300);
      w.add({ kind: 'box', label: 'Bloque', x: -20, y: -90, w: 30, d: 60, h: 20, color: 0x8a6d3b });
      w.zones.push({ id: 'goal', type: 'goal', x: 130, y: 70, w: 50, d: 50, label: 'Llegada' }); w.zones.push({ id: 'start', type: 'start', x: -170, y: -90, w: 26, d: 26, label: 'Salida' });
      w.lines.push({ pts: [[-170, -90], [-60, -90], [20, -40], [60, 30], [130, 70]], color: 0xf4d03f });
    },
    challenges: [{ id: 'llegada', title: 'Llegar a la zona de llegada sin chocar', hint: 'La línea amarilla es solo una guía: no hay sensor de línea.',
      evaluate(sim) { const z = sim.world.zones.find(z => z.id === 'goal'); return { done: inZone(sim, z) && sim.plant.collisions === 0 && stoppedFor(sim, 'd', 0.5), msg: `colisiones: ${sim.plant.collisions}` }; } }],
  },
  {
    id: 'e3', title: '3 · Medición de distancias', level: 3, mount: 0, example: 'didactic/03_medir.ino',
    description: 'Pared a 150 cm. Dispara el HC-SR04, mide el pulso ECHO con pulseIn() y convierte a cm (÷58). Aquí puedes comparar distancia real y medida.',
    start: { x: -100, y: 0, deg: 0 },
    build(w) { w.addArena(400, 300); w.add({ kind: 'wall', fixed: true, label: 'Pared', x: 60, y: 0, w: 6, d: 200, h: 30 }); },
    challenges: [{ id: 'imprime', title: 'Imprimir por Serial3 la distancia a la pared (error < 2 cm)', hint: 'Serial3.begin(38400) y Serial3.println(distancia).',
      evaluate(sim) { const m = sim.hal.peek('d'); const nums = (sim.lastSerialLine || '').split(/\s+/).map(Number).filter(n => !Number.isNaN(n)); const ok = m.trueDist != null && nums.some(n => Math.abs(n - m.trueDist) < 2); return { done: ok, msg: `real ${m.trueDist?.toFixed(1)} cm · última línea: "${(sim.lastSerialLine || '').trim()}"` }; } }],
  },
  {
    id: 'e4', title: '4 · Detección de obstáculos', level: 4, mount: 0, example: 'didactic/04_detener_20cm.ino',
    description: 'Un obstáculo en el camino. Detecta con el sensor y detente a 20 cm sin tocarlo.',
    start: { x: -180, y: 0, deg: 0 },
    build(w) { w.addArena(500, 300); w.add({ kind: 'box', label: 'Caja', x: 60, y: 0, w: 30, d: 60, h: 25, color: 0xb5651d }); },
    challenges: [{ id: 'stop20', title: 'Detenerse a 20 cm (±2) del obstáculo', hint: 'Compara la distancia medida con un umbral y para los motores.',
      evaluate(sim) { const m = sim.hal.peek('d'); const ok = m.trueDist != null && Math.abs(m.trueDist - 20) <= 2; return { done: ok && sim.plant.collisions === 0 && stoppedFor(sim, 'e', 1), msg: `distancia real ${m.trueDist?.toFixed(1) ?? '—'} cm · colisiones ${sim.plant.collisions}` }; } }],
  },
  {
    id: 'e5', title: '5 · Evitación de obstáculos', level: 5, mount: 0, example: 'didactic/05_evitar.ino',
    description: 'Varios obstáculos (uno se mueve). Llega a la zona de llegada sin chocar.',
    start: { x: -230, y: 0, deg: 0 },
    build(w) {
      w.addArena(560, 320);
      w.add({ kind: 'box', label: 'Caja A', x: -110, y: 20, w: 28, d: 70, h: 25, color: 0xb5651d });
      w.add({ kind: 'cyl', label: 'Cilindro', x: -10, y: -50, r: 18, h: 30, color: 0x4a7ab0 });
      w.add({ kind: 'box', label: 'Obstáculo móvil', x: 80, y: 0, w: 20, d: 20, h: 25, color: 0xc0392b, patrol: { dx: 0, dy: 90, speed: 12 } });
      w.zones.push({ id: 'goal', type: 'goal', x: 230, y: 0, w: 50, d: 120, label: 'Llegada' }); w.zones.push({ id: 'start', type: 'start', x: -230, y: 0, w: 26, d: 26, label: 'Salida' });
    },
    challenges: [{ id: 'sinchoque', title: 'Llegar a la meta sin colisiones (máx. 120 s)', hint: 'Si detectas algo cerca, gira y continúa.',
      evaluate(sim) { const z = sim.world.zones.find(z => z.id === 'goal'); const fail = sim.plant.collisions > 0; return { done: !fail && inZone(sim, z), fail: fail || sim.timeS > 120, msg: `colisiones ${sim.plant.collisions} · t=${sim.timeS.toFixed(0)} s` }; } }],
  },
  {
    id: 'e6', title: '6 · Navegación autónoma', level: 6, mount: 0, example: 'didactic/06_laberinto.ino',
    description: 'Un pasillo con curvas. Diseña tu algoritmo para recorrerlo de forma autónoma.',
    start: { x: -210, y: -110, deg: 0 },
    build(w) {
      w.addArena(520, 360);
      w.add({ kind: 'wall', fixed: true, x: -20, y: -40, w: 340, d: 6, h: 30, label: 'Muro 1' });
      w.add({ kind: 'wall', fixed: true, x: 20, y: 80, w: 340, d: 6, h: 30, label: 'Muro 2' });
      w.zones.push({ id: 'goal', type: 'goal', x: -210, y: 140, w: 60, d: 50, label: 'Llegada' }); w.zones.push({ id: 'start', type: 'start', x: -210, y: -110, w: 26, d: 26, label: 'Salida' });
    },
    challenges: [{ id: 'laberinto', title: 'Recorrer el circuito hasta la llegada sin chocar (máx. 180 s)', hint: 'Recorre la tira inferior, sube por el hueco del extremo y vuelve por la tira superior.',
      evaluate(sim) { const z = sim.world.zones.find(z => z.id === 'goal'); const fail = sim.plant.collisions > 0; return { done: !fail && inZone(sim, z), fail: fail || sim.timeS > 180, msg: `colisiones ${sim.plant.collisions} · t=${sim.timeS.toFixed(0)} s` }; } }],
  },
  {
    id: 'l-ruido', title: 'Lab · Robustez ante ruido del sensor', level: 7, mount: 0, example: 'didactic/07_ruido.ino',
    description: 'El sensor tiene ruido de ±2 cm y pierde el 25 % de las lecturas (pulseIn devuelve 0 → «0 cm»). Un controlador ingenuo cree ver la pared pegada y se para lejos. Detente a 30 cm (±5) sin chocar.',
    start: { x: -170, y: 0, deg: 0 }, config: { 'us.noise': 2, 'us.dropout': 0.25 },
    build(w) { w.addArena(500, 260); w.add({ kind: 'wall', fixed: true, label: 'Pared', x: 200, y: 0, w: 5, d: 200, h: 30 }); },
    challenges: [{ id: 'stop30', title: 'Detenerse a 30 cm (±5) de la pared con un sensor ruidoso', hint: 'Descarta lecturas de 0 y promedia varias antes de decidir.',
      evaluate(sim) { const m = sim.hal.peek('d'); const ok = m.trueDist != null && Math.abs(m.trueDist - 30) <= 5; const fail = sim.plant.collisions > 0 || sim.timeS > 60;
        return { done: ok && stoppedFor(sim, 'r', 1.5), fail, msg: `distancia real ${m.trueDist == null ? '—' : m.trueDist.toFixed(1)} cm (objetivo 30 ± 5), colisiones ${sim.plant.collisions}` }; } }],
  },
  {
    id: 'l-inercia', title: 'Lab · Inercia y frenado', level: 7, mount: 0, example: 'didactic/08_frenado.ino',
    description: 'A máxima potencia el robot no se detiene al instante. Llega rápido a la pared y para entre 8 y 12 cm sin tocarla. Prueba el freno del L298N (IN1 = IN2) frente a soltar la rueda.',
    start: { x: -200, y: 0, deg: 0 },
    build(w) { w.addArena(500, 260); w.add({ kind: 'wall', fixed: true, label: 'Pared', x: 200, y: 0, w: 5, d: 200, h: 30 }); },
    challenges: [{ id: 'frena', title: 'Parar entre 8 y 12 cm de la pared yendo a PWM ≥ 200', hint: 'Mide cuánto recorre tras cortar el motor y adelanta el frenado.',
      evaluate(sim) { const st = (sim._ch ||= {}); st.vmax = Math.max(st.vmax || 0, sim.plant.v);
        const m = sim.hal.peek('d'); const ok = m.trueDist != null && m.trueDist >= 8 && m.trueDist <= 12; const fail = sim.plant.collisions > 0 || sim.timeS > 40;
        return { done: ok && st.vmax > 25 && stoppedFor(sim, 'i', 1), fail, msg: `distancia ${m.trueDist == null ? '—' : m.trueDist.toFixed(1)} cm (8–12), v máx ${st.vmax.toFixed(0)} cm/s` }; } }],
  },
  {
    id: 'l-asimetria', title: 'Lab · Motores desiguales (trayectoria recta)', level: 7, mount: 0, example: 'didactic/09_recta.ino',
    description: 'El motor derecho rinde un 6 % menos que el izquierdo: con el mismo PWM el robot se desvía. Compensa para llegar a la línea de meta con menos de 25 cm de error lateral.',
    start: { x: -100, y: 0, deg: 0 }, config: { motorAsymR: 0.94 },
    build(w) { w.addArena(500, 260); w.zones.push({ id: 'goal', type: 'goal', x: 100, y: 0, w: 20, d: 260, label: 'Meta' }); },
    challenges: [{ id: 'recta', title: 'Llegar a la meta con |y| ≤ 25 cm sin chocar', hint: 'Sube el PWM de la rueda más débil (ruedas(dcha, izda)).',
      evaluate(sim) { const z = sim.world.zones.find(z => z.id === 'goal'); const inz = inZone(sim, z); const fail = sim.plant.collisions > 0 || sim.timeS > 30;
        return { done: inz && Math.abs(sim.plant.pose.y) <= 25, fail: fail || (inz && Math.abs(sim.plant.pose.y) > 25), msg: `y = ${sim.plant.pose.y.toFixed(1)} cm (|y| ≤ 25)` }; } }],
  },
];
export const getScenario = id => SCENARIOS.find(s => s.id === id);
