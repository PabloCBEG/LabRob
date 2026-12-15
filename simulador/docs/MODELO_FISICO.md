# Modelo físico: especificación

Tres niveles de complejidad, seleccionables (`model` en *Parámetros → Dinámica*; los perfiles se aplican con `applyProfile`):

| Nivel | Qué es | Estado |
|---|---|---|
| **Cinemático** (`model = 0`, predeterminado) | Cada motor es un sistema de 1.er orden con zona muerta; cinemática diferencial exacta en arco | implementado, validado parcialmente (ver `VALIDACION.md`) |
| **Dinámico** (`model = 1`) | Motor DC + reductora, inercia de rueda y chasis, rozamientos, rodadura, guiñada; zona muerta *emergente* | **implementado** (`src/sim/dynamics.js`); parámetros provisionales hasta calibrar |
| **Experimental** (perfil `datos1-dinamico`) | Modelo dinámico + perfil con parámetros calibrados con datos reales | mecanismo implementado (perfiles); solo existe el perfil del modelo cinemático (`datos1`) y el dinámico ajustado en `VALIDACION.md` |

Regla de diseño: **no se añade un efecto físico sin que exista (o se pueda obtener) un experimento que lo identifique.** Los parámetros no identificables permanecen `provisional`.

## Modelo dinámico
Estados: velocidad longitudinal `v` (m/s) y de guiñada `w` (rad/s). Rodadura sin deslizamiento: `ω_R = (v + w·b/2)/r`, `ω_L = (v − w·b/2)/r` (b = vía, r = radio).

Motor (referido al eje de la rueda, incluye la reductora):
`τ_i = (K/R)(V_i − K·ω_i)`, con `K = V_nom/ω_vacío` y `R = K·V_nom/τ_bloqueo` (no se separan rendimiento ni relación de reducción: no son identificables).
- Marcha (`IN1 ≠ IN2`, `EN` en PWM): `V_i = dir·duty·(V_bat − V_caída)`; se promedia el PWM (la frecuencia del PWM del Mega es ≫ 1/τ_mecánica).
- Freno (`IN1 = IN2`): terminales en cortocircuito, `V_i = 0`: frenado electromagnético `τ = −K²/R·ω`.
- Rueda libre (`EN = 0`): `τ_i = 0`.

Pérdidas por rueda: Coulomb `τc·sat(ω/ε)` (ε = 0.3 rad/s, regularización) y viscoso `bv·ω`. Chasis: rodadura `c_rr·m·g·sat(v/ε_v)` y par resistente de guiñada (apoyo/raspado).

Ecuaciones (Lagrange con la restricción de rodadura):
```
(m + 2Jw/r²)·dv/dt        = (τ_R − τf_R + τ_L − τf_L)/r − F_rr
(Iz + Jw·b²/(2r²))·dw/dt  = (b/2r)·[(τ_R − τf_R) − (τ_L − τf_L)] − T_yaw
```
`Iz` por defecto = placa rectangular uniforme `m(L²+W²)/12` (*estimado*). Integración: Euler implícito linealizado (2×2), estable con pasos de 1 ms; el test de convergencia compara 1 ms contra 0.2 ms (< 2 %).

La **zona muerta del PWM no es un parámetro**: el motor solo arranca cuando `(K/R)·V > τc`. La tensión de la batería y la caída del L298N entran explícitamente (con la batería baja el robot se ralentiza: efecto no validado).

## Qué NO está modelado (todavía)
- Deslizamiento longitudinal/lateral (la rodadura es sin deslizamiento; hay límite de adherencia solo en la hoja de ruta). Sin datos de trayectoria no es identificable.
- Transferencia de carga (irrelevante a estas aceleraciones; centro de masa desconocido).
- Dinámica eléctrica de la armadura (L ≈ 0) y rizado del PWM.
- Asimetría izquierda/derecha de los motores (`motorAsymR` solo actúa en el modelo cinemático; para el dinámico hacen falta datos de encoders).
- Colisiones con impulso (la colisión sigue siendo «detención»).
- Caída de tensión de la batería por corriente (resistencia interna).

## Parámetros (grupo *Dinámica*) y procedencia
| Parámetro | Valor | Procedencia |
|---|---|---|
| `l298nDrop` | 2 V | fabricante |
| `yawInertia` (por defecto placa uniforme) | 0 → calculado | estimado |
| `batteryV`, `motorNoLoadRpm`, `motorStallTorque`, `motorFrictionTorque`, `motorViscous`, `robotMass`, `wheelMass`, `rollingResistance`, `yawResistance` | ver UI | **provisional** |
Con `datos1` solo son identificables `motorNoLoadRpm`, `motorFrictionTorque` y `robotMass` (ver `VALIDACION.md`).

## Pruebas (`tests/dynamics.test.mjs`)
Reposo, simetría (ruedas iguales/opuestas), monotonía de la velocidad con el PWM, límite de vacío, zona muerta emergente, simetría adelante/atrás,
decaimiento de energía, freno vs rueda libre, convergencia respecto al paso, efecto de la masa, y comportamiento determinista dentro de la planta.

## Resultado de la fase 2 (resumen honesto)
Implementado y probado en aislamiento (10 pruebas de invariantes). Contrastado: en avance recto reproduce `datos1` igual de bien que el cinemático con parámetros interpretables;
en guiñada (`datos2`) **falla** (deriva), por falta de identificación de la inercia/rozamiento de guiñada. Ver `VALIDACION.md → Fase 2`.

## Suposiciones explícitas vigentes
| Suposición | Dónde | Estado |
|---|---|---|
| Banda muerta de PWM ≈ 25/255 también en el modelo dinámico (`dynDeadband`) | perfil `dinamico-supuesto` | supuesto razonado por datos1; no medido |
| Yaw: inercia de placa uniforme (0.0053 kg·m² con 0.9 kg), resistencia de guiñada 0.004 N·m | `config.js` | provisional / estimado |
| Rodadura sin deslizamiento, sin asimetría de motores | modelo dinámico | simplificación; sin datos para refutarla |
Ninguna se presenta como medida. Sustitúyanse al disponer de los ensayos de `VALIDACION.md`.

## Fase 4: electrónica y sensor configurable

- `src/electronics/Board.js`: estado lógico/PWM de los pines del Mega (sin dependencias de la interfaz); `Plant.pin/pwm` son alias suyos.
- `src/electronics/L298N.js`: `bridgeState` traduce (EN, IN_A, IN_B) a adelante/atrás/freno/libre.
- Sensor: `us.rays` (resolución angular del abanico, por defecto 9), `us.dropout` (probabilidad de lectura perdida, por defecto 0; estado `perdida`) y `reflect` por obstáculo (0..1; con 1 se reproduce el criterio clásico). Todos con valores por defecto que no cambian los resultados anteriores y marcados como `provisional`.
- Pendiente: diafonía entre sensores, multieco y sag de batería con la corriente.
