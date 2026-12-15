// Placa Arduino Mega 2560 (modelo eléctrico, sin dependencias de la interfaz).
// Estado lógico de los pines y salidas PWM. `pin` y `pwm` son objetos planos para poder
// compartirse con código existente (Plant.pin / Plant.pwm son alias de estos).
export const MEGA_PWM = new Set([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 44, 45, 46]);
// Frecuencia PWM por defecto de analogWrite en el Mega (Hz): 490 Hz en casi todos, 980 Hz en 4 y 13.
export const pwmFrequency = pin => (pin === 4 || pin === 13 ? 976.56 : 490.20);

export class Board {
  constructor() { this.reset(); }
  reset() { this.pin = {}; this.pwm = {}; }
  isPwmPin(pin) { return MEGA_PWM.has(pin); }
  setDigital(pin, v) { this.pin[pin] = v ? 1 : 0; delete this.pwm[pin]; }
  setPwm(pin, v) { this.pwm[pin] = v; this.pin[pin] = v > 0 ? 1 : 0; }
  level(pin) { return this.pin[pin] ? 1 : 0; }
  /** Ciclo de trabajo efectivo 0..1 de un pin (PWM o digital). */
  duty(pin) { return pin in this.pwm ? this.pwm[pin] / 255 : (this.pin[pin] ? 1 : 0); }
}
