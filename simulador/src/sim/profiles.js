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
export const PROFILES = { datos1: PERFIL_DATOS1 };
