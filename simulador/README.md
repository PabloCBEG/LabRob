# LabRob · Simulador 3D del robot móvil

Simulador didáctico en el navegador del robot móvil del proyecto (Arduino Mega + L298N + HC-SR04).
**Ejecuta los `.ino` originales sin modificarlos**: un transpilador C++(Arduino)→JavaScript los convierte
y los conecta a una capa de abstracción de hardware (HAL) virtual (motores, encoders, ultrasonidos, serie).

> El código original (`../codigos/`) **no se ha tocado**. Todo lo nuevo vive en `simulador/`.

## Ejecutar

Requisitos: Node.js ≥ 18 (solo para el servidor estático y los tests; no hay dependencias npm).

```bash
cd simulador
node scripts/serve.mjs          # http://localhost:8080/   (otro puerto: node scripts/serve.mjs 9000)
npm test                        # 77 pruebas (g++ es opcional: sin él se omite la equivalencia con el compilador real)
npm run sync-examples           # vuelve a copiar ../codigos/*/*.ino a examples/original/
```

Three.js está incluido en `vendor/` (sin CDN, funciona sin internet). Navegadores: Chrome, Edge, Firefox, Safari recientes (WebGL).

## Qué hay

| Carpeta | Contenido |
|---|---|
| `src/lang/` | Transpilador C++ (subconjunto Arduino) → generadores JS (ejecución sentencia a sentencia) |
| `src/runtime/` | Emulación de Arduino (tipos AVR, `Serial`, `String`, `map`…) y `SketchRunner` |
| `src/hal/` | Contrato de la HAL (`HAL.md`) y `ScriptedHal` (entradas reproducibles para tests) |
| `src/sim/` | Mundo, física cinemática diferencial, sensor ultrasónico, `SimHal`, escenarios y retos |
| `src/ui/` | Escena 3D, modelo del robot, editor, paneles |
| `examples/original/` | Copias byte a byte de los sketches originales (modos 1–6) |
| `examples/didactic/`, `examples/solutions/` | Programas de partida para los alumnos y soluciones del profesor |
| `docs/` | Auditoría, arquitectura, guía del profesor, limitaciones |

Resumen para otra IA: [ESQUEMA_PARA_IA](docs/ESQUEMA_PARA_IA.md)

Documentación: [Auditoría](docs/AUDITORIA.md) · [Arquitectura](docs/ARQUITECTURA.md) ·
[Validación](docs/VALIDACION.md) · [Instrumentación](docs/INSTRUMENTACION.md) · [Modelo físico](docs/MODELO_FISICO.md) · [Hoja de ruta](docs/HOJA_DE_RUTA.md) · [Guía del profesor](docs/GUIA_PROFESOR.md) · [Limitaciones y estado](docs/LIMITACIONES.md)

## Uso rápido
1. Elige un escenario y un programa arriba (los `original/modoN` son los del robot real).
2. **Ejecutar** (F5), **Pausa**, **Paso** (F10, una sentencia) o **loop()** (una iteración), **Reiniciar**.
3. Vistas Orbital/Superior/Lateral/Frontal; modos Realista / Didáctico / Técnico; clic en un componente para ver su ficha.
4. Pestañas: Sensores, Motores, Variables, Retos, Parámetros (cada uno marcado como `código`, `foto` o `provisional`).
5. Pestaña **Bloques** (junto al editor): arma el programa con bloques y pulsa «Generar C++ y cargar».
6. Activa «Editar obstáculos» para añadir, mover, rotar o borrar obstáculos.
