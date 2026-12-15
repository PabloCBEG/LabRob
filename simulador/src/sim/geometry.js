// Geometría 2D (suelo). Coordenadas del mundo: x a la derecha, y hacia el "fondo" (cm); ángulos antihorarios.
export const DEG = Math.PI / 180;

export function transformPoly(poly, x, y, th) {
  const c = Math.cos(th), s = Math.sin(th);
  return poly.map(([px, py]) => [x + px * c - py * s, y + px * s + py * c]);
}
export function boxPoly(w, d) { const a = w / 2, b = d / 2; return [[a, -b], [a, b], [-a, b], [-a, -b]]; }
export function circlePoly(r, n = 20) { return Array.from({ length: n }, (_, i) => [r * Math.cos(2 * Math.PI * i / n), r * Math.sin(2 * Math.PI * i / n)]); }

/** Intersección rayo-segmento. Devuelve {t, nx, ny} (t>=0) o null. */
export function rayVsSegment(ox, oy, dx, dy, ax, ay, bx, by) {
  const ex = bx - ax, ey = by - ay;
  const den = dx * ey - dy * ex;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((ax - ox) * ey - (ay - oy) * ex) / den;
  const u = ((ax - ox) * dy - (ay - oy) * dx) / den;
  if (t < 0 || u < 0 || u > 1) return null;
  let nx = ey, ny = -ex; const l = Math.hypot(nx, ny); nx /= l; ny /= l;
  if (nx * dx + ny * dy > 0) { nx = -nx; ny = -ny; }
  return { t, nx, ny };
}
export function rayVsPoly(ox, oy, dx, dy, poly) {
  let best = null;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const h = rayVsSegment(ox, oy, dx, dy, a[0], a[1], b[0], b[1]);
    if (h && (!best || h.t < best.t)) best = h;
  }
  return best;
}

/** SAT para polígonos convexos. */
export function polysOverlap(A, B) {
  for (const P of [A, B]) {
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      const nx = b[1] - a[1], ny = a[0] - b[0];
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      for (const p of A) { const v = p[0] * nx + p[1] * ny; if (v < minA) minA = v; if (v > maxA) maxA = v; }
      for (const p of B) { const v = p[0] * nx + p[1] * ny; if (v < minB) minB = v; if (v > maxB) maxB = v; }
      if (maxA < minB || maxB < minA) return false;
    }
  }
  return true;
}
export function pointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
