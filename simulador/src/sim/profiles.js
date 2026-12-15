// Perfiles de parámetros del robot. Cada perfil documenta de dónde sale cada valor y su incertidumbre.
// 'defecto' = PARAM_DEFS de config.js (mayormente provisionales).
// PERFIL_DATOS1: motor identificado con datos1.txt (modo1, pared frontal, replay Nelder-Mead, validation/fit_datos1.mjs).
//   - vmax = velocidad lineal con PWM 255 = r·ω. NO se identifica r y ω por separado: se mantiene r=3.25 (provisional)
//     y se escribe ω equivalente. Si se mide el radio real, hay que recalcular motorMaxRpm = vmax/r·60/2π.
//   - Identificado con UN solo experimento, 3 parámetros, y con un modelo sin inercia del chasis ni asimetrías: la incertidumbre
//     es alta (ver docs/VALIDACION.md). Sin encoders válidos (datos5: RPM=0) no hay medida directa de velocidad de rueda.
const R = 3.25, VMAX = 32.995;
export const PERFIL_DATOS1 = {
  id: 'datos1', fuente: 'datos1.txt', origen: 'calibrado',
  config: { motorMaxRpm: +(VMAX / R * 60 / (2 * Math.PI)).toFixed(2), motorDeadzone: 25.3, motorTau: 0.503 },
  detalle: {
    vmax_cm_s: { valor: VMAX, origen: 'medido-indirecto', nota: 'identificado por replay de la distancia; depende de la fidelidad del resto del modelo' },
    motorDeadzone: { valor: 25.3, unidad: 'PWM/255', origen: 'medido-indirecto' },
    motorTau: { valor: 0.503, unidad: 's', origen: 'medido-indirecto', nota: 'absorbe también la inercia del chasis y el retardo del sensor/lazo' },
  },
};

// Modelo DINÁMICO ajustado con datos1 (validation/fit_dinamico.mjs). Tres parámetros identificables; el resto sigue provisional.
// La masa ajustada (0.40 kg) es un parámetro efectivo: absorbe también el retardo del lazo y otras dinámicas no modeladas; NO es una medida de la masa real.
export const PERFIL_DATOS1_DIN = {
  id: 'datos1-dinamico', nombre: 'Dinámico calibrado con datos1.txt', fuente: 'datos1.txt', origen: 'calibrado',
  config: { model: 1, motorNoLoadRpm: 159.47, motorFrictionTorque: 0.0019, robotMass: 0.3976, yawInertia: 0.00532 },
  detalle: {
    motorNoLoadRpm: { valor: 159.47, unidad: 'rpm', origen: 'medido-indirecto' },
    motorFrictionTorque: { valor: 0.0019, unidad: 'N·m', origen: 'medido-indirecto', nota: 'correlacionado con la masa y con la tensión de batería' },
    robotMass: { valor: 0.3976, unidad: 'kg', origen: 'medido-indirecto', nota: 'efectivo; pesar el robot real para contrastar' },
  },
};
// SUPUESTO (no medido): modelo dinámico con banda muerta de PWM explícita (25.3/255, la identificada para el cinemático con datos1).
// Motivo: con el par de Coulomb ajustado (≈0) el dinámico puro no reproduce la zona muerta que muestra el robot real (parado con PWM ≤ 19).
// rpm de vacío y masa efectiva reajustados con datos1 (validation/fit_dinamico.mjs, TAUC=0.0019 DB=25.3). La masa quedó en el límite inferior del ajuste (0.2 kg): poco creíble como masa real.
export const PERFIL_DINAMICO_SUPUESTO = {
  id: 'dinamico-supuesto', nombre: 'Dinámico con banda muerta supuesta (datos1)', fuente: 'datos1.txt + supuesto', origen: 'estimado',
  config: { model: 1, dynDeadband: 1, motorDeadzone: 25.3, motorNoLoadRpm: 165.82, motorFrictionTorque: 0.0019, robotMass: 0.2045, yawInertia: 0.00532 },
};
PERFIL_DATOS1.nombre = 'Cinemático calibrado con datos1.txt';
export const PROFILES = { datos1: PERFIL_DATOS1, 'datos1-dinamico': PERFIL_DATOS1_DIN, 'dinamico-supuesto': PERFIL_DINAMICO_SUPUESTO };
