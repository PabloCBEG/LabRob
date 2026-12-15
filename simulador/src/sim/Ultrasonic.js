// Sensor HC-SR04 virtual: abanico de rayos dentro del cono del haz, tiempo de vuelo del sonido,
// límites de alcance, pérdida de eco por incidencia oblicua y ruido gaussiano configurable.
import { DEG } from './geometry.js';

export function mulberry32(a) {
  return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function gauss(rand) { let u = 0, v = 0; while (u === 0) u = rand(); v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

export const RAYS = 9;

/**
 * @returns {{status:string, trueDist:number|null, measDist:number|null, echoUs:number, rays:Array, origin:object, hit:object|null}}
 * status: 'ok' | 'sin_eco' (nada en alcance) | 'incidencia' (eco perdido por ángulo) | 'cerca' (< alcance mínimo)
 */
export function measure(world, cfg, pose, mount, rand) {
  const c = Math.cos(pose.th), s = Math.sin(pose.th);
  const ox = pose.x + mount.x * c - mount.y * s, oy = pose.y + mount.x * s + mount.y * c;
  const base = pose.th + mount.ang;
  const half = cfg['us.halfAngle'] * DEG, maxInc = cfg['us.maxIncidence'] * DEG;
  const maxR = cfg['us.maxRange'], minR = cfg['us.minRange'];
  const rays = [];
  let best = null, anyHit = false;
  for (let i = 0; i < RAYS; i++) {
    const a = base + (RAYS === 1 ? 0 : -half + (2 * half * i) / (RAYS - 1));
    const dx = Math.cos(a), dy = Math.sin(a);
    const h = world.raycast(ox, oy, dx, dy, maxR, cfg['us.height']);
    const ray = { ang: a, dist: h ? h.t : null, valid: false, x: ox + dx * (h ? h.t : maxR), y: oy + dy * (h ? h.t : maxR) };
    if (h) {
      anyHit = true;
      const inc = Math.acos(Math.min(1, Math.abs(h.nx * dx + h.ny * dy)));
      ray.inc = inc; ray.valid = inc <= maxInc;
      if (ray.valid && (!best || h.t < best.t)) best = { ...h, ray };
    }
    rays.push(ray);
  }
  const out = { origin: { x: ox, y: oy, ang: base }, rays, status: 'sin_eco', trueDist: null, measDist: null, echoUs: cfg['us.noEchoUs'], hit: null };
  if (best) {
    out.trueDist = best.t; out.hit = { x: ox + Math.cos(best.ray.ang) * best.t, y: oy + Math.sin(best.ray.ang) * best.t, obstacle: best.obstacle };
    if (best.t < minR) { out.status = 'cerca'; out.measDist = minR; }
    else {
      out.status = 'ok';
      let d = best.t + (cfg['us.noise'] > 0 ? gauss(rand) * cfg['us.noise'] : 0);
      d = Math.max(minR, Math.min(maxR, d));
      out.measDist = d;
    }
    out.echoUs = Math.max(10, Math.round((2 * out.measDist / 100) / cfg['us.soundSpeed'] * 1e6));
  } else if (anyHit) {
    out.status = 'incidencia';
    out.trueDist = rays.filter(r => r.dist != null).reduce((m, r) => Math.min(m, r.dist), Infinity);
  }
  return out;
}
