# Interfaz HAL (capa de abstracción de hardware)

El código `.ino` NO se modifica. El transpilador lo convierte a JS y lo ejecuta sobre un
"core Arduino" emulado (`src/runtime/arduino.js`). Este core solo habla con el hardware a través
de esta interfaz. En el robot real, la misma frontera la ocupa avr-libc/registros del ATmega2560.

| Método HAL | Robot real (Arduino Mega) | Simulador (`SimHal`) |
|---|---|---|
| `pinMode(pin, modo)` | registros DDRx | registra el modo; avisa si se escribe en un pin no configurado |
| `digitalWrite(pin, v)` / `digitalRead(pin)` | PORTx / PINx | pin lógico; `IN1..IN4` → puente L298N; `TRIG` → sensor |
| `analogWrite(pin, 0..255)` | PWM (Timer) | ciclo de trabajo en `ENA`/`ENB` → tensión media del motor |
| `millis() / micros()` | Timer0 | reloj virtual determinista |
| `delay(ms) / delayMicroseconds(us)` | espera activa | avanza el reloj virtual **y la física** |
| `pulseIn(pin, nivel, timeout)` | mide el pulso ECHO del HC-SR04 | ray-casting 3D + tiempo de vuelo del sonido |
| `attachInterrupt(n, isr, modo)` | INT0/INT1 (pines 2, 3) | flancos del encoder simulado |
| `serialBegin/Available/Read/Write...` | USART3 (Bluetooth) | consola del simulador (con tiempos de transmisión a 38400 baudios) |
| `cpu(us)` | tiempo de CPU de cada sentencia | coste configurable por sentencia |

Implementaciones: `SimHal` (`src/sim/SimHal.js`) y `ScriptedHal` (`src/hal/ScriptedHal.js`, entradas
reproducibles para pruebas automáticas y comparación con g++).
