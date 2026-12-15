# Fase 1 · Auditoría del código del robot móvil

Fuente: `codigos/modo1 … modo6` (+ `modo4_`), `telemetria.m`, `telemetria_.m`, `datos1/2/4/5.txt` (telemetría real).
Todo lo siguiente se **deduce del código**; las incertidumbres se marcan con ⚠.

## Arquitectura
- Lenguaje: C++ de Arduino (`.ino`), un sketch autónomo por modo (no hay librerías compartidas ni módulos).
- Placa: **Arduino Mega 2560** (usa `Serial3` y pines 22–28). Comunicación con el móvil por Bluetooth en `Serial3` a 38400 baudios.
- Cada sketch: `setup()` configura pines; `loop()` mide → calcula (PID) → actúa → envía telemetría.
- No hay máquina de estados explícita: cada modo es un lazo de control continuo.

## Hardware deducido
| Elemento | Pines | Notas |
|---|---|---|
| Motor derecho (L298N) | ENA=10, IN1=9, IN2=8 | PWM + sentido |
| Motor izquierdo (L298N) | ENB=5, IN3=7, IN4=6 | PWM + sentido |
| HC-SR04 «derecho» | TRIG=28, ECO=26 | distancia = `pulseIn/58` |
| HC-SR04 «izquierdo» | TRIG=24, ECO=22 | |
| Encoders | 2 (dcha), 3 (izda), interrupción `CHANGE` | PPR=192 (4·48); RPM en ventanas de 1 s |

## Modos
1. Distancia a pared con PID (un sensor frontal).
2. Distancia + orientación φ con dos sensores (separación 9.2 cm).
3. Paralelo a una pared lateral (φ).
4 / 4_. Seguimiento de pared a 50 cm, con referencia por Bluetooth.
5 / 6. PID de velocidad de rueda con encoders (compensación ×1.2 del motor derecho).
Formato de telemetría: `dt d_izq d_dch ref modo u_izq u_dch`.

## Clasificación de reutilización
| Parte | Decisión |
|---|---|
| Algoritmos de control, PID, umbrales, telemetría, orden de llamadas | **Reutilizado sin cambios** (el `.ino` se ejecuta tal cual) |
| `digitalWrite/analogWrite/pinMode/pulseIn/attachInterrupt/millis/delay/Serial3` | **Sustituido** por la HAL virtual (`SimHal`) |
| Motores L298N, HC-SR04, encoders, Bluetooth | **Sustituidos** por modelos de simulación |
| Cálculo de φ, filtros, lectura de referencia (`readString`) | Reutilizado; `readString` bloquea 1 s también en el simulador |

## Rarezas del original (reproducidas, no corregidas)
- `delay(0.002)` se trunca a `delay(0)`.
- `Serial3.readString()` bloquea 1 s: aparece como picos de `dt` ≈ 1.2–1.7 s en los datos reales.
- La separación entre sensores es 9.2 en modo 3 y 10 en modo 4.
- `datos5.txt`: RPM siempre 0 → **no se pueden calibrar los motores con encoders**.
- `datos1.txt`: el robot real se queda parado a 104–106 cm con salida 10–19 (zona muerta del motor).

## Discrepancias foto ↔ código (documentadas, sin resolver)
| Foto | Código | Decisión en el modelo |
|---|---|---|
| Un único sensor visible | Dos sensores HC-SR04 | Se modelan dos (frontal) y se avisa; se puede desactivar el izquierdo |
| Placa de aspecto Uno | Requiere Mega (`Serial3`, pines 22–28) | Placa genérica Arduino; ⚠ confirmar |
| Sin encoders visibles | Usa encoders (modos 5/6) | Encoders simulados, **no dibujados** |
| Bloque granate y conector blanco sin identificar | — | Dibujados, etiquetados «sin identificar» |
| Rueda de apoyo no visible | — | Dibujada como **provisional** |
| Módulo Bluetooth no visible | `Serial3` a 38400 | Representado solo en la consola |
