// Modelo 3D del prototipo de LabRob, reconstruido a partir de la fotografía de referencia y de los parámetros
// del código. Estructura abierta, electrónica y cableado a la vista; sin LEDs decorativos ni elementos inventados.
// Unidades: cm. Marco local del robot: +X adelante, +Y arriba, +Z a la DERECHA del robot (y_sim = -z).
import * as THREE from 'three';
import { platformOutline, sensorMounts } from '../sim/config.js';

/* ---------- materiales ---------- */
const M = {
  acrylic: new THREE.MeshStandardMaterial({ color: 0xcaa266, roughness: 0.55, metalness: 0.0, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.95 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xf2c800, roughness: 0.45 }),
  yellowDark: new THREE.MeshStandardMaterial({ color: 0xd9a900, roughness: 0.5 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x1e5ed6, roughness: 0.4 }),
  pcbBlue: new THREE.MeshStandardMaterial({ color: 0x1b5fc4, roughness: 0.5 }),
  pcbWhite: new THREE.MeshStandardMaterial({ color: 0xecece8, roughness: 0.5 }),
  pcbRed: new THREE.MeshStandardMaterial({ color: 0xb21f1f, roughness: 0.5 }),
  black: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 }),
  darkGrey: new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 0.5, metalness: 0.2 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.3, metalness: 0.85 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc9a24b, roughness: 0.35, metalness: 0.8 }),
  terminal: new THREE.MeshStandardMaterial({ color: 0x1f6fd1, roughness: 0.4 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf0f0ee, roughness: 0.6 }),
  maroon: new THREE.MeshStandardMaterial({ color: 0x4a1a20, roughness: 0.6 }),
  capBlack: new THREE.MeshStandardMaterial({ color: 0x222226, roughness: 0.5 }),
  breadboard: new THREE.MeshStandardMaterial({ color: 0xf3b83a, roughness: 0.55 }),
};

const COL = { red: 0xd62828, black: 0x111111, green: 0x1f9d3a, blue: 0x2060e0, orange: 0xf08a1a, purple: 0x8e44ad, white: 0xeeeeee, grey: 0x8d8d8d, yellow: 0xf1c40f, brown: 0x7b4a1e };

function box(w, h, d, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; }
function cyl(r, h, mat, x = 0, y = 0, z = 0, seg = 20) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat); m.position.set(x, y, z); return m; }
function tag(obj, id) { obj.traverse(o => { o.userData.comp = id; }); obj.userData.comp = id; return obj; }

function holesTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = '#f3b83a'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#5b4210';
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { if (j === 5 || j === 6) continue; g.fillRect(6 + i * 10, 6 + j * 10, 4, 4); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ---------- plataforma ---------- */
function buildPlatform(cfg) {
  const out = platformOutline(cfg, 8);
  const shape = new THREE.Shape(out.map(([x, y]) => new THREE.Vector2(x, y)));
  const hole = (cx, cy, w, h, r = 0.25) => { // ranura redondeada
    const p = new THREE.Path(); const x0 = cx - w / 2, y0 = cy - h / 2, x1 = cx + w / 2, y1 = cy + h / 2;
    p.moveTo(x0 + r, y0); p.lineTo(x1 - r, y0); p.quadraticCurveTo(x1, y0, x1, y0 + r); p.lineTo(x1, y1 - r); p.quadraticCurveTo(x1, y1, x1 - r, y1);
    p.lineTo(x0 + r, y1); p.quadraticCurveTo(x0, y1, x0, y1 - r); p.lineTo(x0, y0 + r); p.quadraticCurveTo(x0, y0, x0 + r, y0); return p;
  };
  const L = cfg.chassisLength, cx = cfg.chassisCenterX, Wr = cfg.chassisWidthRear / 2;
  // ranuras y taladros típicos de este chasis (distribución aproximada de la foto)
  [[-3.5, 6.0, 5.5, 0.5], [-3.5, -6.0, 5.5, 0.5], [4.5, 5.3, 4, 0.5], [4.5, -5.3, 4, 0.5], [-8.5, 5, 0.9, 0.9], [-8.5, -5, 0.9, 0.9],
    [cx + L / 2 - 2.2, 0, 0.8, 3.4], [-1.2, 0, 0.7, 0.7], [2.8, 3.8, 0.7, 0.7], [2.8, -3.8, 0.7, 0.7], [-6.2, 2.9, 0.7, 0.7], [-6.2, -2.9, 0.7, 0.7],
    [cx - L / 2 + 2, 2.8, 2, 0.5], [cx - L / 2 + 2, -2.8, 2, 0.5]].forEach(([x, y, w, h]) => { if (Math.abs(y) < Wr - 0.6) shape.holes.push(hole(x, y, w, h)); });
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: false, curveSegments: 6 });
  geo.rotateX(-Math.PI / 2); // (x,y,z) -> (x, z, -y)
  const mesh = new THREE.Mesh(geo, M.acrylic);
  mesh.position.y = cfg.chassisHeight;
  return tag(mesh, 'platform');
}

/* ---------- rueda amarilla con neumático de goma ---------- */
function buildWheel(cfg) {
  const R = cfg.wheelRadius, W = cfg.wheelWidth, rim = R * 0.64;
  const g = new THREE.Group();
  // neumático: perfil redondeado
  const prof = [[rim, -W / 2], [R * 0.9, -W / 2], [R * 0.985, -W * 0.36], [R, -W * 0.2], [R, W * 0.2], [R * 0.985, W * 0.36], [R * 0.9, W / 2], [rim, W / 2]].map(([r, y]) => new THREE.Vector2(r, y));
  const tyre = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), M.rubber); tyre.rotation.x = Math.PI / 2; g.add(tyre);
  // tacos de la banda de rodadura
  const n = 30, blockGeo = new THREE.BoxGeometry(0.28, 0.28, W * 0.9);
  const tread = new THREE.InstancedMesh(blockGeo, M.rubber, n); const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; e.set(0, 0, a); q.setFromEuler(e); mm.compose(new THREE.Vector3(Math.cos(a) * (R + 0.04), Math.sin(a) * (R + 0.04), 0), q, new THREE.Vector3(1, 1, 1)); tread.setMatrixAt(i, mm); }
  g.add(tread);
  // llanta amarilla con huecos entre radios
  const s = new THREE.Shape(); s.absarc(0, 0, rim, 0, Math.PI * 2, false);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; const h = new THREE.Path(); h.absellipse(Math.cos(a) * rim * 0.62, Math.sin(a) * rim * 0.62, rim * 0.22, rim * 0.3, 0, Math.PI * 2, false, a + Math.PI / 2); s.holes.push(h); }
  const rimGeo = new THREE.ExtrudeGeometry(s, { depth: W * 0.7, bevelEnabled: false, curveSegments: 20 }); rimGeo.translate(0, 0, -W * 0.35);
  g.add(new THREE.Mesh(rimGeo, M.yellow));
  const lip = new THREE.Mesh(new THREE.TorusGeometry(rim, 0.14, 8, 40), M.yellowDark); lip.position.z = W * 0.36; g.add(lip);
  const lip2 = lip.clone(); lip2.position.z = -W * 0.36; g.add(lip2);
  const hub = cyl(rim * 0.2, W * 0.85, M.yellowDark); hub.rotation.x = Math.PI / 2; g.add(hub);
  const nut = cyl(rim * 0.1, W * 1.0, M.metal); nut.rotation.x = Math.PI / 2; g.add(nut);
  return g;
}

/* ---------- motor reductor amarillo (TT) ---------- */
function buildMotor(cfg, side) {
  const g = new THREE.Group();
  g.add(box(6.6, 2.1, 2.2, M.yellow));                       // caja reductora
  g.add(box(2.0, 2.3, 2.3, M.yellowDark, 2.2, 0, 0));
  const can = cyl(1.1, 3.0, M.metal, -4.6, 0, 0); can.rotation.z = Math.PI / 2; g.add(can); // motor
  const cap = cyl(1.12, 0.5, M.black, -6.3, 0, 0); cap.rotation.z = Math.PI / 2; g.add(cap);
  const shaft = cyl(0.3, 4.2, M.metal, 2.2, 0, 0); shaft.rotation.x = Math.PI / 2; g.add(shaft);
  // abrazadera metálica
  g.add(box(0.5, 2.6, 2.9, M.metal, -1.2, 0, 0));
  return tag(g, side === 'R' ? 'motorR' : 'motorL');
}

/* ---------- sensor HC-SR04 + soporte azul ---------- */
export function buildSensor(label, compId) {
  const g = new THREE.Group(); // origen: punto de emisión; mira hacia +X
  // módulo azul (PCB)
  const pcb = box(0.2, 2.2, 4.5, M.pcbBlue, -0.9, 0, 0); g.add(pcb);
  for (const z of [-1.2, 1.2]) { // transductores (2 cilindros metálicos con malla)
    const t = cyl(0.8, 1.0, M.metal, -0.2, 0.0, z, 24); t.rotation.z = Math.PI / 2; g.add(t);
    const f = cyl(0.62, 0.05, M.black, 0.32, 0, z, 24); f.rotation.z = Math.PI / 2; g.add(f);
  }
  g.add(box(0.7, 0.5, 0.5, M.black, -1.15, -0.35, 0));   // cristal / integrados
  g.add(box(0.2, 0.5, 1.2, M.black, -1.1, 0.7, 0));
  const pins = box(0.25, 0.3, 1.0, M.black, -1.1, -1.05, 0); g.add(pins);
  // soporte azul (L): pie sobre la plataforma + montante
  const up = box(0.35, 3.0, 4.2, M.blue, -1.6, -0.9, 0); g.add(up);
  const base = box(2.6, 0.4, 3.8, M.blue, -2.7, -2.4, 0); g.add(base);
  g.add(box(0.8, 0.4, 3.8, M.blue, -1.4, -2.2, 0));
  const scr = cyl(0.25, 0.35, M.metal, -2.9, -2.1, 1.2); g.add(scr); g.add(scr.clone().translateZ(-2.4));
  g.userData.label = label;
  return tag(g, compId);
}

/* ---------- Arduino (aspecto de la foto: placa blanca tipo Uno con DIP) ---------- */
function buildArduino() {
  const g = new THREE.Group();
  g.add(box(6.9, 0.16, 5.3, M.pcbWhite));
  g.add(box(3.6, 0.5, 0.8, M.black, 0.6, 0.33, 0));                    // microcontrolador DIP-28
  for (let i = 0; i < 14; i++) for (const z of [-0.5, 0.5]) g.add(box(0.14, 0.2, 0.14, M.metal, -1.1 + i * 0.254, 0.1, z * 0.95));
  g.add(box(1.5, 1.1, 1.3, M.metal, -3.1, 0.65, -1.2));                // USB-B
  g.add(box(1.4, 1.1, 0.9, M.black, -3.2, 0.65, 1.55));                // jack de alimentación
  g.add(box(6.2, 0.85, 0.25, M.black, 0.3, 0.5, 2.45));                // regletas (lado digital)
  g.add(box(6.0, 0.85, 0.25, M.black, 0.3, 0.5, -2.45));               // regletas (lado analógico/alim.)
  g.add(box(0.7, 0.4, 0.7, M.black, -1.6, 0.3, 1.3));                  // regulador
  const q = cyl(0.25, 0.7, M.metal, 2.8, 0.45, 0.6); g.add(q);        // pulsador de reset
  return tag(g, 'arduino');
}

/* ---------- L298N ---------- */
function buildL298N() {
  const g = new THREE.Group();
  g.add(box(4.3, 0.16, 4.3, M.pcbRed));
  // disipador negro con aletas
  g.add(box(2.0, 0.5, 2.7, M.black, 0.2, 0.33, 0));
  for (let i = 0; i < 6; i++) g.add(box(1.9, 1.4, 0.12, M.black, 0.2, 1.0, -1.2 + i * 0.48));
  // bornes de tornillo azules (motor A, motor B, alimentación)
  g.add(box(1.0, 1.0, 1.8, M.terminal, 0, 0.58, -2.25)); g.children[g.children.length - 1].position.set(0, 0.58, 0);
  const t1 = box(1.1, 1.0, 1.9, M.terminal, -1.6, 0.58, -2.0); t1.rotation.y = Math.PI / 2; t1.position.set(-0.2, 0.58, -2.0 + 0.0); g.add(t1);
  const t2 = box(1.1, 1.0, 1.9, M.terminal, 0, 0.58, 2.0); t2.position.set(-0.2, 0.58, 2.0); t2.rotation.y = Math.PI / 2; g.add(t2);
  const t3 = box(1.9, 1.0, 1.1, M.terminal, 1.6, 0.58, 1.8); t3.position.set(1.7, 0.58, 1.5); t3.rotation.y = Math.PI / 2; g.add(t3);
  g.children[g.children.length - 4].visible = false;
  // condensadores electrolíticos
  g.add(cyl(0.45, 1.0, M.capBlack, -1.5, 0.65, 0.6)); g.add(cyl(0.45, 1.0, M.capBlack, -1.5, 0.65, -0.6));
  g.add(box(0.3, 0.3, 0.9, M.pcbBlue, 0, 0.2, 0)); g.children[g.children.length - 1].visible = false;
  // cabecera de 6 pines de control (ENA IN1 IN2 IN3 IN4 ENB)
  g.add(box(0.3, 0.55, 1.6, M.black, -1.9, 0.32, 0));
  g.add(box(0.9, 0.3, 0.3, M.darkGrey, 1.6, 0.25, -0.9));
  return tag(g, 'l298n');
}

/* ---------- protoboard mini ---------- */
function buildBreadboard() {
  const g = new THREE.Group();
  const tex = holesTexture();
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
  g.add(box(6.5, 0.85, 4.5, M.breadboard));
  const top = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 4.4), mat); top.rotation.x = -Math.PI / 2; top.position.y = 0.43; g.add(top);
  // componentes auxiliares: 2 resistencias y un condensador cerámico
  const res = (x, z, rot, c1, c2) => { const r = new THREE.Group(); const b = cyl(0.14, 1.0, new THREE.MeshStandardMaterial({ color: 0xd7c28e }), 0, 0, 0, 10); b.rotation.z = Math.PI / 2; r.add(b);
    for (const [dx, c] of [[-0.25, c1], [0, c2], [0.25, 0x6b3a12]]) { const band = cyl(0.155, 0.08, new THREE.MeshStandardMaterial({ color: c }), dx, 0, 0, 10); band.rotation.z = Math.PI / 2; r.add(band); }
    r.position.set(x, 0.78, z); r.rotation.y = rot; return r; };
  g.add(res(-1.0, 0.8, 0.0, 0xd62828, 0x111111), res(1.0, -0.8, Math.PI / 2, 0x6b3a12, 0x111111));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshStandardMaterial({ color: 0xb2652a })); cap.scale.set(1, 1.2, 0.5); cap.position.set(0.2, 0.95, 1.3); g.add(cap);
  return tag(g, 'breadboard');
}

/* ---------- cable ---------- */
function wire(p0, p1, color, lift, radius = 0.1, ctrl = []) {
  const mid = p0.clone().lerp(p1, 0.5); mid.y += lift;
  const pts = [p0, ...ctrl, mid, p1];
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, radius, 6, false), new THREE.MeshStandardMaterial({ color, roughness: 0.55 }));
  m.userData.curve = curve; return m;
}

/** Construye todo el robot. Devuelve {group, wheelR, wheelL, parts, anchors, wires, update(sim)} */
export function buildRobot(cfg) {
  const root = new THREE.Group();
  const H = cfg.chassisHeight, top = H + 0.35; // cota de la cara superior de la plataforma
  const parts = {};
  const place = (obj, x_sim, y_sim, y, rotY = 0) => { obj.position.set(x_sim, y, -y_sim); obj.rotation.y = rotY; root.add(obj); return obj; };

  // plataforma
  root.add(parts.platform = buildPlatform(cfg));

  // ruedas y motores (z = -y_sim: derecha = +z)
  const track = cfg.track;
  parts.wheelR = buildWheel(cfg); parts.wheelR.position.set(0, cfg.wheelRadius, track / 2); root.add(tag(parts.wheelR, 'wheelR'));
  parts.wheelL = buildWheel(cfg); parts.wheelL.position.set(0, cfg.wheelRadius, -track / 2); root.add(tag(parts.wheelL, 'wheelL'));
  const innerOff = track / 2 - cfg.wheelWidth / 2 - 1.45;
  parts.motorR = buildMotor(cfg, 'R'); parts.motorR.position.set(0.4, cfg.wheelRadius - 0.15, innerOff); root.add(parts.motorR);
  parts.motorL = buildMotor(cfg, 'L'); parts.motorL.position.set(0.4, cfg.wheelRadius - 0.15, -innerOff); parts.motorL.rotation.y = Math.PI; root.add(parts.motorL);
  parts.motorR.rotation.y = 0;
  // ejes (a la vista)
  for (const s of [1, -1]) { const ax = cyl(0.3, track, M.metal, 0, cfg.wheelRadius, 0); ax.rotation.x = Math.PI / 2; ax.visible = false; }

  // apoyo delantero (PROVISIONAL)
  if (cfg.casterEnabled) {
    const c = new THREE.Group();
    c.add(new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), M.metal));
    c.add(cyl(1.1, 1.0, M.black, 0, 1.4, 0));
    c.position.set(cfg.chassisCenterX + cfg.chassisLength / 2 - 3.6, 0.9, 0);
    c.add(cyl(0.3, H - 1.5, M.brass, 0, 1.9 + (H - 3.4) / 2, 0));
    root.add(tag(c, 'caster')); parts.caster = c;
  }

  // electrónica
  parts.arduino = buildArduino(); place(parts.arduino, -6.8, -1.2, top + 0.12, 0); root.add(parts.arduino);
  parts.l298n = buildL298N(); place(parts.l298n, -1.4, 2.6, top + 0.12, Math.PI / 2);
  parts.breadboard = buildBreadboard(); place(parts.breadboard, 4.6, -2.9, top + 0.42, 0.18);
  // separadores (fijaciones)
  const fix = new THREE.Group();
  for (const [x, y] of [[-9.3, -3.3], [-4.0, -3.7], [-9.3, 0.5], [-4.2, 0.5], [-3.2, 4.2], [0.4, 4.2], [-3.2, 1.0], [0.4, 1.0]]) {
    const s = cyl(0.28, 0.5, M.brass, x, top + 0.1, -y, 8); fix.add(s);
    fix.add(cyl(0.4, 0.15, M.metal, x, top + 0.4, -y, 8));
  }
  for (const s of [1, -1]) for (const dx of [-2.0, 2.4]) fix.add(cyl(0.26, 0.15, M.metal, dx, top + 0.04, s * (track / 2 - 1.6), 8));
  root.add(tag(fix, 'fixings'));

  // elementos de la foto sin identificar: módulo granate y conector blanco trasero
  const unk = new THREE.Group(); unk.add(box(3.6, 2.0, 3.4, M.maroon)); unk.add(box(2.0, 0.1, 1.2, new THREE.MeshStandardMaterial({ color: 0xc9a24b, roughness: 0.4 }), 0, 1.22, 0));
  place(unk, -7.2, 5.0, top + 1.2, 0.15); root.add(tag(unk, 'unknown')); parts.unknown = unk;
  const conn = new THREE.Group(); conn.add(box(1.8, 1.2, 2.2, M.white)); conn.add(cyl(0.3, 0.3, M.metal, 0.3, 0.7, 0.5, 8)); conn.add(cyl(0.3, 0.3, M.metal, 0.3, 0.7, -0.5, 8));
  place(conn, -10.0, 2.0, top + 0.6, 0); parts.powerConn = tag(conn, 'wiresPower'); root.add(conn);

  // sensores (según montaje)
  const mounts = sensorMounts(cfg);
  const hs = cfg['us.height'] - top;
  parts.sensorD = buildSensor('d', 'sensorD'); place(parts.sensorD, mounts.d.x, mounts.d.y, top + 2.4 + (hs - 2.4) * 0 , -mounts.d.ang);
  parts.sensorD.position.y = cfg['us.height'];
  parts.sensorI = buildSensor('i', 'sensorI'); place(parts.sensorI, mounts.i.x, mounts.i.y, cfg['us.height'], -mounts.i.ang);
  parts.sensorI.visible = !!cfg['us.leftEnabled'];
  parts.sensorD.children.forEach(ch => { if (ch.position.y < -1.8) ch.position.y = top - cfg['us.height'] + 0.2 - (-0.0); });
  parts.sensorI.children.forEach(ch => { if (ch.position.y < -1.8) ch.position.y = top - cfg['us.height'] + 0.2; });

  // --- cableado ---
  const wires = [];
  const V = (x_sim, y_sim, y) => new THREE.Vector3(x_sim, y, -y_sim);
  const wg = new THREE.Group();
  const add = (name, a, b, color, lift, r = 0.1, ctrl = []) => { const w = wire(a, b, COL[color] ?? color, lift, r, ctrl); w.userData.comp = 'wiresCtrl'; w.userData.wire = name; wg.add(w); wires.push({ name, color, mesh: w }); return w; };
  // cabecera del Arduino (lado digital, +z local → y_sim = -1.2-2.45)
  const ard = (i) => V(-6.8 - 2.2 + i * 0.5, -1.2 - 2.45, top + 1.1);
  // cabecera de control del L298N
  const l = (k) => V(-1.4 + 1.9 * 0 - 1.0, 2.6 - 0.8 + k * 0.3 + 0.0, top + 0.8);
  const ctl = [['ENA 10', 'orange', 6], ['IN1 9', 'green', 5], ['IN2 8', 'blue', 4], ['IN3 7', 'purple', 3], ['IN4 6', 'white', 2], ['ENB 5', 'grey', 1]];
  ctl.forEach(([n, c, pin], k) => add('L298N ' + n, ard(k + 2), V(-1.4 - 0.8 - 0.0, 2.6 - 0.75 + k * 0.3, top + 0.9), c, 2.0 + 0.5 * k, 0.1, [ard(k + 2).clone().add(new THREE.Vector3(0, 1.5 + 0.4 * k, 0))]));
  add('GND', V(-6.8 - 2.2, -1.2 + 2.45, top + 1.0), V(-1.4 + 0.9, 2.6 + 1.5, top + 0.9), 'black', 3.2);
  add('5V', V(-6.8 - 1.4, -1.2 + 2.45, top + 1.0), V(-1.4 + 1.0, 2.6 + 1.2, top + 0.9), 'red', 3.6);
  // sensores <-> protoboard
  const bb = (dx, dz) => V(4.6 + dx, -2.9 + dz, top + 1.0);
  const sD = V(mounts.d.x - 1.3, mounts.d.y, cfg['us.height'] - 1.3), sI = V(mounts.i.x - 1.3, mounts.i.y, cfg['us.height'] - 1.3);
  const off = (v, dz) => v.clone().add(new THREE.Vector3(0, 0, dz));
  add('VCC sensor d', off(sD, 0.9), bb(-2.4, -1.0), 'red', 1.6); add('GND sensor d', off(sD, 0.3), bb(-2.0, -1.0), 'black', 1.4);
  add('TRIG sensor d (28)', off(sD, -0.3), bb(-1.6, -1.0), 'yellow', 1.6); add('ECHO sensor d (26)', off(sD, -0.9), bb(-1.2, -1.0), 'green', 1.8);
  if (cfg['us.leftEnabled']) {
    add('VCC sensor i', off(sI, 0.9), bb(-2.4, 1.2), 'red', 2.2); add('GND sensor i', off(sI, 0.3), bb(-2.0, 1.2), 'black', 2.0);
    add('TRIG sensor i (24)', off(sI, -0.3), bb(-1.6, 1.2), 'orange', 2.2); add('ECHO sensor i (22)', off(sI, -0.9), bb(-1.2, 1.2), 'blue', 2.4);
  }
  // protoboard -> Arduino (alimentación y señales)
  add('5V → protoboard', V(-6.8 - 1.4, -1.2 + 2.45, top + 1.0), bb(2.4, 1.6), 'red', 4.0, 0.1);
  add('GND → protoboard', V(-6.8 - 2.2, -1.2 + 2.45, top + 1.0), bb(2.8, 1.8), 'black', 4.2, 0.1);
  add('TRIG/ECHO → Arduino', ard(9), bb(2.0, 1.0), 'yellow', 3.4); add('TRIG/ECHO → Arduino', ard(10), bb(1.6, 1.0), 'green', 3.0);
  add('TRIG/ECHO → Arduino', ard(11), bb(1.2, 1.0), 'orange', 3.6); add('TRIG/ECHO → Arduino', ard(12), bb(0.8, 1.0), 'blue', 3.2);
  root.add(wg);
  parts.wiresCtrl = wg;

  // potencia
  const pg = new THREE.Group();
  const pw = (a, b, c, lift, r = 0.14) => { const w = wire(a, b, COL[c], lift, r); w.userData.comp = 'wiresPower'; pg.add(w); return w; };
  pw(V(-10.0, 2.0, top + 0.8), V(-1.4 + 1.5, 2.6 + 2.0, top + 0.9), 'red', 1.2); pw(V(-10.0, 1.4, top + 0.8), V(-1.4 + 1.0, 2.6 + 2.2, top + 0.9), 'black', 1.4);
  pw(V(-10.0, 2.6, top + 0.8), V(-6.8 - 3.2, -1.2 + 1.55, top + 0.9), 'black', 1.6, 0.2); // cable con jack hacia la placa
  // motores -> bornes del L298N (rojo/negro)
  pw(V(-1.0, 2.6 + 2.2, top + 0.9), V(0.4 - 6.3, -(-innerOff) - 0.0, cfg.wheelRadius), 'red', 2.2, 0.1);
  pw(V(-1.4, 2.6 + 2.0, top + 0.9), V(0.4 - 6.0, innerOff * 1, cfg.wheelRadius + 0.4), 'black', 2.4, 0.1);
  root.add(pg); parts.wiresPower = pg;
  tag(pg, 'wiresPower');
  wg.traverse(o => { o.userData.comp = 'wiresCtrl'; });

  // anclajes para etiquetas (posiciones locales)
  const anchors = {
    platform: V(cfg.chassisCenterX - 8.5, -6.2, H + 0.4), wheelR: V(0, -(-track / 2) * 0 - 0, 0).set(0, cfg.wheelRadius * 2 + 0.5, track / 2),
    wheelL: new THREE.Vector3(0, cfg.wheelRadius * 2 + 0.5, -track / 2), motorR: new THREE.Vector3(0.4, cfg.wheelRadius + 1.4, innerOff), motorL: new THREE.Vector3(0.4, cfg.wheelRadius + 1.4, -innerOff),
    sensorD: new THREE.Vector3(mounts.d.x, cfg['us.height'] + 2.2, -mounts.d.y), sensorI: new THREE.Vector3(mounts.i.x, cfg['us.height'] + 2.2, -mounts.i.y),
    arduino: V(-6.8, -1.2, top + 2.0), l298n: V(-1.4, 2.6, top + 2.8), breadboard: V(4.6, -2.9, top + 1.6), unknown: V(-7.2, 5.0, top + 3.0),
    wiresPower: V(-10.0, 2.0, top + 2.0), caster: new THREE.Vector3(cfg.chassisCenterX + cfg.chassisLength / 2 - 3.6, 2.2, 0),
  };
  if (!cfg.casterEnabled) delete anchors.caster;
  if (!cfg['us.leftEnabled']) delete anchors.sensorI;

  root.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  return { group: root, parts, anchors, wires, cfg };
}

/** Aplica el estado de la planta al modelo: posición, orientación y giro de ruedas. */
export function poseRobot(model, plant) {
  const g = model.group, p = plant.pose;
  g.position.set(p.x, 0, -p.y); g.rotation.y = p.th;
  model.parts.wheelR.rotation.z = -plant.motors.R.ang;
  model.parts.wheelL.rotation.z = -plant.motors.L.ang;
}
