// Parámetros del robot y de los sensores. Unidades: cm, s, grados, µs (salvo que se indique).
// Cada parámetro indica su ORIGEN (nunca se presenta una estimación como medición):
//  'medido'      medido directamente en el robot real (ninguno todavía: no hay mediciones directas disponibles)
//  'calibrado'   identificado indirectamente a partir de telemetría real (ver src/sim/profiles.js, validation/)
//  'codigo'      extraído de los .ino originales
//  'fabricante'  hoja de datos / documentación del componente (HC-SR04, HardwareSerial de Arduino)
//  'estimado'    deducido de la fotografía (proporciones) o de un criterio de ingeniería razonado
//  'provisional' valor típico sin respaldo: hay que medirlo en el robot real

export const PARAM_DEFS = [
  // --- cableado (extraído del código: idéntico en los 6 modos)
  { key: 'pin.ENA', label: 'Pin PWM motor derecho (ENA)', unit: '', value: 10, source: 'codigo', group: 'Cableado', note: 'int ENA = 10;' },
  { key: 'pin.IN1', label: 'Pin IN1 (derecha adelante)', unit: '', value: 9, source: 'codigo', group: 'Cableado' },
  { key: 'pin.IN2', label: 'Pin IN2 (derecha atrás)', unit: '', value: 8, source: 'codigo', group: 'Cableado' },
  { key: 'pin.ENB', label: 'Pin PWM motor izquierdo (ENB)', unit: '', value: 5, source: 'codigo', group: 'Cableado' },
  { key: 'pin.IN3', label: 'Pin IN3 (izquierda adelante)', unit: '', value: 7, source: 'codigo', group: 'Cableado' },
  { key: 'pin.IN4', label: 'Pin IN4 (izquierda atrás)', unit: '', value: 6, source: 'codigo', group: 'Cableado' },
  { key: 'pin.TRIGD', label: 'Sensor "derecho": TRIG', unit: '', value: 28, source: 'codigo', group: 'Cableado' },
  { key: 'pin.ECOD', label: 'Sensor "derecho": ECHO', unit: '', value: 26, source: 'codigo', group: 'Cableado' },
  { key: 'pin.TRIGI', label: 'Sensor "izquierdo": TRIG', unit: '', value: 24, source: 'codigo', group: 'Cableado' },
  { key: 'pin.ECOI', label: 'Sensor "izquierdo": ECHO', unit: '', value: 22, source: 'codigo', group: 'Cableado' },
  { key: 'pin.ENCD', label: 'Encoder derecho (interrupción)', unit: '', value: 2, source: 'codigo', group: 'Cableado' },
  { key: 'pin.ENCI', label: 'Encoder izquierdo (interrupción)', unit: '', value: 3, source: 'codigo', group: 'Cableado' },
  // --- mecánica
  { key: 'wheelRadius', label: 'Radio de rueda', unit: 'cm', value: 3.25, source: 'provisional', group: 'Mecánica', min: 2, max: 6, step: 0.05, note: 'Ruedas amarillas+neumático negro del kit TT habitual (Ø65 mm). No figura en el código.' },
  { key: 'wheelWidth', label: 'Ancho de rueda', unit: 'cm', value: 2.6, source: 'provisional', group: 'Mecánica', min: 1, max: 4, step: 0.1 },
  { key: 'track', label: 'Distancia entre ruedas (vía)', unit: 'cm', value: 13.5, source: 'provisional', group: 'Mecánica', min: 8, max: 22, step: 0.1, note: 'Estimada de la foto; medir en el robot real.' },
  { key: 'chassisLength', label: 'Largo de la plataforma', unit: 'cm', value: 22, source: 'estimado', group: 'Mecánica', min: 14, max: 32, step: 0.5, note: 'Proporción tomada de la foto; valor absoluto provisional.' },
  { key: 'chassisWidthRear', label: 'Ancho plataforma (parte trasera)', unit: 'cm', value: 15, source: 'estimado', group: 'Mecánica', min: 8, max: 24, step: 0.5 },
  { key: 'chassisWidthFront', label: 'Ancho plataforma (parte delantera)', unit: 'cm', value: 11.5, source: 'estimado', group: 'Mecánica', min: 6, max: 24, step: 0.5 },
  { key: 'chassisCenterX', label: 'Desplazamiento del centro de la plataforma respecto al eje', unit: 'cm', value: 0.5, source: 'estimado', group: 'Mecánica', min: -6, max: 6, step: 0.1 },
  { key: 'chassisHeight', label: 'Altura de la plataforma sobre el suelo', unit: 'cm', value: 4.0, source: 'provisional', group: 'Mecánica', min: 1, max: 8, step: 0.1 },
  { key: 'casterEnabled', label: 'Rueda/apoyo delantero (sin confirmar)', unit: '', value: 1, source: 'provisional', group: 'Mecánica', min: 0, max: 1, step: 1, note: 'En la foto no se ve. Un robot de 2 ruedas necesita un 3.er apoyo; el código no lo menciona.' },
  // --- motores
  { key: 'motorMaxRpm', label: 'Velocidad máx. de rueda (PWM 255)', unit: 'rpm', value: 150, source: 'provisional', group: 'Motores', min: 30, max: 400, step: 5, note: 'Motor reductor 1:48 (el código usa 4·48 flancos/vuelta) con alimentación de baterías; no hay datos medidos.' },
  { key: 'motorDeadzone', label: 'Zona muerta del PWM', unit: '/255', value: 45, source: 'provisional', group: 'Motores', min: 0, max: 120, step: 1, note: 'El código usa PWM base 65–70 para "arrancar" (modos 3 y 4).' },
  { key: 'motorTau', label: 'Constante de tiempo del motor', unit: 's', value: 0.1, source: 'provisional', group: 'Motores', min: 0.01, max: 1, step: 0.01 },
  { key: 'motorCoastTau', label: 'Constante de tiempo al soltar el motor (rueda libre)', unit: 's', value: 0.06, source: 'provisional', group: 'Motores', min: 0.01, max: 1, step: 0.01, note: 'Con reductora 48:1 la rueda se detiene casi al instante al quitar el PWM.' },
  { key: 'motorAsymR', label: 'Ganancia del motor derecho (1 = igual al izquierdo)', unit: '', value: 1, source: 'provisional', group: 'Motores', min: 0.6, max: 1.4, step: 0.01, note: 'El código multiplica por 1.2 la salida del motor derecho en los modos 5/6: indica que el real es más lento. Por defecto 1 (ideal).' },
  { key: 'encoderEdges', label: 'Flancos de encoder por vuelta de rueda', unit: '', value: 192, source: 'codigo', group: 'Motores', note: 'int PPR = 192 (4*48), interrupciones en CHANGE.' },
  // --- modelo físico (ver docs/MODELO_FISICO.md). 'cinematico' = motor de 1.er orden; 'dinamico' = DC + inercias + fricción
  { key: 'model', label: 'Modelo físico (0 = cinemático, 1 = dinámico)', unit: '', value: 0, source: 'codigo', group: 'Dinámica', min: 0, max: 1, step: 1, note: 'El cinemático es el predeterminado (rápido y didáctico). El dinámico usa los parámetros de este grupo, todos provisionales salvo indicación.' },
  { key: 'dynDeadband', label: 'Dinámico: aplicar banda muerta del PWM (zona muerta de «Motores»)', unit: '', value: 0, source: 'estimado', group: 'Dinámica', min: 0, max: 1, step: 1, note: 'Supuesto: datos1 muestra que el robot real no se mueve con PWM ≤ 19 aunque el par de Coulomb ajustado sea casi nulo. Añade una banda muerta explícita (no emergente).' },
  { key: 'batteryV', label: 'Tensión de la batería', unit: 'V', value: 6, source: 'provisional', group: 'Dinámica', min: 3, max: 12, step: 0.1, note: 'No documentada. 4×AA ≈ 6 V.' },
  { key: 'l298nDrop', label: 'Caída de tensión del L298N', unit: 'V', value: 2, source: 'fabricante', group: 'Dinámica', min: 0, max: 4, step: 0.1, note: 'Hoja de datos L298N: ≈1.8–2.5 V entre alimentación y motor a ~1 A.' },
  { key: 'motorNoLoadRpm', label: 'Velocidad en vacío de la rueda (a la tensión nominal)', unit: 'rpm', value: 200, source: 'provisional', group: 'Dinámica', min: 50, max: 500, step: 5, note: 'Motor TT 1:48 típico ≈ 200 rpm a 6 V. Calibrable con un ensayo a PWM fijo.' },
  { key: 'motorStallTorque', label: 'Par de bloqueo en la rueda', unit: 'N·m', value: 0.07, source: 'provisional', group: 'Dinámica', min: 0.01, max: 0.3, step: 0.005, note: 'Motor TT 1:48 típico ≈ 0.7–0.8 kgf·cm. No medido.' },
  { key: 'motorFrictionTorque', label: 'Par de rozamiento de Coulomb (transmisión)', unit: 'N·m', value: 0.012, source: 'provisional', group: 'Dinámica', min: 0, max: 0.06, step: 0.001, note: 'Determina la zona muerta del PWM (emergente).' },
  { key: 'motorViscous', label: 'Rozamiento viscoso en la rueda', unit: 'N·m·s/rad', value: 0.0005, source: 'provisional', group: 'Dinámica', min: 0, max: 0.01, step: 0.0001 },
  { key: 'robotMass', label: 'Masa del robot', unit: 'kg', value: 0.9, source: 'provisional', group: 'Dinámica', min: 0.2, max: 3, step: 0.05, note: 'No medida (pesar el robot).' },
  { key: 'wheelMass', label: 'Masa de cada rueda', unit: 'kg', value: 0.03, source: 'provisional', group: 'Dinámica', min: 0.005, max: 0.1, step: 0.005 },
  { key: 'yawInertia', label: 'Inercia de guiñada (0 = placa rectangular uniforme)', unit: 'kg·m²', value: 0, source: 'estimado', group: 'Dinámica', min: 0, max: 0.1, step: 0.0005 },
  { key: 'rollingResistance', label: 'Coeficiente de resistencia a la rodadura', unit: '', value: 0.03, source: 'provisional', group: 'Dinámica', min: 0, max: 0.2, step: 0.005 },
  { key: 'yawResistance', label: 'Par resistente de guiñada (rueda de apoyo/raspado)', unit: 'N·m', value: 0.004, source: 'provisional', group: 'Dinámica', min: 0, max: 0.05, step: 0.001 },
  // --- ultrasonidos (HC-SR04)
  { key: 'us.mount', label: 'Montaje de los sensores (0 = frontal, 1 = lateral derecho)', unit: '', value: 0, source: 'codigo', group: 'Ultrasonidos', min: 0, max: 1, step: 1, note: 'Modos 1-2: pared al frente (phi con 2 sensores en paralelo). Modos 3-4: pared a la derecha, sensores delantero/trasero (según los comentarios del código).' },
  { key: 'us.separation', label: 'Separación entre los dos sensores', unit: 'cm', value: 9.2, source: 'codigo', group: 'Ultrasonidos', min: 4, max: 16, step: 0.1, note: 'float distanciasensores = 9.2 (modos 2 y 3) / 10 (modo 4): el código no es consistente.' },
  { key: 'us.forward', label: 'Posición del sensor hacia delante desde el eje', unit: 'cm', value: 10.5, source: 'estimado', group: 'Ultrasonidos', min: 4, max: 16, step: 0.1 },
  { key: 'us.height', label: 'Altura de los sensores sobre el suelo', unit: 'cm', value: 6.5, source: 'estimado', group: 'Ultrasonidos', min: 2, max: 12, step: 0.1 },
  { key: 'us.sideOffset', label: 'Distancia lateral al eje (montaje lateral)', unit: 'cm', value: 7, source: 'provisional', group: 'Ultrasonidos', min: 3, max: 12, step: 0.1 },
  { key: 'us.leftEnabled', label: 'Sensor "izquierdo" instalado', unit: '', value: 1, source: 'codigo', group: 'Ultrasonidos', min: 0, max: 1, step: 1, note: 'El código lee 2 sensores; en la foto solo se ve uno (ver docs/AUDITORIA.md). Desmarcado: pulseIn() devuelve 0 tras 1 s.' },
  { key: 'us.minRange', label: 'Alcance mínimo', unit: 'cm', value: 2, source: 'fabricante', group: 'Ultrasonidos', note: 'Hoja de datos HC-SR04.' },
  { key: 'us.maxRange', label: 'Alcance máximo', unit: 'cm', value: 400, source: 'fabricante', group: 'Ultrasonidos', min: 100, max: 600, step: 10, note: 'Hoja de datos HC-SR04.' },
  { key: 'us.halfAngle', label: 'Semiángulo del haz', unit: '°', value: 7.5, source: 'fabricante', group: 'Ultrasonidos', min: 2, max: 20, step: 0.5, note: 'Hoja de datos: ~15° totales.' },
  { key: 'us.maxIncidence', label: 'Ángulo máx. de incidencia con eco válido', unit: '°', value: 45, source: 'provisional', group: 'Ultrasonidos', min: 10, max: 80, step: 1, note: 'Más oblicuo: el eco rebota y no vuelve al sensor.' },
  { key: 'us.rays', label: 'Rayos por sensor', unit: '', value: 9, source: 'provisional', group: 'Ultrasonidos', min: 1, max: 41, step: 2, note: 'Resolución angular del abanico: más rayos detectan objetos estrechos con más fiabilidad.' },
  { key: 'us.dropout', label: 'Probabilidad de lectura perdida', unit: '', value: 0, source: 'provisional', group: 'Ultrasonidos', min: 0, max: 0.5, step: 0.01, note: '0 = sin pérdidas. Modela interferencias o superficies absorbentes (el sketch ve «sin eco»).' },
  { key: 'us.noise', label: 'Ruido de medición (σ)', unit: 'cm', value: 0.3, source: 'provisional', group: 'Ultrasonidos', min: 0, max: 5, step: 0.05, note: '0 = sensor ideal.' },
  { key: 'us.soundSpeed', label: 'Velocidad del sonido', unit: 'm/s', value: 343.4, source: 'fabricante', group: 'Ultrasonidos', min: 320, max: 360, step: 0.1, note: 'El código usa /58 (≈ 343.4 m/s): ligero sesgo de +0.5 %.' },
  { key: 'us.triggerMinUs', label: 'Pulso TRIG mínimo para disparar', unit: 'µs', value: 4, source: 'provisional', group: 'Ultrasonidos', min: 1, max: 12, step: 1, note: 'Hoja de datos: 10 µs. El código genera pulsos de ~5 µs y el robot real mide: por eso se admite ≥4 µs.' },
  { key: 'us.burstUs', label: 'Retardo entre TRIG y ECHO', unit: 'µs', value: 450, source: 'provisional', group: 'Ultrasonidos', min: 100, max: 1500, step: 10 },
  { key: 'us.noEchoUs', label: 'Duración de ECHO sin obstáculo', unit: 'µs', value: 38000, source: 'fabricante', group: 'Ultrasonidos', note: 'Hoja de datos HC-SR04 (38 ms).' },
  // --- procesador y comunicaciones
  { key: 'cpu.perStatement', label: 'Tiempo de CPU por sentencia', unit: 'µs', value: 8, source: 'provisional', group: 'Procesador', min: 0, max: 100, step: 1, note: 'ATmega2560 a 16 MHz con aritmética decimal por software. Afecta al periodo del bucle.' },
  { key: 'cpu.perCall', label: 'Tiempo de una llamada digitalWrite/analogWrite', unit: 'µs', value: 5, source: 'provisional', group: 'Procesador', min: 0, max: 20, step: 1 },
  { key: 'serial.baud', label: 'Velocidad Serial3 (Bluetooth)', unit: 'baud', value: 38400, source: 'codigo', group: 'Procesador', note: 'Serial3.begin(38400)' },
  { key: 'serial.txBuffer', label: 'Búfer de transmisión', unit: 'bytes', value: 63, source: 'fabricante', group: 'Procesador', note: 'HardwareSerial del Mega (64 B).' },
];

export function makeConfig(over = {}) {
  const c = {};
  for (const d of PARAM_DEFS) c[d.key] = d.value;
  return Object.assign(c, over);
}

/** Polígono de la plataforma en el sistema del robot (x adelante, y izquierda, origen en el centro del eje). */
export function platformOutline(cfg, n = 8) {
  const L = cfg.chassisLength, Wr = cfg.chassisWidthRear / 2, Wf = cfg.chassisWidthFront / 2, cx = cfg.chassisCenterX;
  const xr = cx - L / 2, xf = cx + L / 2;
  const rr = Math.min(3, Wr * 0.4), rf = Math.min(Wf * 0.9, 5.5);
  const pts = [];
  const arc = (ccx, ccy, r, a0, a1) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([ccx + r * Math.cos(a), ccy + r * Math.sin(a)]); } };
  // recorrido antihorario empezando por el frente-derecha
  arc(xf - rf, -(Wf - rf), rf, -Math.PI / 2, 0);              // esquina delantera derecha
  arc(xf - rf, (Wf - rf), rf, 0, Math.PI / 2);                // esquina delantera izquierda
  arc(xr + rr, Wr - rr, rr, Math.PI / 2, Math.PI);            // trasera izquierda
  arc(xr + rr, -(Wr - rr), rr, Math.PI, 1.5 * Math.PI);       // trasera derecha
  return pts;
}

/** Poses de los dos sensores en el sistema del robot: {x, y, ang(rad)} */
export function sensorMounts(cfg) {
  const s = cfg['us.separation'];
  if (cfg['us.mount'] === 0) {
    const x = cfg['us.forward'];
    // Con un único sensor instalado (configuración de la fotografía) se centra en el frente.
    if (!cfg['us.leftEnabled']) return { i: { x, y: s / 2, ang: 0 }, d: { x, y: 0, ang: 0 } };
    return { i: { x, y: s / 2, ang: 0 }, d: { x, y: -s / 2, ang: 0 } };
  }
  const y = -cfg['us.sideOffset']; // pared a la derecha; izq = delantero, dch = trasero (telemetria.m)
  return { i: { x: s / 2, y, ang: -Math.PI / 2 }, d: { x: -s / 2, y, ang: -Math.PI / 2 } };
}
