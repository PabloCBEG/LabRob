# Esquema del proyecto para otra IA (contexto rápido)

**Qué es**: repo `PabloCBEG/LabRob`. Contiene (1) el código ORIGINAL de un robot móvil universitario (`codigos/`, `datos*.txt`, `telemetria*.m`) y
(2) `simulador/`, un simulador 3D didáctico en el navegador que **ejecuta esos `.ino` sin modificarlos**. Idioma de UI y docs: español.
Regla de oro: **no tocar `codigos/`**; `simulador/examples/original/` son copias byte a byte (hay un test que lo comprueba).

## Robot real (deducido del código)
Arduino **Mega 2560**, driver **L298N** (ENA=10 IN1=9 IN2=8 motor dcho; ENB=5 IN3=7 IN4=6 motor izdo), 2× **HC-SR04**
(TRIG/ECO: 28/26 «derecho», 24/22 «izquierdo»; d = pulseIn/58 cm), 2 encoders (pines 2 y 3, interrupción CHANGE, 192 flancos/vuelta),
Bluetooth por `Serial3` a 38400. Tracción diferencial de 2 ruedas amarillas. Modos: 1 distancia PID, 2 distancia+φ, 3 paralelo a pared,
4/4_ seguimiento de pared a 50 cm, 5/6 PID de velocidad de rueda. Telemetría: `dt d_izq d_dch ref modo u_izq u_dch`.

## Flujo de ejecución
```
.ino  ─► src/lang/cpp2js.js  (lexer→parser→codegen: funciones generadoras JS; `yield línea` por sentencia)
      ─► src/runtime/SketchRunner.js (init→setup→loop; step(), runUntil(), runOneLoop(), frames(), ISR)
      ─► src/runtime/arduino.js (tipos AVR, Serial/String/math)  ─► interfaz HAL (src/hal/HAL.md)
            ├─ src/sim/SimHal.js  → Plant (cinemática+motores+encoders), World (obstáculos), Ultrasonic (9 rayos)
            └─ src/hal/ScriptedHal.js → entradas deterministas para tests
```
`src/sim/Simulation.js` orquesta (escenario, reloj virtual en µs, retos, telemetría, eventos). UI en `src/ui/` (Three.js 0.187 en `vendor/`, ES modules, sin build).

## Archivos clave
| Archivo | Papel |
|---|---|
| `src/lang/cpp2js.js` | Transpilador C++(Arduino)→JS. Sin punteros/struct/referencias. `CompileError(msg,line)` |
| `src/runtime/arduino.js` | `fmtFloat` (printFloat de Arduino), `SerialPort`, `createRuntime(hal)` |
| `src/sim/config.js` | `PARAM_DEFS` con procedencia `codigo`/`foto`/`provisional`; geometría de plataforma y montaje de sensores |
| `src/sim/Plant.js` | motores 1.er orden (zona muerta 45, tau), pose, encoders, colisión SAT (antirrebote 1 s) |
| `src/sim/Ultrasonic.js` | cono de 9 rayos, 2–400 cm, pérdida por incidencia, ruido gaussiano (semilla) |
| `src/sim/SimHal.js` | pines/PWM Mega, avisos (sin `pinMode`, TRIG<4 µs…), temporización serie (63 B), ISR |
| `src/sim/scenarios.js` | `lab-frontal`, `lab-lateral`, `e1…e6` con `challenges[].evaluate(sim)` |
| `src/ui/robot3d.js` | modelo procedural fiel a la foto; `components.js` fichas de componentes |
| `src/ui/blocks.js` | bloques → C++ (mismos pines y `medir`/`ruedas` que los ejemplos) |
| `examples/{original,didactic,solutions}` | sketches originales (intactos), plantillas y soluciones del profesor |
| `tests/*.test.mjs`, `tests/cpp/` | 43 pruebas; equivalencia con g++ contra un mock de `Arduino.h` |

## Características
Ejecutar/pausar/paso (F10)/loop()/reiniciar; línea activa, variables globales y locales; consola Serial3 bidireccional y osciloscopio;
vistas orbital/superior/lateral/frontal; modos realista/didáctico/técnico; inspección de componentes; editor de obstáculos;
8 escenarios con retos autoevaluados; 13 programas; bloques; parámetros editables; diseño adaptable a tablet.

## Convenciones y trampas
- Tiempo **virtual** determinista: `delay`/`pulseIn` avanzan la física en pasos de 1 ms; cada sentencia cuesta `cpu.perStatement` µs.
- `runOneLoop()`: la 1.ª llamada solo llega al inicio de `loop()`; hacen falta N+1 llamadas para N iteraciones.
- `readString()` bloquea 1 s (igual que el original); `delay(0.002)` se trunca a 0 (rareza original, reproducida).
- Parámetros provisionales (radio rueda 3.25, vía 13.5, 150 rpm…) no están medidos en el robot real.
- Foto muestra 1 sensor, el código usa 2 → se simulan 2. Placa «tipo Uno» en foto, código exige Mega.
- Validado: traducción frente a g++ y plausibilidad frente a `datos1.txt`. **No** hay equivalencia física demostrada.

## Ejecutar
`cd simulador && node scripts/serve.mjs` → http://localhost:8080 · `npm test` · `npm run sync-examples`.

## Pendiente
Dinámica real (deslizamiento/inercia), módulo Bluetooth, soporte de punteros/struct en el transpilador, calibración con datos reales (`datos5.txt` tiene RPM=0).
Más detalle: `docs/AUDITORIA.md`, `ARQUITECTURA.md`, `GUIA_PROFESOR.md`, `LIMITACIONES.md`.
