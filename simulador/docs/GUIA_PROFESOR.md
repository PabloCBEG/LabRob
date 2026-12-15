# Guía didáctica para el profesor

## Cómo plantear la sesión (≈ 50 min)
1. **Reconocer el robot (5 min)**: modo Didáctico, clic en motores, sensor, L298N y placa; leer la ficha (función, ubicación y funciones del código que lo usan).
2. **Escenarios 1→6 (35 min)**: cada escenario tiene un reto con comprobación automática. Los alumnos parten de `examples/didactic/0N_*.ino`.
3. **Del simulador al robot (10 min)**: los alumnos cargan un `.ino` original (`original/modo1`…) y comparan con la telemetría real (`datos*.txt`).

## Escenarios y retos
| # | Escenario | Reto (se evalúa solo) | Idea clave | Solución |
|---|---|---|---|---|
| 1 | Movimiento y orientación | Avanzar 100 cm; girar 90° | Tiempo × velocidad; ruedas opuestas | `s01a`, `s01b` |
| 2 | Ruedas independientes | Llegar a la zona sin chocar | Diferencia de PWM = radio de giro | `s02_arco` |
| 3 | Medir distancias | Imprimir la distancia por `Serial3` (error < 2 cm) | `pulseIn/58` | `s03_medir` |
| 4 | Detectar obstáculos | Detenerse a 20 cm (±2) | Umbral y zona muerta del motor | `s04_detener_20cm` |
| 5 | Evitar obstáculos | Llegar a la meta sin colisiones | Detectar → girar → continuar | `s05_evitar` |
| 6 | Navegación autónoma | Recorrer el circuito sin chocar | Giros calibrados, regla «gira a la izquierda» | `s06_laberinto` |
| Lab | Pared frontal / lateral | Modos 1–4 originales | PID, ángulo φ | `original/modo1`, `modo3` |

Las soluciones están en `examples/solutions/`. Todas se comprueban en `npm test` (0 colisiones).

## Consejos
- Pide predecir antes de ejecutar y comparar con la consola y el osciloscopio.
- **Zona muerta**: PWM < ~45 no mueve el robot (ni el real). Explica por qué el reto «a 100 cm» admite ±7 cm.
- Ruido del sensor: sube `us.noise` en *Parámetros* para ver por qué conviene promediar.
- Los tiempos de giro y de avance dependen de los parámetros **provisionales** (radio de rueda, vía, velocidad máxima);
  si se miden en el robot real, edítalos en *Parámetros* y las soluciones deben recalibrarse.
- Los alumnos pueden editar obstáculos («Editar obstáculos») para crear sus propias pruebas.

## De simulador a robot real
Los programas son C++ de Arduino estándar: copia el código al IDE. Diferencias inevitables: ver `LIMITACIONES.md`.

## Bloques
Para alumnos que empiezan, la pestaña **Bloques** genera el mismo C++ (pines y rutinas idénticos a los ejemplos). Conviene que lo lean después de generarlo: es el puente hacia el `.ino` real.

## Laboratorios avanzados (nivel 7)

Cada uno tiene plantilla en `examples/didactic/` (que **no** supera el reto, comprobado por test) y solución en `examples/solutions/` (que sí, con 0 colisiones). Los escenarios pueden fijar parámetros (`config`), que se restauran al cambiar de escenario.

| Escenario | Qué enseña | Parámetros del escenario |
|---|---|---|
| Lab · Robustez ante ruido | Filtrado: descartar lecturas de 0 (pulseIn sin eco) y promediar | `us.noise = 2 cm`, `us.dropout = 0.25` |
| Lab · Inercia y frenado | Anticipar el frenado; freno del L298N (IN1 = IN2) | por defecto |
| Lab · Motores desiguales | Compensar la asimetría (PWM discreto: ±2 unidades de margen) | `motorAsymR = 0.94` |

Son parámetros **didácticos**, no medidos en el robot real. Pendiente (necesita datos): deslizamiento de ruedas y seguimiento de pared con modelo de guiñada validado.
