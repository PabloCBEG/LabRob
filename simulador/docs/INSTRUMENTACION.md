# Instrumentación y registro de experimentos

## Registrador (`src/sim/recorder.js`, módulo puro con pruebas)
- Muestrea **a periodo fijo de tiempo virtual (10 ms)** desde los subpasos de la física (1 ms), no desde el reloj del navegador: el registro es **determinista y reproducible**.
  Un `delay()` largo no «aplana» las señales (el muestreo ocurre dentro del avance).
- 23 señales: posición X/Y, orientación, velocidad lineal y angular, RPM y velocidad de cada rueda, PWM con signo, pulsos de encoder, distancias reales y medidas por sensor,
  colisiones, línea del programa en ejecución y columnas de la telemetría por `Serial3` (consigna, señales de control).
- Memoria acotada: al llenarse (60 000 muestras = 10 min) se decima (resolución a la mitad, duración doble) y queda constancia (`dropped`).
- **CSV** con cabecera de metadatos (`# simulador, escenario, reto, semilla, modelo, perfil, periodo_muestreo`) y columnas seleccionables.
- **Paquete de experimento (JSON)**: metadatos (escenario, reto, semilla, configuración completa, perfil, **código fuente del programa**) + muestras.
  `Simulation.replayExperiment(paquete)` lo repite y reproduce las señales **bit a bit** (comprobado en `tests/recorder.test.mjs`, pasando por JSON).
- Comparación de ejecuciones: MAE, RMSE, error máximo y sesgo señal a señal (`compareRuns`); estadísticos de ventana (`windowStats`: mín., máx., media, σ, pico a pico).

## Osciloscopio (`src/ui/scope.js`, bajo la consola)
| Función | Uso |
|---|---|
| Varias señales | «Señales»: hasta 8 carriles, cada uno con escala automática propia; la selección se guarda en el navegador |
| Ventana temporal | selector (2 s … todo) o rueda del ratón (zoom); arrastrar desplaza (congela) |
| Congelar / seguir | botón; al desplazar se congela |
| Cursores | clic = A; Mayús+clic = B. Muestran valor por señal, Δt, frecuencia 1/Δt, Δ, media, σ y pico a pico entre A y B |
| Sincronía con el programa | al fijar el cursor A se resalta en el editor la **línea que se estaba ejecutando** en ese instante |
| Ejecución de referencia | «Fijar referencia» guarda la ejecución actual y la superpone (línea discontinua) con MAE/RMSE/máx. frente a ella |
| Exportación | «CSV» (señales seleccionadas) y «Experimento» (paquete JSON reproducible) |

## Límites
- La ventana «todo» y el zoom usan los datos en memoria (últimos 10 min virtuales como máximo).
- Las distancias «medidas» son las del último disparo del programa; sin disparo valen «—».
- El panel de propiedades/atajos y paneles reorganizables siguen en la hoja de ruta (fase 10).

## Depuración (fase 8)

- **Puntos de ruptura**: clic en el margen del editor (●). El generador cede cada línea *antes* de ejecutarla, así que la ejecución se pausa con esa sentencia aún sin ejecutar; «Ejecutar» continúa. Se conservan al recompilar. Límite: el depurador se detiene entre sentencias, no dentro de una ISR.
- **Bloques ↔ C++**: al generar desde bloques se registra qué bloque originó cada línea; mientras el sketch se ejecuta se resalta el bloque activo (solo si el código del editor no se ha modificado a mano).
