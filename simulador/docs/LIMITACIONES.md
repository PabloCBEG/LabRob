# Estado, limitaciones y diferencias respecto al robot físico

## Implementado
- Ejecución de los 7 `.ino` originales sin modificar (transpilador + HAL virtual); paso a paso, pausa, línea activa, variables globales y locales.
- Modelo 3D procedural fiel a la foto (plataforma, ruedas amarillas, motores, soporte azul y HC-SR04, placa, L298N, protoboard, cableado); inspección por componente; modos Realista/Didáctico/Técnico; vistas orbital/superior/lateral/frontal.
- Cinemática diferencial con motores de 1.er orden, zona muerta, encoders por interrupción.
- Sensor HC-SR04: cono, rango, eco perdido por incidencia, ruido configurable, tiempos de TRIG/eco.
- 8 escenarios (6 didácticos + 2 de laboratorio), editor de obstáculos, retos con comprobación automática, 13 programas de ejemplo, 7 soluciones.
- Programación por bloques (`src/ui/blocks.js`): genera C++ con los mismos pines y rutinas `medir`/`ruedas` que los ejemplos; lo que se ejecuta es siempre ese C++ visible.
- Inspector de variables locales de todas las funciones activas.
- 43 pruebas automáticas.

## Pendiente (no implementado)
- Dinámica real (deslizamiento, inercia del chasis, par motor, caída de tensión de batería).
- Modelo del módulo Bluetooth (solo la consola); latencia de Bluetooth.
- Soporte de punteros, `class`, structs anidados/en arrays/como parámetro, asignación struct a struct, `#define` con argumentos y librerías externas en el transpilador (siguen dando error de compilación con línea).
- Calibración con datos reales de motores: `datos5.txt` tiene RPM = 0.

## Parámetros provisionales (no confirmados)
Radio de rueda (3.25 cm), vía (13.5 cm), dimensiones del chasis, velocidad máxima (150 rpm), zona muerta (45), constantes de tiempo,
posición y apertura del sensor, y la rueda de apoyo. Todos están marcados en *Parámetros* y se pueden editar.

## Diferencias simulador ↔ real
- La equivalencia física **no está demostrada**. Lo validado: (1) la traducción del código frente a g++ y (2) la plausibilidad frente a `datos1.txt`
  (el robot simulado se atasca a ~104–106 cm y el `dt` del bucle ronda los 14 ms; el real, 15 ms).
- Sin deslizamiento ni inercia del chasis; sin latencia ni pérdidas de Bluetooth; batería ideal.
- El sensor real tiene lóbulos laterales y falsos ecos que solo se aproximan con ruido y pérdida por ángulo.
- Los tiempos de CPU por sentencia son una estimación (`cpu.perStatement`).
- `int` con desbordamiento: el transpilador emula 16 bits; g++ de escritorio puede diferir en casos límite.
- Discrepancias foto ↔ código: ver `AUDITORIA.md`.

## Suposiciones adoptadas para cerrar el desarrollo (a confirmar)
1. Los parámetros mecánicos provisionales se mantienen tal cual (radio de rueda 3.25 cm, vía 13.5 cm, 150 rpm, zona muerta 45); se recalibran editándolos en *Parámetros*.
2. Foto vs. código: se simulan **dos** sensores (el código manda) y el robot se trata como Arduino Mega.
3. Los bloques solo cubren movimiento, espera, distancia (sensor derecho/frontal), condicional y repetición; no sustituyen al editor de C++.
4. La equivalencia física no se declara: solo traducción de código (g++) y plausibilidad cualitativa (datos1).

## Procedencia de parámetros (taxonomía vigente)
`codigo` (extraído de los .ino) · `fabricante` (hoja de datos) · `calibrado` (identificado indirectamente con telemetría real; perfil `datos1`) ·
`estimado` (foto o criterio de ingeniería) · `provisional` (sin respaldo). **Ningún parámetro es «medido» directamente todavía.**
El perfil calibrado se ajustó con un único experimento y un modelo simple: ver `VALIDACION.md` (incluye discrepancias sin explicar: sobreimpulso real mayor y sensores discordantes).
Hoja de ruta con el resto de fases: `HOJA_DE_RUTA.md`.

## Modelo dinámico (fase 2)
Disponible con `model = 1` o con el perfil `datos1-dinamico`. Validado solo en avance recto. **La guiñada no está validada** y con los parámetros actuales deriva en `modo2` (ver `VALIDACION.md`).

## Transpilador (fase 5, parcial)
Añadidos con pruebas de equivalencia contra g++ (`tests/cpp/sketches/ext_*.ino`): `enum` de C (constantes consecutivas/explícitas, variables del tipo),
parámetros por **referencia** (`int &x`, también elementos de array; el tipo debe coincidir) y **arrays multidimensionales** con inicialización anidada.
Hechos con equivalencia g++: sobrecarga de funciones (coste 0 tipo exacto, 1 conversión; ambigüedad = error) y `struct` de campos escalares (se aplanan en variables `v$campo`; visibles así en el inspector). Pendiente: punteros.

## Instrumentación (fase 7)
Implementada: registrador reproducible, CSV, paquete JSON, osciloscopio multiseñal con cursores, referencia superpuesta y sincronía con la línea (`INSTRUMENTACION.md`). No incluye todavía: errores PID como señal propia (se leen de la telemetría que imprima el programa), exportación de gráficos como imagen ni paneles reorganizables.
