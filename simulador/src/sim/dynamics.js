// Modelo DINÁMICO del robot diferencial (SI internamente: m, kg, s, N·m). Módulo puro, sin dependencias, probado de forma aislada.
// Especificación y justificación: docs/MODELO_FISICO.md.
//
// Estados: v (m/s, velocidad longitudinal del eje), w (rad/s, velocidad de guiñada). Rodadura sin deslizamiento (v_R = v + w·b/2, v_L = v − w·b/2).
// Cada motor DC (con reductora, referido al eje de la rueda) tiene torque  τ_i = (K/R)(V_i − K·ω_i)   con  K = V_nom/ω_vacío,  R = K·V_nom/τ_bloqueo.
//   · 'adelante'/'atrás': V_i = dir · duty · (V_bat − V_caída L298N)      (PWM promediado)
//   · 'freno' (IN1 = IN2): terminales en cortocircuito → V_i = 0 (frenado electromagnético)
//   · 'libre' (EN = 0):    circuito abierto → τ_i = 0
// Pérdidas: rozamiento de Coulomb de la transmisión (τc·sat(ω_i/ε)), viscoso (bv·ω_i), rodadura (c_rr·m·g·sat(v/ε_v)) y, opcional, resistencia a guiñada.
// La «zona muerta» del PWM NO es un parámetro: emerge del par de Coulomb.
// Integración: Euler implícito linealizado (estable con pasos de 1 ms aunque las fricciones regularizadas sean rígidas).
const G = 9.81;
const sat = (x) => Math.max(-1, Math.min(1, x));

/** p: parámetros SI. inputs: {R:{mode,dir,duty}, L:{...}}. Devuelve {v, w, wR, wL, iR, iL, tauR, tauL} (nuevos estados y magnitudes de depuración). */
export function stepDynamic(state, p, inputs, dt) {
  const { m, Iz, Jw, r, b } = p;
  const Mv = m + 2 * Jw / (r * r), Iw = Iz + Jw * b * b / (2 * r * r);
  const K = p.Vnom / p.wNoLoad, Rm = K * p.Vnom / p.tauStall;
  const eps = p.epsW, epsV = p.epsV;
  const sides = { R: +1, L: -1 };
  // por rueda: τ_i = a_i − c_i·ω_i   (c_i ≥ 0 → implícito)
  const lin = {};
  for (const s of ['R', 'L']) {
    const u = inputs[s]; let a = 0, c = 0;
    if (u.mode === 'adelante' || u.mode === 'atrás') { const V = u.dir * u.duty * Math.max(0, p.Vbat - p.Vdrop); a += K / Rm * V; c += K * K / Rm; }
    else if (u.mode === 'freno') c += K * K / Rm;
    // fricción de Coulomb regularizada: τc·sat(ω/ε) ≈ (τc/ε)·ω dentro de ±ε
    c += p.bv; c += p.tauC / eps;
    lin[s] = { a, c };
  }
  // ω_R = (v + w·b/2)/r ; ω_L = (v − w·b/2)/r
  // M·dv = [(aR − cR·ωR) + (aL − cL·ωL)]/r − Frr ;  I·dw = (b/2r)[(aR − cR·ωR) − (aL − cL·ωL)] − Tyaw
  const kv = p.crr * m * G / epsV, kw = p.cyaw / eps;
  const cR = lin.R.c, cL = lin.L.c, aR = lin.R.a, aL = lin.L.a;
  const hb = b / 2;
  // saturación de la fricción de Coulomb fuera de la banda ±ε: se corrige con un término explícito constante
  const wR0 = (state.v + state.w * hb) / r, wL0 = (state.v - state.w * hb) / r;
  // τ_net_i = a_i − c_i ω_i  −  corr_i   donde corr_i = τc·(sign(ω0) − ω0/ε) (≥0 en la dirección de ω0) si |ω0|>ε
  const fixR = Math.abs(wR0) > eps ? p.tauC * (Math.sign(wR0) - wR0 / eps) : 0;
  const fixL = Math.abs(wL0) > eps ? p.tauC * (Math.sign(wL0) - wL0 / eps) : 0;
  const frrFix = Math.abs(state.v) > epsV ? p.crr * m * G * (Math.sign(state.v) - state.v / epsV) : 0;
  const tyFix = p.cyaw && Math.abs(state.w) > eps ? p.cyaw * (Math.sign(state.w) - state.w / eps) : 0;
  const bR = aR - fixR, bL = aL - fixL;
  // sistema lineal en (v', w')  (Euler implícito)
  // fuerza: Fx = [(bR − cR·(v + w·hb)/r) + (bL − cL·(v − w·hb)/r)]/r − kv·v − frrFix
  // par:    Tz = (hb/r)[(bR − cR·(v + w·hb)/r) − (bL − cL·(v − w·hb)/r)] − kw·w − tyFix
  const A11 = -(cR + cL) / (r * r) - kv, A12 = -(cR - cL) * hb / (r * r);
  const B1 = (bR + bL) / r - frrFix;
  const A21 = -(hb / (r * r)) * (cR - cL), A22 = -(hb * hb / (r * r)) * (cR + cL) - kw;
  const B2 = (hb / r) * (bR - bL) - tyFix;
  // (Mv/dt − A11)·v' − A12·w' = Mv/dt·v + B1 ;  −A21·v' + (Iw/dt − A22)·w' = Iw/dt·w + B2
  const m11 = Mv / dt - A11, m12 = -A12, m21 = -A21, m22 = Iw / dt - A22;
  const r1 = Mv / dt * state.v + B1, r2 = Iw / dt * state.w + B2;
  const det = m11 * m22 - m12 * m21;
  const v = (r1 * m22 - m12 * r2) / det, w = (m11 * r2 - m21 * r1) / det;
  const wR = (v + w * hb) / r, wL = (v - w * hb) / r;
  const tau = s => { const l = lin[s], ww = s === 'R' ? wR : wL; return l.a - (l.c - p.tauC / eps - p.bv) * ww; };
  return { v, w, wR, wL, tauR: tau('R'), tauL: tau('L') };
}

/** Convierte la configuración del simulador (cm, rpm…) a parámetros SI del modelo. */
export function paramsFromConfig(c) {
  const r = c.wheelRadius / 100, b = c.track / 100, m = c.robotMass;
  const L = c.chassisLength / 100, W = Math.max(c.chassisWidthRear, c.chassisWidthFront) / 100;
  const Iz = c.yawInertia > 0 ? c.yawInertia : m * (L * L + W * W) / 12;   // placa rectangular uniforme (estimado)
  return {
    m, Iz, Jw: 0.5 * c.wheelMass * r * r, r, b,
    Vbat: c.batteryV, Vnom: c.batteryV, Vdrop: c.l298nDrop,
    wNoLoad: c.motorNoLoadRpm * 2 * Math.PI / 60, tauStall: c.motorStallTorque,
    tauC: c.motorFrictionTorque, bv: c.motorViscous, crr: c.rollingResistance, cyaw: c.yawResistance,
    epsW: 0.3, epsV: 0.005,
  };
}
