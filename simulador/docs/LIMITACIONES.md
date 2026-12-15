# Estado, limitaciones y diferencias respecto al robot físico

## Implementado
- Ejecución de los 7 `.ino` originales sin modificar (transpilador + HAL virtual); paso a paso, pausa, línea activa, variables globales y locales.
- Modelo 3D procedural fiel a la foto (plataforma, ruedas amarillas, motores, soporte azul y HC-SR04, placa, L298N, protoboard, cableado); inspección por componente; modos Realista/Didáctico/Técnico; vistas orbital/superior/lateral/frontal.
- Cinemática diferencial con motores de 1.er orden, zona muerta, encoders por interrupción.
- Sensor HC-SR04: cono, rango, eco perdido por incidencia, ruido configurable, tiempos de TRIG/eco.
- 8 escenarios (6 didácticos + 2 de laboratorio), editor de obstáculos, retos con comprobación automática, 13 programas de ejemplo, 7 soluciones.
- 39 pruebas automáticas.

## Pendiente (no implementado)
- Programación por bloques.
- Dinámica real (deslizamiento, inercia del chasis, par motor, caída de tensión de batería).
- Modelo del módulo Bluetooth (solo la consola); latencia de Bluetooth.
- Inspector de variables locales de funciones que no sean la activa.
- Soporte de punteros, `struct`, referencias, `#define` con argumentos y librerías externas en el transpilador.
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
