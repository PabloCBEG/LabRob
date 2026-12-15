// Informe de validación: ejecuta los casos reales con (a) el perfil por defecto (parámetros provisionales)
// y (b) el perfil CALIBRADO con datos1. datos2 actúa como conjunto de CONTRASTE (no se usó para ajustar).
import fs from 'node:fs';
import { makeCase, replay, metrics } from './replay.mjs';
import { interp } from './datos.mjs';
import { PERFIL_DATOS1, PERFIL_DATOS1_DIN, PERFIL_DINAMICO_SUPUESTO } from '../src/sim/profiles.js';
const perfiles = { defecto: {}, 'calibrado(datos1)': PERFIL_DATOS1.config, 'dinamico-calibrado(datos1)': PERFIL_DATOS1_DIN.config, 'dinamico-supuesto': PERFIL_DINAMICO_SUPUESTO.config, 'dinamico-sin-calibrar': { model: 1 } };
const out = { generado: 'determinista (semilla 1)', casos: {} };
for (const name of ['datos1', 'datos2']) {
  const C = makeCase(name); out.casos[name] = { uso: name === 'datos1' ? 'AJUSTE (in-sample)' : 'CONTRASTE (fuera de muestra)', duracion_s: +C.real[C.real.length - 1].t.toFixed(1), perfiles: {} };
  for (const [pn, cfg] of Object.entries(perfiles)) out.casos[name].perfiles[pn] = metrics(C, replay(C, cfg).simD);
}
fs.writeFileSync(new URL('./informe.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
