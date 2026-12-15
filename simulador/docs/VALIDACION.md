# Validación contra telemetría real

**Estado: parcial. El simulador NO está validado físicamente.** Hay un único experimento utilizable para calibrar (datos1) y uno de
contraste con perturbaciones desconocidas (datos2). No hay encoders válidos ni mediciones directas de la mecánica.

## Método (replay)
`validation/replay.mjs` ejecuta el sketch **original** (`examples/original/modoN.ino`, sin tocar) en el simulador con:
- la distancia inicial medida en la primera muestra real,
- las mismas referencias (columna 4 de la telemetría) reenviadas por `Serial3` en los mismos instantes (el bloqueo de 1 s de `readString()` aparece en ambos),
- semilla fija (resultados deterministas).
Se compara la distancia medida por el sensor (columna 3 de la telemetría) interpolando la simulada en los instantes reales.
Métricas: MAE, RMSE, error máximo, mediana del error absoluto, sesgo, y por fase de referencia: sobreimpulso y tiempo de establecimiento (±3 cm).
`npm run validar` regenera `validation/informe.json`.

## Datos disponibles y su utilidad
| Fichero | Contenido | Uso |
|---|---|---|
| `datos1.txt` | modo1, pared frontal, 100→30→50 cm, 45 s | **ajuste** del motor (in-sample) |
| `datos2.txt` | modo2, 266 s | **contraste** (fuera de muestra); con perturbaciones externas desconocidas |
| `datos4.txt` | modo4 (pared lateral) | pendiente: requiere conocer geometría y condiciones iniciales |
| `datos5.txt` | modo5 (velocidad de rueda) | **inservible**: RPM = 0 en todas las filas (encoders sin señal) |
No existen datos de: radio de rueda, vía, masa, velocidad real de rueda, trayectorias (posición), ni odometría independiente.

## Calibración (solo con datos1)
Nelder–Mead sobre el RMSE de la distancia (`validation/fit_datos1.mjs`, ≈160 s). Identificables con este experimento:
velocidad lineal a PWM 255 (`vmax = r·ω`), zona muerta y constante de tiempo del motor. **El radio de rueda no es identificable por separado.**

| Parámetro | Por defecto (provisional) | Calibrado (datos1) |
|---|---|---|
| vmax a PWM 255 | 150 rpm · 3.25 cm ≈ 51 cm/s | ≈ 33.0 cm/s |
| Zona muerta | 45/255 | ≈ 25.3/255 |
| τ del motor | 0.10 s | ≈ 0.50 s (absorbe inercia del chasis, retardo del lazo y del sensor) |

## Resultados (`validation/informe.json`)
| Caso | Perfil | MAE | Mediana |err| | RMSE | Máx. |
|---|---|---|---|---|---|
| datos1 (ajuste) | defecto | 6.13 | 5.0 | 9.07 | 75.9 |
| datos1 (ajuste) | calibrado | 2.56 | 1.0 | 7.30 | 80.0 |
| datos2 (contraste) | defecto | 19.5 | 7.8 | 129 | 3157 |
| datos2 (contraste) | calibrado | 17.9 | 4.8 | 129 | 3160 |
Errores en cm. En datos1 (calibrado) la respuesta a escalón simulada concuerda con la real en el valor final (31 vs 30 cm; 48 vs 49 cm).

## Lectura honesta de los resultados
- La mejora **in-sample** (datos1) es esperable al ajustar tres parámetros a esos mismos datos. La mejora en datos2 es **modesta** (mediana 7.8→4.8 cm) y no cambia el RMSE.
- **datos2** contiene lecturas atípicas del sensor real de hasta 3194 cm (ecos perdidos) y saltos que indican intervención del operador
  (p. ej. 31→106 cm sin orden coherente): el RMSE está dominado por ellas. Mientras no se registren esas perturbaciones, datos2 no es un replay fiable.
- **Sobreimpulso**: el real llega a 3–25 cm en el reto «30 cm» (sobreimpulso de hasta 27 cm según la métrica, afectado por lecturas espurias de 3 y 17 cm);
  el modelo calibrado casi no sobreoscila. La dinámica del real es más oscilatoria que la simulada: **discrepancia sin explicar**.
- **Sensores discordantes**: en el real, durante la aproximación, `d_izq` y `d_dch` llegan a diferir > 50 cm (p. ej. 72 vs 24 cm). El simulador da lecturas casi idénticas
  en ambos. Causa desconocida (geometría de la pared, falsos ecos, desalineación de los sensores). No modelado.
- Con τ = 0.5 s el motor es poco creíble físicamente: el parámetro está compensando dinámica no modelada (inercia, retardo, tensión de batería). Es una calibración
  **fenomenológica**, no una medición de la constante del motor.

## Qué falta para poder hablar de validación física
1. Medir radio de rueda, vía y masa; cronometrar el recorrido a PWM fijo (velocidad real).
2. Telemetría de encoders válida (`datos5` está a 0) y con PWM constante para identificar motor y asimetría izquierda/derecha.
3. Registro de posición independiente (cinta métrica o vídeo) y de las intervenciones durante los ensayos.
4. Repetir cada ensayo ≥3 veces para estimar dispersión.
5. Conjunto de contraste separado (no usado para ajustar).

## Fase 2: modelo dinámico frente a los datos
Ajuste del modelo dinámico (`validation/fit_dinamico.mjs`, 3 parámetros: velocidad en vacío, par de Coulomb, masa efectiva; ≈170 s):
vacío ≈ 159 rpm, τc ≈ 0.0019 N·m, masa efectiva ≈ 0.40 kg.

| Caso | Perfil | MAE | Mediana | RMSE | Máx. |
|---|---|---|---|---|---|
| datos1 (ajuste) | cinemático calibrado | 2.56 | 1.0 | 7.30 | 80 |
| datos1 (ajuste) | **dinámico calibrado** | 3.02 | 1.0 | 7.16 | 74 |
| datos1 (ajuste) | dinámico sin calibrar (provisional) | 7.51 | 7.0 | 10.28 | 77 |
| datos2 (contraste) | cinemático calibrado | 17.9 | 4.8 | 129 | 3160 |
| datos2 (contraste) | dinámico calibrado | 516 | 622 | 569 | 2888 |
| datos2 (contraste) | dinámico sin calibrar | 247 | 10.8 | 397 | 3160 |

**Lectura:**
- En la dirección longitudinal (datos1) el modelo dinámico alcanza la misma calidad que el cinemático **sin** necesitar una constante de tiempo de 0.5 s poco creíble: los parámetros son físicamente interpretables (159 rpm en vacío es plausible para un motor TT 1:48). No es una mejora de ajuste: es una mejora de interpretabilidad.
- **El modelo dinámico NO generaliza a datos2 (guiñada).** `modo2.ino` corrige el ángulo φ con un pulso saturado a 255 en **una sola rueda** (`control(phi)` usa `setpoint = 100`, lo que satura la salida). El modelo cinemático apenas llega a actuar (su zona muerta y el redondeo a cm de la lectura dejan `phi == 0` casi siempre), pero con la zona muerta pequeña del dinámico las correcciones sí actúan y el robot simulado deriva en guiñada (≈ 28° en 20 s), mientras que el real permanece alineado.
- Causa probable: la inercia y el rozamiento de guiñada (raspado de la rueda de apoyo, adherencia lateral) no están identificados — datos1 no excita la guiñada. Un ensayo de **respuesta de guiñada a un pulso de PWM en una sola rueda** (con registro de ángulo) lo resolvería.
- Por tanto: el modelo dinámico es **útil para avance recto/frenado**; **no debe usarse todavía para análisis de giros** con parámetros por defecto. El predeterminado sigue siendo el cinemático.

### Suposición adoptada para continuar sin nuevos ensayos (perfil `dinamico-supuesto`)
Se pidió avanzar con suposiciones razonables. La suposición es: **el robot real tiene una banda muerta de PWM ≈ 25/255** (la identificada para el cinemático; los datos muestran el robot parado con PWM ≤ 19)
y el dinámico la incorpora de forma explícita (`dynDeadband = 1`, no emergente). Con rpm de vacío y masa reajustados a datos1:

| Caso | Perfil | MAE | Mediana | RMSE |
|---|---|---|---|---|
| datos1 (ajuste) | dinámico + banda muerta supuesta | 4.64 | 3.0 | 7.84 |
| datos2 (contraste) | dinámico + banda muerta supuesta | 17.7 | 5.0 | 129 |
Resultado: **estable** en datos2 y comparable al cinemático calibrado (mediana 5.0 vs 4.8 cm), pero **peor en datos1** (MAE 4.64 vs 2.56/3.02).
Cautelas: (1) la masa efectiva quedó en el límite inferior del ajuste (0.2 kg): no es una masa creíble; (2) la banda muerta puede estar *enmascarando* la
sensibilidad de la guiñada que vimos con el perfil sin banda muerta (el control de `modo2` actúa con pulsos de 255 en una rueda), no resolviéndola; (3) sigue sin haber datos de guiñada.
Con un ajuste a Coulomb «típico» (0.012 N·m) el dinámico no ajusta datos1 (MAE 5.7, RMSE 8.7): descartado.
