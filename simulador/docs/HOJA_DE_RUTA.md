# Hoja de ruta hacia el simulador profesional

Resultado de la auditoría (diciembre 2026). Prioridad = impacto en rigor físico × riesgo. Cada fase termina con tests, documentación y revisión de limitaciones.

## Diagnóstico (deuda técnica y aproximaciones detectadas)
| # | Hallazgo | Gravedad |
|---|---|---|
| 1 | Modelo del motor de 1.er orden sin inercia de chasis, fricción, deslizamiento ni batería; τ calibrado absorbe todo | alta |
| 2 | Dos sensores casi idénticos; el real muestra discrepancias > 50 cm no modeladas | alta |
| 3 | Sin datos fiables de encoders (`datos5` RPM = 0): la odometría simulada no se puede contrastar | alta |
| 4 | Colisión: el chasis «se detiene» (sin impulso ni rebote) | media |
| 5 | Transpilador sin punteros, structs, referencias, enum, sobrecarga ni arrays multidimensionales | media |
| 6 | `cpu.perStatement` estimado; el periodo de bucle coincide en mediana con el real (≈14 vs 15 ms) pero no se ha calibrado por separado | media |
| 7 | Osciloscopio de una señal, sin cursores ni exportación; sin registro reproducible de experimentos | media |
| 8 | Sin puntos de interrupción ni correspondencia bloque↔línea | baja |
| 9 | Electrónica integrada en `SimHal` (acoplada); no hay modelo independiente de PWM/pines/alimentación | media |

## Fases
| Fase | Contenido | Estado |
|---|---|---|
| 1 | Auditoría, replay contra datos reales, métricas, procedencia de parámetros, perfil calibrado | **hecha** (`docs/VALIDACION.md`) |
| 2 | Especificación e implementación del modelo dinámico (`MODELO_FISICO.md`), selector cinemático/dinámico, perfiles | **hecha**; guiñada sin validar |
| 3 | Identificar guiñada y asimetrías (requiere ensayo de pulso en una rueda y encoders válidos); deslizamiento y retardo de actuación solo si los datos lo justifican | **bloqueada por datos** |
| 4 | Electrónica independiente (módulo `src/electronics/`): PWM, L298N, pines, encoders, alimentación; sensor configurable (cono, ecos múltiples, interferencia) | pendiente |
| 5 | Transpilador: enum, referencias y arrays multidimensionales **hechos** (equivalencia g++); punteros, struct y sobrecarga pendientes | **parcial** |
| 6 | Visualización: encoders/indicadores, medidas, trayectorias, colisiones | pendiente |
| 7 | Instrumentación: multiseñal, cursores, CSV, comparación de ejecuciones, registro de experimentos | pendiente |
| 8 | Depuración: puntos de interrupción, correspondencia bloques↔código | pendiente |
| 9 | Validación: nuevos ensayos del robot real (ver `VALIDACION.md`), calibración con encoders, informe gráfico | **parcial** |
| 10 | Interfaz profesional, paneles reorganizables, atajos, preferencias; documentación final | pendiente |

## Regla de avance
No se añade complejidad física sin un experimento que la justifique (identificabilidad). Primero medir, luego modelar.
