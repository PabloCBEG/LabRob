// Escena 3D: laboratorio virtual (suelo cuadriculado, paredes, obstáculos, zonas), robot, haces de los sensores,
// cámaras, inspección de componentes, edición de obstáculos y modos de visualización.
import * as THREE from 'three';
import { OrbitControls } from '../../vendor/OrbitControls.js';
import { buildRobot, poseRobot } from './robot3d.js';
import { sensorMounts } from '../sim/config.js';
import { RAYS } from '../sim/Ultrasonic.js';
import { COMPONENTS } from './components.js';

const W3 = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
const STATUS_COLOR = { ok: 0x35d07f, sin_eco: 0x7b8aa0, incidencia: 0xf39c12, cerca: 0xe74c3c };

export class Scene3D {
  constructor(container, sim, { onSelectComponent = () => {}, onSelectObstacle = () => {} } = {}) {
    this.sim = sim; this.container = container;
    this.onSelectComponent = onSelectComponent; this.onSelectObstacle = onSelectObstacle;
    this.mode = 'realista'; this.showLabels = false; this.showBeams = true; this.showTrail = true; this.editMode = false; this.follow = false; this.showAxes = false;
    this.selectedComp = null; this.selectedObstacle = null;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1b2430);
    this.scene.fog = new THREE.Fog(0x1b2430, 600, 1800);
    this.camera = new THREE.PerspectiveCamera(42, 1, 1, 4000);
    this.camera.position.set(-70, 60, 90);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 4, 0); this.controls.enableDamping = true; this.controls.dampingFactor = 0.12;
    this.controls.minDistance = 12; this.controls.maxDistance = 1500; this.controls.maxPolarAngle = Math.PI * 0.499;

    const hemi = new THREE.HemisphereLight(0xdfe8f5, 0x445066, 1.5); this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(120, 260, 90); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -350; sc.right = 350; sc.top = 350; sc.bottom = -350; sc.near = 10; sc.far = 800;
    this.scene.add(sun); this.sun = sun;

    // suelo + rejilla (10 cm) + rejilla mayor (100 cm)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.02; floor.receiveShadow = true; this.scene.add(floor); this.floor = floor;
    const g1 = new THREE.GridHelper(1500, 150, 0x7f8a9a, 0x8993a3); g1.position.y = 0.01; g1.material.transparent = true; g1.material.opacity = 0.55; this.scene.add(g1);
    const g2 = new THREE.GridHelper(1500, 15, 0x4c5666, 0x4c5666); g2.position.y = 0.02; this.scene.add(g2);
    this.axes = new THREE.AxesHelper(30); this.axes.position.y = 0.2; this.axes.visible = false; this.scene.add(this.axes);

    this.worldGroup = new THREE.Group(); this.scene.add(this.worldGroup);
    this.beamGroup = new THREE.Group(); this.scene.add(this.beamGroup);
    this.trailGeo = new THREE.BufferGeometry(); this.trailPts = []; this.trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4001 * 3), 3)); this.trailGeo.setDrawRange(0, 0);
    this.trail = new THREE.Line(this.trailGeo, new THREE.LineBasicMaterial({ color: 0x4fc3f7, transparent: true, opacity: 0.85 })); this.trail.frustumCulled = false; this.scene.add(this.trail);
    this.arrows = new THREE.Group(); this.scene.add(this.arrows);
    this.labelLayer = document.createElement('div'); this.labelLayer.className = 'label-layer'; container.appendChild(this.labelLayer);
    this.labels = new Map();
    this.hud = document.createElement('div'); this.hud.className = 'tech-hud'; this.hud.hidden = true; container.appendChild(this.hud);

    this.raycaster = new THREE.Raycaster();
    // Herramienta de medición (dos clics en el suelo) e indicador de colisión
    this.measureMode = false; this.measurePts = [];
    this.measureLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffd54a, depthTest: false }));
    this.measureLine.renderOrder = 10; this.measureLine.visible = false; this.measureLine.frustumCulled = false; this.scene.add(this.measureLine);
    this.measureTag = document.createElement('div'); this.measureTag.className = 'measure-tag'; this.measureTag.hidden = true; this.container.appendChild(this.measureTag);
    this.hitRing = new THREE.Mesh(new THREE.RingGeometry(14, 16, 48), new THREE.MeshBasicMaterial({ color: 0xff3b30, side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthTest: false }));
    this.hitRing.rotation.x = -Math.PI / 2; this.hitRing.position.y = 0.3; this.hitRing.renderOrder = 9; this.hitRing.visible = false; this.scene.add(this.hitRing);
    this._worldVersion = -1; this.obstacleMeshes = new Map(); this.zoneLabels = [];
    this.rebuildRobot();
    this._bindPointer();
    new ResizeObserver(() => this.resize()).observe(container); this.resize();
    this._clock = performance.now();
    this._loop = this._loop.bind(this); this._raf = requestAnimationFrame(this._loop);
  }

  /* ------------------------------------------------------------ robot */
  rebuildRobot() {
    if (this.model) { this.scene.remove(this.model.group); this.model.group.traverse(o => { o.geometry?.dispose?.(); }); }
    for (const l of this.labels.values()) l.remove(); this.labels.clear();
    this.arrows.clear();
    this.model = buildRobot(this.sim.cfg);
    this.scene.add(this.model.group);
    poseRobot(this.model, this.sim.plant);
    // cajas de resalte para el modo didáctico (en coordenadas locales del robot, con el robot en el origen)
    this.model.group.position.set(0, 0, 0); this.model.group.rotation.set(0, 0, 0); this.model.group.updateMatrixWorld(true);
    this.highlight = new THREE.Group(); this.model.group.add(this.highlight);
    const col = { motorR: 0xffd54f, motorL: 0xffd54f, sensorD: 0x4fc3f7, sensorI: 0x4fc3f7, l298n: 0xff8a65, arduino: 0x81c784, wheelR: 0xffd54f, wheelL: 0xffd54f, breadboard: 0xba68c8, unknown: 0x90a4ae };
    this.hlBoxes = {};
    for (const [id, c] of Object.entries(col)) {
      const obj = this.model.parts[id]; if (!obj || obj.visible === false) continue;
      const b = new THREE.Box3().setFromObject(obj); if (b.isEmpty()) continue;
      const bg = new THREE.BoxGeometry(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(bg), new THREE.LineBasicMaterial({ color: c })); e.position.copy(b.getCenter(new THREE.Vector3()));
      e.visible = false; this.highlight.add(e); this.hlBoxes[id] = e;
    }
    // etiquetas
    for (const [id, pos] of Object.entries(this.model.anchors)) {
      const el = document.createElement('div'); el.className = 'tag3d'; el.textContent = COMPONENTS[id]?.short || id;
      el.dataset.comp = id; el.addEventListener('click', () => this.selectComponent(id)); this.labelLayer.appendChild(el); this.labels.set(id, el);
    }
    // flechas de velocidad (modo técnico)
    this.wheelArrows = {};
    for (const s of ['R', 'L']) { const a = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 10, s === 'R' ? 0xff7043 : 0x66bb6a, 3, 2); a.visible = false; this.arrows.add(a); this.wheelArrows[s] = a; }
    this.velArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 10, 0xfff176, 3, 2); this.velArrow.visible = false; this.arrows.add(this.velArrow);
    this._buildBeams();
    this.applyMode(); this.selectComponent(this.selectedComp, true);
  }

  _buildBeams() {
    this.beamGroup.clear(); this.beams = {};
    for (const key of ['d', 'i']) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((RAYS + 1) * 3), 3));
      const idx = []; for (let i = 0; i < RAYS - 1; i++) idx.push(0, i + 1, i + 2); geo.setIndex(idx);
      const fan = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x35d07f, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0x35d07f })); line.frustumCulled = false;
      const hit = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff5252 }));
      const meas = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.35, 24), new THREE.MeshBasicMaterial({ color: 0xffeb3b, transparent: true, opacity: 0.85 }));
      fan.frustumCulled = false;
      const grp = new THREE.Group(); grp.add(fan, line, hit, meas); this.beamGroup.add(grp);
      this.beams[key] = { grp, fan, line, hit, meas };
    }
  }
  _updateBeams() {
    const sim = this.sim, cfg = sim.cfg;
    this.beamGroup.visible = this.showBeams;
    if (!this.showBeams) return;
    for (const key of ['d', 'i']) {
      const b = this.beams[key];
      const on = key === 'd' || cfg['us.leftEnabled'];
      b.grp.visible = on; if (!on) continue;
      const m = sim.hal.peek(key);
      const h = cfg['us.height'];
      const pos = b.fan.geometry.attributes.position;
      const o = m.origin; const o3 = W3(o.x, o.y, h);
      pos.setXYZ(0, o3.x, o3.y, o3.z);
      m.rays.forEach((r, i) => { const L = r.dist != null ? r.dist : Math.min(cfg['us.maxRange'], 120); const e = W3(o.x + Math.cos(r.ang) * L, o.y + Math.sin(r.ang) * L, h); pos.setXYZ(i + 1, e.x, e.y, e.z); });
      pos.needsUpdate = true;
      const c = STATUS_COLOR[m.status] ?? 0x7b8aa0;
      b.fan.material.color.setHex(c); b.line.material.color.setHex(c);
      const center = m.rays[(RAYS - 1) >> 1];
      const Lc = m.hit ? Math.hypot(m.hit.x - o.x, m.hit.y - o.y) : Math.min(cfg['us.maxRange'], 120);
      const lp = b.line.geometry.attributes.position; const a3 = W3(o.x, o.y, h), e3 = W3(o.x + Math.cos(o.ang) * Lc, o.y + Math.sin(o.ang) * Lc, h);
      lp.setXYZ(0, a3.x, a3.y, a3.z); lp.setXYZ(1, e3.x, e3.y, e3.z); lp.needsUpdate = true;
      b.hit.visible = !!m.hit && m.status === 'ok'; if (m.hit) b.hit.position.copy(W3(m.hit.x, m.hit.y, h));
      // distancia medida (con ruido) del último disparo del programa
      const last = sim.hal.sensors[key].last;
      if (last && last.status === 'ok' && (this.mode !== 'realista')) {
        const d = last.measDist; const p = W3(o.x + Math.cos(o.ang) * d, o.y + Math.sin(o.ang) * d, h);
        b.meas.visible = true; b.meas.position.copy(p); b.meas.rotation.y = -o.ang;
        b.meas.rotation.z = Math.PI / 2; b.meas.rotation.x = 0;
      } else b.meas.visible = false;
      b.fan.material.opacity = this.mode === 'realista' ? 0.12 : 0.24;
    }
  }

  /* ------------------------------------------------------------ mundo */
  _rebuildWorld() {
    const w = this.sim.world;
    this.worldGroup.clear(); this.obstacleMeshes.clear();
    for (const l of this.zoneLabels) l.remove(); this.zoneLabels = [];
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xdfe5ec, roughness: 0.8 });
    for (const o of w.obstacles) {
      let m;
      const color = o.color ?? 0xc8d0da;
      const mat = o.kind === 'wall' ? wallMat : new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
      if (o.kind === 'cyl') m = new THREE.Mesh(new THREE.CylinderGeometry(o.r, o.r, o.h, 28), mat);
      else m = new THREE.Mesh(new THREE.BoxGeometry(o.w, o.h, o.d), mat);
      m.castShadow = true; m.receiveShadow = true; m.userData.obstacle = o.id; m.userData.baseColor = mat.color.getHex();
      m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0x59657a })));
      this.worldGroup.add(m); this.obstacleMeshes.set(o.id, m);
    }
    for (const z of w.zones) {
      const c = z.type === 'goal' ? 0x2ecc71 : 0x3498db;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(z.w, z.d), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.35 }));
      m.rotation.x = -Math.PI / 2; m.position.copy(W3(z.x, z.y, 0.05)); this.worldGroup.add(m);
      const b = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(z.w, z.d)), new THREE.LineBasicMaterial({ color: c })); b.rotation.x = -Math.PI / 2; b.position.copy(W3(z.x, z.y, 0.06)); this.worldGroup.add(b);
      const el = document.createElement('div'); el.className = 'zone-label ' + z.type; el.textContent = z.label || z.type; this.labelLayer.appendChild(el); this.zoneLabels.push(el); el._pos = W3(z.x, z.y, 6);
    }
    for (const ln of w.lines) {
      const pts = ln.pts.map(([x, y]) => W3(x, y, 0.08));
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 1.2, 4, false), new THREE.MeshBasicMaterial({ color: ln.color ?? 0xf4d03f })); tube.scale.y = 0.15; tube.position.y = 0.05; this.worldGroup.add(tube);
    }
    this._worldVersion = w.version; this._applySelectionVisual();
  }
  _syncObstacles() {
    const w = this.sim.world;
    if (w.version !== this._worldVersion) this._rebuildWorld();
    for (const o of w.obstacles) {
      const m = this.obstacleMeshes.get(o.id); if (!m) continue;
      m.position.set(o.x, o.h / 2, -o.y); m.rotation.y = o.rot * Math.PI / 180;
    }
  }
  _applySelectionVisual() {
    for (const [id, m] of this.obstacleMeshes) m.material.emissive?.setHex(id === this.selectedObstacle ? 0x3d5afe : 0x000000);
  }

  /* ------------------------------------------------------------ modos / vistas */
  setMode(mode) { this.mode = mode; this.applyMode(); }
  applyMode() {
    const m = this.mode;
    for (const e of Object.values(this.hlBoxes || {})) e.visible = (m === 'didactico');
    this.axes.visible = m === 'didactico' || this.showAxes;
    this.showLabelsEff = this.showLabels || m !== 'realista';
    this.hud.hidden = m !== 'tecnico';
    for (const a of Object.values(this.wheelArrows || {})) a.visible = m === 'tecnico';
    if (this.velArrow) this.velArrow.visible = m === 'tecnico';
    // el cableado: en modo técnico se resalta con transparencia en la plataforma
    if (this.model) this.model.parts.platform.material = this.model.parts.platform.material; // (materiales compartidos)
    for (const [id, el] of this.labels) el.classList.toggle('tech', m === 'tecnico');
  }
  setLabels(v) { this.showLabels = v; this.applyMode(); }
  setBeams(v) { this.showBeams = v; }
  setTrail(v) { this.showTrail = v; this.trail.visible = v; }
  clearTrail() { this.trailPts = []; this.trailGeo.setDrawRange(0, 0); }
  _flushTrail() { const a = this.trailGeo.attributes.position; this.trailPts.forEach((v, i) => a.setXYZ(i, v.x, v.y, v.z)); a.needsUpdate = true; this.trailGeo.setDrawRange(0, this.trailPts.length); }

  /** vista: 'orbital' | 'superior' | 'lateral' | 'frontal' | 'trasera' */
  setView(v) {
    const p = this.sim.plant.pose; const th = p.th;
    const t = new THREE.Vector3(p.x, 4, -p.y);
    const dir = (ang, dist, h) => new THREE.Vector3(p.x + Math.cos(th + ang) * dist, h, -(p.y + Math.sin(th + ang) * dist));
    let pos;
    if (v === 'superior') { pos = new THREE.Vector3(p.x, 70, -p.y); pos.add(new THREE.Vector3(Math.sin(th) * 0.01, 0, Math.cos(th) * 0.01)); this.camera.up.set(Math.cos(th), 0, -Math.sin(th)); }
    else { this.camera.up.set(0, 1, 0); }
    if (v === 'lateral') pos = dir(-Math.PI / 2, 55, 10);
    if (v === 'frontal') pos = dir(0, 55, 12);
    if (v === 'trasera') pos = dir(Math.PI, 55, 12);
    if (v === 'orbital') pos = dir(Math.PI + 0.6, 60, 38);
    this.controls.target.copy(t); this.camera.position.copy(pos); this.controls.update();
    if (v === 'superior') { this.camera.up.set(0, 1, 0); } // OrbitControls vuelve a su up
    this.view = v;
  }
  setFollow(v) { this.follow = v; }
  frameWorld() {
    const b = this.sim.world.bounds; const r = Math.max(b.w, b.d) * 0.75 + 60;
    this.controls.target.set(0, 0, 0); this.camera.position.set(-r * 0.5, r * 0.7, r * 0.9); this.controls.update();
  }

  /* ------------------------------------------------------------ selección / edición */
  selectComponent(id, silent = false) {
    this.selectedComp = id;
    if (this._selBox) { this.model.group.remove(this._selBox); this._selBox = null; }
    if (id && this.model.parts[id]) {
      const obj = this.model.parts[id];
      const b = new THREE.Box3().setFromObject(obj, true);
      // calculado con el robot en cualquier pose: convertir a local
      const inv = new THREE.Matrix4().copy(this.model.group.matrixWorld).invert();
      b.applyMatrix4(inv);
      const bg = new THREE.BoxGeometry(b.max.x - b.min.x + 0.6, b.max.y - b.min.y + 0.6, b.max.z - b.min.z + 0.6);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(bg), new THREE.LineBasicMaterial({ color: 0xffeb3b })); e.position.copy(b.getCenter(new THREE.Vector3()));
      this.model.group.add(e); this._selBox = e;
    }
    for (const [k, el] of this.labels) el.classList.toggle('sel', k === id);
    if (!silent) this.onSelectComponent(id);
  }
  selectObstacle(id, silent = false) { this.selectedObstacle = id; this._applySelectionVisual(); if (!silent) this.onSelectObstacle(id); }
  setMeasureMode(v) {
    this.measureMode = v; this.measurePts = []; this.measureLine.visible = false; this.measureTag.hidden = true;
    this.renderer.domElement.style.cursor = v ? 'crosshair' : (this.editMode ? 'crosshair' : '');
  }
  _measureClick(ev) {
    const p = this._floorPoint(ev); if (!p) return;
    if (this.measurePts.length >= 2) this.measurePts = [];
    this.measurePts.push(p.clone().setY(0.4));
    if (this.measurePts.length === 2) {
      const [a, b] = this.measurePts; this.measureLine.geometry.setFromPoints([a, b]); this.measureLine.visible = true;
    } else this.measureLine.visible = false;
  }
  /** Distancia (cm) y ángulo (°, 0 = +x del mundo) entre los dos puntos medidos, o null. */
  get measurement() {
    if (this.measurePts.length < 2) return null;
    const [a, b] = this.measurePts, dx = b.x - a.x, dy = -(b.z - a.z);
    return { dist: Math.hypot(dx, dy), ang: Math.atan2(dy, dx) * 180 / Math.PI, dx, dy };
  }
  setEditMode(v) { this.editMode = v; this.renderer.domElement.style.cursor = v ? 'crosshair' : ''; }

  _ndc(ev) { const r = this.renderer.domElement.getBoundingClientRect(); return new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1); }
  _floorPoint(ev) {
    this.raycaster.setFromCamera(this._ndc(ev), this.camera);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); const p = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(pl, p) ? p : null;
  }
  _bindPointer() {
    const el = this.renderer.domElement; let down = null;
    el.addEventListener('pointerdown', ev => {
      down = { x: ev.clientX, y: ev.clientY, t: performance.now() };
      if (!this.editMode) return;
      this.raycaster.setFromCamera(this._ndc(ev), this.camera);
      const hits = this.raycaster.intersectObjects([...this.obstacleMeshes.values()], false);
      const h = hits.find(x => x.object.userData.obstacle);
      if (h) {
        const o = this.sim.world.get(h.object.userData.obstacle);
        if (o && !(o.fixed && o.kind === 'wall' && false)) {
          this.selectObstacle(o.id);
          const fp = this._floorPoint(ev);
          this.drag = { id: o.id, dx: fp ? o.x - fp.x : 0, dy: fp ? o.y + fp.z : 0 };
          this.controls.enabled = false; el.setPointerCapture(ev.pointerId);
        }
      } else { this.selectObstacle(null); }
    });
    el.addEventListener('pointermove', ev => {
      if (!this.drag) return;
      const fp = this._floorPoint(ev); if (!fp) return;
      let x = fp.x + this.drag.dx, y = -fp.z + this.drag.dy;
      if (ev.shiftKey) { x = Math.round(x / 10) * 10; y = Math.round(y / 10) * 10; }
      this.sim.world.move(this.drag.id, x, y); this.onSelectObstacle(this.drag.id);
    });
    const end = ev => { if (this.drag) { this.drag = null; this.controls.enabled = true; try { el.releasePointerCapture(ev.pointerId); } catch (e) { /* */ } } };
    el.addEventListener('pointerup', ev => {
      end(ev);
      if (down && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) < 5) { if (this.measureMode) this._measureClick(ev); else if (!this.editMode) this._pickRobot(ev); }
    });
    el.addEventListener('pointercancel', end);
  }
  _pickRobot(ev) {
    this.raycaster.setFromCamera(this._ndc(ev), this.camera);
    const meshes = []; this.model.group.traverse(o => { if (o.isMesh && o.userData.comp) meshes.push(o); });
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length) this.selectComponent(hits[0].object.userData.comp); else this.selectComponent(null);
  }
  /** Punto del suelo en el centro de la pantalla (para colocar nuevos obstáculos) */
  centerFloorPoint() { return this._floorPoint({ clientX: this.renderer.domElement.getBoundingClientRect().left + this.renderer.domElement.clientWidth / 2, clientY: this.renderer.domElement.getBoundingClientRect().top + this.renderer.domElement.clientHeight / 2 }) || new THREE.Vector3(); }

  /* ------------------------------------------------------------ bucle */
  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h, false); this.renderer.domElement.style.width = '100%'; this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  _loop() {
    this._raf = requestAnimationFrame(this._loop);
    const now = performance.now(); const dt = Math.min(0.1, (now - this._clock) / 1000); this._clock = now;
    this.onFrame?.(dt);
    this.render();
  }
  render() {
    const sim = this.sim, p = sim.plant;
    this._syncObstacles();
    poseRobot(this.model, p);
    this.model.group.updateMatrixWorld(true);
    this._updateBeams();
    this.hitRing.visible = !!p.collided; if (p.collided) this.hitRing.position.set(p.pose.x, 0.3, -p.pose.y);
    const m = this.measurement;
    if (m) {
      const a = this.measurePts[0], b = this.measurePts[1], mid = a.clone().add(b).multiplyScalar(0.5).setY(3).project(this.camera);
      const r = this.renderer.domElement.getBoundingClientRect();
      this.measureTag.hidden = mid.z > 1; this.measureTag.style.left = ((mid.x + 1) / 2 * r.width) + 'px'; this.measureTag.style.top = ((1 - mid.y) / 2 * r.height) + 'px';
      this.measureTag.textContent = `${m.dist.toFixed(1)} cm · ${m.ang.toFixed(0)}°`;
    } else this.measureTag.hidden = true;
    if (this.follow) {
      const t = new THREE.Vector3(p.pose.x, 4, -p.pose.y); const d = t.clone().sub(this.controls.target);
      this.controls.target.add(d); this.camera.position.add(d);
    }
    // rastro
    if (this.showTrail) {
      const last = this.trailPts[this.trailPts.length - 1];
      if (!last || Math.hypot(last.x - p.pose.x, last.z + p.pose.y) > 0.8) {
        this.trailPts.push(new THREE.Vector3(p.pose.x, 0.15, -p.pose.y)); if (this.trailPts.length > 4000) this.trailPts.shift();
        this._flushTrail();
      }
      if (sim.timeS < 0.05 && this.trailPts.length > 2) this.clearTrail();
    }
    // flechas (técnico)
    if (this.mode === 'tecnico') {
      const c = Math.cos(p.pose.th), s = Math.sin(p.pose.th), cfg = sim.cfg;
      for (const side of ['R', 'L']) {
        const m = p.motors[side]; const lat = (side === 'R' ? -1 : 1) * cfg.track / 2; // y_sim
        const x = p.pose.x - lat * s, y = p.pose.y + lat * c;
        const v = m.w * cfg.wheelRadius; const a = this.wheelArrows[side];
        a.position.copy(W3(x, y, cfg.wheelRadius * 2 + 3)); const dir = W3(c * Math.sign(v || 1), s * Math.sign(v || 1), 0); dir.y = 0; a.setDirection(dir.normalize());
        a.setLength(Math.max(0.1, Math.min(40, Math.abs(v) * 0.5)), 3, 2);
      }
      this.velArrow.position.copy(W3(p.pose.x, p.pose.y, cfg.chassisHeight + 10)); const vd = W3(c * Math.sign(p.v || 1), s * Math.sign(p.v || 1), 0); vd.y = 0; this.velArrow.setDirection(vd.normalize());
      this.velArrow.setLength(Math.max(0.1, Math.min(60, Math.abs(p.v) * 0.8)), 4, 2.5);
      this._updateHud();
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this._placeLabels();
  }
  _updateHud() {
    const p = this.sim.plant, s = this.sim; const g = s.runner?.globals?.() || {};
    const num = v => (typeof v === 'number' ? (Number.isInteger(v) ? v : v.toFixed(2)) : v);
    const lines = [`t = ${s.timeS.toFixed(2)} s`, `v = ${p.v.toFixed(1)} cm/s · ω = ${(p.omega * 57.2958).toFixed(1)} °/s`, `ωD = ${p.motors.R.rpm.toFixed(0)} rpm · ωI = ${p.motors.L.rpm.toFixed(0)} rpm`];
    for (const k of ['d', 'i']) { const l = s.hal.sensors[k].last; lines.push(`US ${k === 'd' ? 'dcho' : 'izdo'}: ${l ? (l.status === 'ok' ? l.measDist.toFixed(1) + ' cm' : l.status) : '—'}`); }
    for (const [k, v] of Object.entries(g)) if (/^(setpoint|input|error|output1?2?|senal|phi|distancia[di]|modo)$/.test(k)) lines.push(`${k} = ${num(v)}`);
    this.hud.innerHTML = lines.map(l => `<div>${l}</div>`).join('');
  }
  _placeLabels() {
    const w = this.container.clientWidth, h = this.container.clientHeight; const v = new THREE.Vector3();
    const show = this.showLabelsEff;
    for (const [id, el] of this.labels) {
      const a = this.model.anchors[id]; if (!a || !show) { el.style.display = 'none'; continue; }
      v.copy(a); this.model.group.localToWorld(v); v.project(this.camera);
      if (v.z > 1 || v.z < -1) { el.style.display = 'none'; continue; }
      el.style.display = ''; el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%,-100%)`;
    }
    for (const el of this.zoneLabels) {
      v.copy(el._pos).project(this.camera);
      if (v.z > 1) { el.style.display = 'none'; continue; }
      el.style.display = ''; el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%,-100%)`;
    }
  }
  dispose() { cancelAnimationFrame(this._raf); this.renderer.dispose(); }
}
