// Puente en H L298N: traduce (EN, IN_A, IN_B) de la placa al estado de cada motor.
// Modos: adelante / atrás (IN_A≠IN_B), freno (IN_A=IN_B con EN activo) y libre (EN en bajo).
// `drop` es la caída de tensión interna del puente (V); la usa el modelo dinámico vía config.
export function bridgeState(board, enPin, inA, inB) {
  const duty = board.duty(enPin);
  const a = board.level(inA), b = board.level(inB);
  let mode, dir;
  if (duty <= 0) { mode = 'libre'; dir = 0; }
  else if (a === b) { mode = 'freno'; dir = 0; }
  else { dir = a ? 1 : -1; mode = a ? 'adelante' : 'atrás'; }
  return { duty, pwmCmd: Math.round(duty * 255), mode, dir };
}
export const sidePins = (cfg, side) => {
  const p = k => cfg['pin.' + k];
  return side === 'R' ? [p('ENA'), p('IN1'), p('IN2')] : [p('ENB'), p('IN3'), p('IN4')];
};
