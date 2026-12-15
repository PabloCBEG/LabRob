// Mundo 3D (obstáculos sobre el suelo). El sensor ultrasónico es horizontal, por lo que el cálculo
// de distancias se hace en 2D teniendo en cuenta la altura de cada obstáculo.
import { boxPoly, circlePoly, transformPoly, rayVsPoly, DEG } from './geometry.js';

let _id = 1;
export class World {
  constructor() { this.obstacles = []; this.zones = []; this.lines = []; this.bounds = { w: 400, d: 300 }; this.t = 0; this.version = 0; }

  clear() { this.obstacles = []; this.zones = []; this.lines = []; this.version++; }

  /** kind: 'box' | 'cyl' | 'wall'. Dimensiones en cm. */
  add(o) {
    const ob = {
      id: o.id ?? `ob${_id++}`, kind: o.kind || 'box', x: o.x || 0, y: o.y || 0, w: o.w ?? 20, d: o.d ?? 20, r: o.r ?? 10, h: o.h ?? 20,
      rot: o.rot || 0, reflect: o.reflect, color: o.color, label: o.label, fixed: !!o.fixed, patrol: o.patrol || null, _phase: 0, _x0: o.x || 0, _y0: o.y || 0,
    };
    this.obstacles.push(ob); this._poly(ob); this.version++;
    return ob;
  }
  remove(id) { this.obstacles = this.obstacles.filter(o => o.id !== id); this.version++; }
  get(id) { return this.obstacles.find(o => o.id === id); }
  move(id, x, y) { const o = this.get(id); if (o) { o.x = x; o.y = y; o._x0 = x; o._y0 = y; this._poly(o); } }
  rotate(id, deg) { const o = this.get(id); if (o) { o.rot = deg; this._poly(o); } }
  /** cambia dimensiones u otras propiedades (reconstruye la malla 3D) */
  update_(id, patch) { const o = this.get(id); if (!o) return; Object.assign(o, patch); if ('x' in patch) o._x0 = o.x; if ('y' in patch) o._y0 = o.y; this._poly(o); this.version++; }
  _poly(o) {
    const base = o.kind === 'cyl' ? circlePoly(o.r) : boxPoly(o.w, o.d);
    o.poly = transformPoly(base, o.x, o.y, o.rot * DEG);
  }
  /** Mueve los obstáculos con trayectoria (patrulla) */
  update(t) {
    this.t = t;
    for (const o of this.obstacles) {
      if (!o.patrol) continue;
      const { dx = 0, dy = 0, speed = 10 } = o.patrol; // recorre ±(dx,dy) cm alrededor de su posición
      const len = Math.hypot(dx, dy) || 1;
      const s = (t * speed) / (2 * len); // fase
      const tri = Math.abs(((s % 1) + 1) % 1 * 2 - 1) * 2 - 1; // triangular -1..1
      o.x = o._x0 + dx * tri; o.y = o._y0 + dy * tri;
      this._poly(o);
    }
  }
  /** Rayo desde (ox,oy) con dirección (dx,dy) unitaria. minH: solo obstáculos más altos que la altura del sensor. */
  raycast(ox, oy, dx, dy, maxDist, sensorH = 0) {
    let best = null;
    for (const o of this.obstacles) {
      if (o.h <= sensorH) continue;
      const h = rayVsPoly(ox, oy, dx, dy, o.poly);
      if (h && h.t <= maxDist && (!best || h.t < best.t)) best = { ...h, obstacle: o };
    }
    return best;
  }
  /** Rejilla de marcas del suelo / arena rectangular con 4 paredes */
  addArena(w, d, thickness = 4, h = 30) {
    this.bounds = { w, d };
    const t = thickness;
    this.add({ kind: 'wall', fixed: true, label: 'Pared N', x: 0, y: d / 2 + t / 2, w: w + 2 * t, d: t, h });
    this.add({ kind: 'wall', fixed: true, label: 'Pared S', x: 0, y: -d / 2 - t / 2, w: w + 2 * t, d: t, h });
    this.add({ kind: 'wall', fixed: true, label: 'Pared E', x: w / 2 + t / 2, y: 0, w: t, d: d, h });
    this.add({ kind: 'wall', fixed: true, label: 'Pared O', x: -w / 2 - t / 2, y: 0, w: t, d: d, h });
  }
  toJSON() { return this.obstacles.map(({ poly, _phase, ...o }) => o); }
}
