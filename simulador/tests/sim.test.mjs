// Pruebas de la simulación: cinemática, sensor ultrasónico, HAL, y resolubilidad de los retos
// con las soluciones de referencia del profesor. Todo determinista (semilla fija, reloj virtual).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Simulation } from '../src/sim/Simulation.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const ex = f => fs.readFileSync(path.join(here, '..', 'examples', f), 'utf8');
const DEG = 180 / Math.PI;

const HEAD = `int ENA=10,IN1=9,IN2=8,ENB=5,IN3=7,IN4=6; int trigd=28,ecod=26;
void ruedas(int d,int i){digitalWrite(IN1,d>=0);digitalWrite(IN2,d<0);digitalWrite(IN3,i>=0);digitalWrite(IN4,i<0);analogWrite(ENA,abs(d));analogWrite(ENB,abs(i));}
void setup(){pinMode(ENA,OUTPUT);pinMode(ENB,OUTPUT);pinMode(IN1,OUTPUT);pinMode(IN2,OUTPUT);pinMode(IN3,OUTPUT);pinMode(IN4,OUTPUT);pinMode(trigd,OUTPUT);pinMode(ecod,INPUT);}`;

function sim(scn, src, secs, opts) {
  const s = new Simulation(); s.loadScenario(scn); s.load(src); s.run(); s.runVirtual(secs, opts); return s;
}

test('motores parados: el robot no se mueve', () => {
  const s = sim('e1', HEAD + 'void loop(){ ruedas(0,0); delay(10);}', 3);
  assert.ok(Math.hypot(s.plant.pose.x + 150, s.plant.pose.y) < 0.5);
});

test('ruedas iguales: trayectoria rectilínea y sin giro', () => {
  const s = sim('e1', HEAD + 'void loop(){ ruedas(200,200); delay(10);}', 2);
  const p = s.plant.pose;
  assert.ok(p.x > -150 + 20, 'avanza'); assert.ok(Math.abs(p.y) < 1.5, `deriva lateral ${p.y}`); assert.ok(Math.abs(p.th * DEG) < 1);
});

test('ruedas opuestas: giro sobre el eje (sin traslación apreciable)', () => {
  const s = sim('e1', HEAD + 'void loop(){ ruedas(150,-150); delay(10);}', 1);
  const p = s.plant.pose;
  assert.ok(Math.hypot(p.x + 150, p.y) < 2, 'no se traslada'); assert.ok(Math.abs(p.th * DEG) > 30, 'gira');
});

test('marcha atrás invierte el sentido', () => {
  const s = sim('e1', HEAD + 'void loop(){ ruedas(-200,-200); delay(10);}', 1);
  assert.ok(s.plant.pose.x < -150 - 5);
});

test('la velocidad crece con el PWM', () => {
  const d = pwm => { const s = sim('e1', HEAD + `void loop(){ ruedas(${pwm},${pwm}); delay(10);}`, 1.5); return s.plant.pose.x + 150; };
  assert.ok(d(255) > d(160) && d(160) > d(100));
});

test('zona muerta del motor: PWM bajo no mueve el robot', () => {
  const s = sim('e1', HEAD + 'void loop(){ ruedas(20,20); delay(10);}', 2);
  assert.ok(Math.abs(s.plant.pose.x + 150) < 0.5);
});

test('encoders: cuentan flancos al avanzar (interrupciones en pines 2 y 3)', () => {
  const src = `volatile long c=0; void isr(){c++;} ${HEAD.replace('void setup(){', 'void setup(){attachInterrupt(0,isr,CHANGE);')}
  void loop(){ ruedas(200,200); delay(10);}`;
  const s = sim('e1', src, 2); assert.ok(s.runner.globals().c > 50, `c=${s.runner.globals().c}`);
});

test('sensor ultrasónico (sin ruido): lectura = distancia real a la pared, y 4 µs mínimos de TRIG', () => {
  const src = `${HEAD.replace('void setup(){', 'void setup(){Serial3.begin(38400);')}
  void loop(){ digitalWrite(trigd,LOW);delayMicroseconds(2);digitalWrite(trigd,HIGH);delayMicroseconds(10);digitalWrite(trigd,LOW);
    long t=pulseIn(ecod,HIGH); Serial3.println(t/58.0); delay(100);}`;
  const s = new Simulation({ config: { 'us.noise': 0 } }); s.loadScenario('e3'); s.load(src); s.run(); s.runVirtual(1);
  const real = s.hal.peek('d').trueDist;
  const medida = parseFloat(s.lastSerialLine);
  assert.ok(real > 10 && real < 400, `dist real ${real}`);
  assert.ok(Math.abs(medida - real) < 1.5, `medida ${medida} vs real ${real}`);
});

test('sensor ultrasónico: sin objetivo en rango devuelve pulso de "sin eco" (~38 ms)', () => {
  const src = `${HEAD.replace('void setup(){', 'void setup(){Serial3.begin(38400);')}
  void loop(){ digitalWrite(trigd,LOW);delayMicroseconds(2);digitalWrite(trigd,HIGH);delayMicroseconds(10);digitalWrite(trigd,LOW);
    long t=pulseIn(ecod,HIGH,60000); Serial3.println(t); delay(100);}`;
  const s = new Simulation(); s.loadScenario('e1'); s.world.clear(); s.load(src); s.run(); s.runVirtual(0.5);
  assert.ok(Number(s.lastSerialLine) >= 20000, s.lastSerialLine);
});

test('mismo seed => misma trayectoria (reproducibilidad)', () => {
  const a = sim('e5', ex('didactic/05_evitar.ino'), 10), b = sim('e5', ex('didactic/05_evitar.ino'), 10);
  assert.deepEqual(a.plant.pose, b.plant.pose);
});

// --- retos: cada solución de referencia debe superar su reto con 0 colisiones ---------------------------
const SOLS = [
  ['e1', 'avanzar100', 'solutions/s01a_avanzar_100.ino', 30],
  ['e1', 'giro90', 'solutions/s01b_giro_90.ino', 30],
  ['e2', 'llegada', 'solutions/s02_arco.ino', 60],
  ['e3', 'imprime', 'solutions/s03_medir.ino', 30],
  ['e4', 'stop20', 'solutions/s04_detener_20cm.ino', 60],
  ['e5', 'sinchoque', 'solutions/s05_evitar.ino', 120],
  ['e6', 'laberinto', 'solutions/s06_laberinto.ino', 180],
  ['l-ruido', 'stop30', 'solutions/s07_ruido.ino', 60],
  ['l-inercia', 'frena', 'solutions/s08_frenado.ino', 40],
  ['l-asimetria', 'recta', 'solutions/s09_recta.ino', 30],
];
for (const [scn, ch, file, secs] of SOLS) {
  test(`reto ${scn}/${ch} superado por ${file}`, () => {
    const s = new Simulation(); s.loadScenario(scn); s.setChallenge(ch); s.load(ex(file)); s.run();
    s.runVirtual(secs, { stopWhen: x => x.challengeResult?.done || x.challengeResult?.fail });
    assert.ok(s.challengeResult?.done, JSON.stringify(s.challengeResult));
    assert.equal(s.plant.collisions, 0);
  });
}

// --- los .ino originales siguen intactos y los de ejemplo son copia byte a byte -----------------------
test('examples/original/*.ino son idénticos a codigos/*/*.ino', () => {
  const root = path.join(here, '..', '..', 'codigos');
  let n = 0;
  for (const dir of fs.readdirSync(root)) {
    const d = path.join(root, dir); if (!fs.statSync(d).isDirectory()) continue;
    for (const f of fs.readdirSync(d)) if (f.endsWith('.ino')) {
      const name = f === 'modo4_.ino' ? 'modo4_.ino' : f;
      const copy = path.join(here, '..', 'examples', 'original', name);
      assert.ok(fs.existsSync(copy), `falta ${name}`);
      assert.ok(fs.readFileSync(d + '/' + f).equals(fs.readFileSync(copy)), `${name} difiere del original`);
      n++;
    }
  }
  assert.ok(n >= 7, `solo ${n} sketches comparados`);
});

// --- plausibilidad frente a la telemetría REAL (datos1.txt: modo1 sobre pared frontal) ------------------
test('modo1 original en lab-frontal: se atasca cerca de 104-106 cm (como datos1.txt) y emite telemetría a ~15 ms por bucle', () => {
  const s = new Simulation(); s.loadScenario('lab-frontal'); s.load(ex('original/modo1.ino')); s.run(); s.runVirtual(25);
  const d = s.hal.peek('d').trueDist;
  assert.ok(d > 100 && d < 112, `distancia final ${d}`);
  const dts = s.telemetry.map(t => t.cols[0]).filter(x => x < 100).sort((a, b) => a - b);
  assert.ok(dts.length > 100, 'hay telemetría');
  const med = dts[Math.floor(dts.length / 2)];
  assert.ok(med > 10 && med < 22, `dt mediano ${med} ms (real ~15)`);
  assert.equal(s.plant.collisions, 0);
});

// --- laboratorios avanzados: la plantilla ingenua NO supera el reto (si lo superase, el laboratorio no enseñaría nada) ---
for (const [scn, ch, file, secs] of [['l-ruido', 'stop30', 'didactic/07_ruido.ino', 60], ['l-inercia', 'frena', 'didactic/08_frenado.ino', 40], ['l-asimetria', 'recta', 'didactic/09_recta.ino', 30]]) {
  test(`laboratorio ${scn}: la plantilla ${file} no resuelve el reto`, () => {
    const s = new Simulation(); s.loadScenario(scn); s.setChallenge(ch); s.load(ex(file)); s.run();
    s.runVirtual(secs, { stopWhen: x => x.challengeResult?.done || x.challengeResult?.fail });
    assert.ok(!s.challengeResult?.done, JSON.stringify(s.challengeResult));
  });
}
test('la configuración de un laboratorio no se filtra al siguiente escenario', () => {
  const s = new Simulation(); const n0 = s.cfg['us.noise'];
  s.loadScenario('l-ruido'); assert.equal(s.cfg['us.dropout'], 0.25);
  s.loadScenario('e1'); assert.equal(s.cfg['us.dropout'], 0); assert.equal(s.cfg['us.noise'], n0);
});
