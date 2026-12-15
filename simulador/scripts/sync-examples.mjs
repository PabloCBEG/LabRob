// Copia (byte a byte) los sketches ORIGINALES de ../codigos/*/*.ino a examples/original/.
// El original nunca se modifica; el simulador ejecuta exactamente esos ficheros.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, '..', '..', 'codigos'), dst = path.join(here, '..', 'examples', 'original');
fs.mkdirSync(dst, { recursive: true });
for (const d of fs.readdirSync(src)) { const dir = path.join(src, d); if (!fs.statSync(dir).isDirectory()) continue;
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.ino')) { fs.copyFileSync(path.join(dir, f), path.join(dst, f)); console.log('copiado', f); } }
