# Arquitectura

## Principio: un único comportamiento, dos entornos
```
 sketch.ino (original) ──► cpp2js (transpilador) ──► generador JS ──► SketchRunner
                                                                         │  llamadas Arduino
                                                                         ▼
                                              runtime/arduino.js  (tipos AVR, Serial, String, math)
                                                                         │  interfaz HAL
                                  ┌──────────────────────────────────────┴───────────────┐
                              SimHal (simulador)                                  ScriptedHal (tests)
                       Plant + World + Ultrasonic                              entradas reproducibles
```
En el robot real, el mismo `.ino` se compila con el IDE de Arduino: **no hay una segunda versión de la lógica**.

## Tabla de la HAL (adaptada a los componentes reales)
| Componente | Robot real | Simulador |
|---|---|---|
| Motores L298N | ENA/ENB PWM + IN1–IN4 | `Plant`: motores de 1.er orden con zona muerta, inercia y modos freno/libre |
| Encoders | Interrupciones en pines 2 y 3 | Flancos generados por el giro de rueda → ISR del sketch |
| HC-SR04 | `TRIG` + `pulseIn(ECO)` | `Ultrasonic`: 9 rayos en cono, 2–400 cm, pérdida de eco por incidencia, ruido gaussiano |
| Tiempo | `millis/micros/delay` | Reloj virtual en µs; `delay` y `pulseIn` avanzan la física en pasos de 1 ms |
| Bluetooth | `Serial3` | Consola del simulador (entrada y salida) |
| Obstáculos | Entorno físico | `World`: cajas, cilindros, muros, móviles |

## Transpilador (`src/lang/cpp2js.js`)
Subconjunto de C++ usado por Arduino: globales, funciones, `if/for/while/do/switch`, arrays, casts, ternario, `String`, `#define`.
`enum`, parámetros por referencia (`&`, implementados con descriptores get/set) y arrays multidimensionales soportados. Sin punteros, structs ni sobrecarga (error de compilación claro con número de línea). Cada sentencia emite `yield <línea>`,
lo que permite paso a paso, pausa y resaltado de línea sin hilos. Semántica AVR: `int` 16 bits, `long` 32 bits,
`double` = float32 (`Math.fround`), división entera, truncado al asignar, `Serial.print(float)` con el algoritmo de Arduino.

## Simulación
- **Cinemática diferencial**: `v = r(ωR+ωL)/2`, `ω = r(ωR−ωL)/L`. Parámetros en `src/sim/config.js` con procedencia (`codigo` / `foto` / `provisional`).
- **Tiempo**: cada sentencia consume `cpu.perStatement` µs virtuales; `delay`/`pulseIn` consumen su duración real; el bucle `loop()` añade 4 µs.
- **Serie**: buffer de transmisión de 63 bytes y tiempo por baudio (`readString` bloquea 1 s).
- **Colisiones**: SAT sobre el polígono del chasis; se cuentan con un antirrebote de 1 s.
- **Avisos de la HAL** (consola): falta `pinMode`, pin sin conectar, pulso TRIG < 4 µs, `pulseIn` sin disparo.

## Interfaz
Three.js 0.187 incluido en `vendor/`, ES modules sin build. Escena (`scene3d.js`), robot procedural (`robot3d.js`),
editor con resaltado (`editor.js`), paneles y osciloscopio (`panels.js`), orquestación (`app.js`).
Diseño adaptable: en ≤1100 px los paneles pasan a pestañas.

## Pruebas
- `transpiler.test.mjs`: semántica de tipos, cadenas, formato, errores.
- `equivalence.test.mjs`: cada `.ino` original se compila con **g++** contra un mock de `Arduino.h` y se compara con el transpilador:
  misma secuencia de órdenes a pines (con marca de tiempo) y misma telemetría por `Serial3`.
  Valida la **traducción**, no la física.
- `sim.test.mjs`: cinemática, sensor, encoders, reproducibilidad, las 7 soluciones de referencia, sketches originales intactos,
  plausibilidad frente a `datos1.txt`.
