// 🧪 Experimentell: "Wer war's?" in 3D aus der Ego-Sicht, dunkel, mit Taschenlampe.
// Baut die 3D-Welt aus denselben Kartendaten (Waende, Glas, Moebel als Kaesten mit den Fotos von oben).
import * as THREE from "three";
import { avatarImg } from "./chars.js";
import { WALL, GLASS, loadMapAssets } from "./maps.js";
import { bloodOn, poolCanvas } from "./blood.js";

const EYE = 1.62, WALL_H = 2.9;
let R = null; // Zustand

const HEIGHTS = { grill: 0.95, fryer: 1.0, prep: 0.95, steel: 0.95, sink: 0.92, fridge: 1.1, toaster: 1.2, icemachine: 1.5, drinks: 1.4, coffee: 1.4, vitrine: 1.3, bin3: 0.9,
  table: 0.76, table2: 0.76, booth: 1.1, sofa: 0.85, plant: 1.3, playpit: 0.6, kiosk: 1.6, counter: 1.05, desk: 0.76, safe: 1.0, locker: 1.9, toilet: 0.5, shelf: 1.9,
  boxes: 1.2, coldroom: 2.4, register: 1.1, friesout: 1.0, pump: 1.8, air: 1.2, vacuum: 1.3, brush: 2.4, pricesign: 3.5, panel: 1.4, bakery: 1.1, pfand: 1.8, pallet: 1.0,
  bin: 0.9, tirerack: 1.6, diag: 1.3, oil: 1.0, keybox: 1.6, hedge: 1.2, lift: 0.3, car: 1.45, monitor: 1.2, pillar: 4.5, washbay: 2.6, slide: 1.2, flag: 5 };
const SIDE = { car: "#999", hedge: "#3f7a30", plant: "#3f7a30", shelf: "#6b5238", counter: "#b2321f", booth: "#8a2a22", sofa: "#5a5e66", coldroom: "#c9d2da", locker: "#6f7f92" };

export function init(S, canvas) {
  if (R && R.canvas === canvas && R.mapId === S.map.id) return;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#020308");
  scene.fog = new THREE.FogExp2("#020308", 0.07);
  const cam = new THREE.PerspectiveCamera(72, 1, 0.08, 80);
  const amb = new THREE.HemisphereLight("#8fa6c8", "#1a1410", 0.3); scene.add(amb);
  const lamp = new THREE.SpotLight("#fff3dc", 34, 17, 0.52, 0.45, 1.6); // Taschenlampe
  lamp.position.set(0, 0, 0); cam.add(lamp); cam.add(lamp.target); lamp.target.position.set(0, -0.15, -1);
  const glow = new THREE.PointLight("#ffd9a8", 1.4, 3.2, 2); cam.add(glow); // etwas Streulicht um einen herum
  scene.add(cam);
  R = { S, canvas, renderer, scene, cam, lamp, glow, amb, mapId: S.map.id, yaw: 0, pitch: 0, sprites: new Map(), mats: new Map(), doorMeshes: [], moverMeshes: [], t: 0 };
  build(S);
  // Umschauen: auf der rechten Bildschirmhaelfte wischen (nicht auf Knoepfen)
  const game = document.querySelector("#s-game");
  let lid = null, lx = 0, ly = 0;
  game.addEventListener("pointerdown", (e) => { if (!R || lid !== null || e.clientX < innerWidth * 0.45 || e.target.closest("button,#tlist,#acts,#sabMenu")) return; lid = e.pointerId; lx = e.clientX; ly = e.clientY; });
  game.addEventListener("pointermove", (e) => { if (e.pointerId !== lid) return; R.yaw += (e.clientX - lx) * 0.0055; R.pitch = Math.max(-0.7, Math.min(0.6, R.pitch - (e.clientY - ly) * 0.004)); lx = e.clientX; ly = e.clientY; });
  const up = (e) => { if (e.pointerId === lid) lid = null; };
  game.addEventListener("pointerup", up); game.addEventListener("pointercancel", up);
  addEventListener("keydown", (e) => { if (e.code === "KeyJ") R.yaw -= 0.15; if (e.code === "KeyL") R.yaw += 0.15; });
}

function build(S) {
  const M = S.map, scene = R.scene;
  // Boden = die gerenderte Karte (Texturen + Moebelfotos liegen als "Decals" darunter)
  const ftex = new THREE.CanvasTexture(S.mapImg); ftex.colorSpace = THREE.SRGBColorSpace; ftex.anisotropy = 4;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(M.W, M.H), new THREE.MeshLambertMaterial({ map: ftex }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(M.W / 2, 0, M.H / 2); scene.add(floor);
  // Waende + Glas als Instanzen
  let nW = 0, nG = 0; for (let i = 0; i < M.cells.length; i++) { if (M.cells[i] === WALL) nW++; else if (M.cells[i] === GLASS) nG++; }
  const box = new THREE.BoxGeometry(1, 1, 1);
  const wallMat = new THREE.MeshLambertMaterial({ color: "#cfc8ba" });
  loadMapAssets("assets/").then(A => { if (A.floor.wall) { const t = new THREE.Texture(A.floor.wall); t.needsUpdate = true; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; wallMat.map = t; wallMat.needsUpdate = true; } R.A = A; addProps(S, A); });
  const walls = new THREE.InstancedMesh(box, wallMat, Math.max(1, nW));
  const glass = new THREE.InstancedMesh(box, new THREE.MeshPhysicalMaterial({ color: "#9fd2ea", transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0 }), Math.max(1, nG));
  const m4 = new THREE.Matrix4(); let iw = 0, ig = 0;
  for (let y = 0; y < M.H; y++) for (let x = 0; x < M.W; x++) {
    const c = M.cells[y * M.W + x];
    if (c === WALL) { m4.makeScale(1, WALL_H, 1).setPosition(x + 0.5, WALL_H / 2, y + 0.5); walls.setMatrixAt(iw++, m4); }
    else if (c === GLASS) { m4.makeScale(1, WALL_H, 1).setPosition(x + 0.5, WALL_H / 2, y + 0.5); glass.setMatrixAt(ig++, m4); }
  }
  walls.count = iw; glass.count = ig; scene.add(walls, glass);
  // Decken ueber den Innenraeumen
  const ceil = new THREE.MeshLambertMaterial({ color: "#3a3d44", side: THREE.DoubleSide });
  for (const r of M.def.rooms) { if (r.out) continue; const c = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.h), ceil); c.rotation.x = Math.PI / 2; c.position.set(r.x + r.w / 2, WALL_H, r.y + r.h / 2); scene.add(c); }
  // Tueren (fuer die Tuer-Sabotage)
  for (const d of M.doors) { const m = new THREE.Mesh(box, new THREE.MeshLambertMaterial({ color: "#5a6270" })); m.scale.set(d.w, WALL_H * 0.85, d.h); m.position.set(d.x + d.w / 2, WALL_H * 0.425, d.y + d.h / 2); m.visible = false; scene.add(m); R.doorMeshes[d.id] = m; }
}
function addProps(S, A) {
  const M = S.map;
  for (const p of M.props) {
    const h = HEIGHTS[p.k] ?? 1, b = p.hit || { x: p.x, y: p.y, w: p.w, h: p.h };
    if (h < 0.05) continue;
    const name = p.k === "car" ? null : null;
    const side = new THREE.MeshLambertMaterial({ color: p.color || SIDE[p.k] || "#7d8590" });
    const top = side.clone();
    const geo = new THREE.BoxGeometry(b.w, h, b.h);
    const mesh = new THREE.Mesh(geo, [side, side, top, side, side, side]);
    mesh.position.set(b.x + b.w / 2, h / 2, b.y + b.h / 2);
    R.scene.add(mesh);
    // Oberseite mit dem Foto aus der Draufsicht (aus der gerenderten Karte ausgeschnitten)
    const cv = document.createElement("canvas"), k = S.MS; cv.width = Math.max(4, Math.round(b.w * k)); cv.height = Math.max(4, Math.round(b.h * k));
    cv.getContext("2d").drawImage(S.mapImg, b.x * k, b.y * k, b.w * k, b.h * k, 0, 0, cv.width, cv.height);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; top.map = t; top.color.set("#ffffff"); top.needsUpdate = true;
  }
}
function spriteFor(id, av) {
  let s = R.sprites.get(id);
  if (!s) {
    const im = avatarImg(av);
    const tex = new THREE.Texture(im); tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true; tex.repeat.set(1 / 8, 1);
    const mat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide });
    const hm = av === "giovanni" ? 0.95 : 1.72, size = hm * 256 / 232;
    const geo = new THREE.PlaneGeometry(size, size); geo.translate(0, size * (0.5 - 8 / 256), 0);
    const mesh = new THREE.Mesh(geo, mat);
    // Namensschild
    const nc = document.createElement("canvas"); nc.width = 256; nc.height = 48;
    const ntex = new THREE.CanvasTexture(nc); ntex.colorSpace = THREE.SRGBColorSpace;
    const name = new THREE.Sprite(new THREE.SpriteMaterial({ map: ntex, transparent: true, depthTest: true }));
    name.scale.set(1.2, 0.22, 1); name.position.y = size * 0.98; mesh.add(name);
    s = { mesh, tex, mat, ntex, nc, label: "", hm };
    R.scene.add(mesh); R.sprites.set(id, s);
    if (!im.complete) im.addEventListener("load", () => { tex.needsUpdate = true; }, { once: true });
  }
  return s;
}
function setLabel(s, text, col) {
  if (s.label === text + col) return; s.label = text + col;
  const g = s.nc.getContext("2d"); g.clearRect(0, 0, 256, 48); g.font = "900 30px Nunito, Arial"; g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 7; g.strokeStyle = "rgba(0,0,0,.8)"; g.strokeText(text, 128, 26); g.fillStyle = col; g.fillText(text, 128, 26); s.ntex.needsUpdate = true;
}

// Joystick relativ zur Blickrichtung
export function steer(vx, vy) {
  if (!R) return [vx, vy];
  const f = -vy, s = vx, c = Math.cos(R.yaw), sn = Math.sin(R.yaw);
  return [c * f - sn * s, sn * f + c * s];
}

export function frame(dt, t) {
  if (!R) return;
  const S = R.S, cv = R.canvas, W = innerWidth, H = innerHeight;
  if (cv.width !== Math.round(W * R.renderer.getPixelRatio())) { R.renderer.setSize(W, H, false); R.cam.aspect = W / H; R.cam.updateProjectionMatrix(); }
  // Kamera = Augen
  const bob = S.mv ? Math.sin(S.walk * 9) * 0.035 : 0;
  R.cam.position.set(S.x, S.alive ? EYE + bob : EYE + 0.5, S.y);
  R.cam.rotation.set(0, 0, 0, "YXZ"); R.cam.rotation.y = -R.yaw - Math.PI / 2; R.cam.rotation.x = R.pitch;
  S.f = Math.cos(R.yaw) >= 0 ? 1 : -1;
  // Licht: Stromausfall flackert, Geister sehen mehr
  const out = S.sab && S.sab.k === "lights" && S.role !== "mole";
  R.lamp.intensity = out ? 10 + (Math.random() < 0.06 ? -8 : 0) : 34;
  R.lamp.distance = out ? 7 : 17;
  R.amb.intensity = !S.alive ? 0.9 : S.role === "mole" ? 0.4 : 0.3;
  R.scene.fog.density = !S.alive ? 0.02 : out ? 0.2 : S.role === "mole" ? 0.065 : 0.09;
  // Tueren
  for (const d of S.map.doors) { const m = R.doorMeshes[d.id]; if (m) m.visible = (S.map.closed || []).includes(d.id); }
  // Figuren als Aufsteller (drehen sich zur Kamera)
  const seen = new Set();
  for (const it of window.__sceneList ? window.__sceneList(t) : []) {
    if (it.me) continue;
    const s = spriteFor(it.id + (it.body ? "_b" : ""), it.av); seen.add(it.id + (it.body ? "_b" : ""));
    const fr = it.body ? 7 : it.busy ? 6 : it.mv ? Math.floor(it.walk / 0.33) % 4 : 4;
    s.tex.offset.set(fr / 8, 0);
    s.mesh.position.set(it.x, 0.01, it.y);
    if (it.body) { s.mesh.rotation.set(-Math.PI / 2, 0, 0); s.mesh.position.y = 0.05; }
    else { const a = Math.atan2(R.cam.position.x - it.x, R.cam.position.z - it.y); s.mesh.rotation.set(0, a, 0); }
    // Seitenansicht: Blickrichtung der Figur relativ zur Kamera
    const toCam = Math.atan2(R.cam.position.z - it.y, R.cam.position.x - it.x), walkDir = it.f > 0 ? 0 : Math.PI;
    s.mesh.scale.x = Math.sin(toCam - walkDir + Math.PI / 2) >= 0 ? 1 : -1;
    s.mat.opacity = it.ghost ? 0.45 : it.hid ? 0.5 : 1; s.mat.transparent = true;
    s.mesh.children[0].visible = !it.body;
    setLabel(s, it.name || "", it.mate ? "#ff6a5a" : "#ffffff");
    s.mesh.visible = true;
  }
  for (const [k, s] of R.sprites) if (!seen.has(k)) s.mesh.visible = false;
  // Blutpfuetzen unter Leichen
  R.pools ||= new Map();
  const gore = bloodOn(S.set), pseen = new Set();
  if (gore) for (const b of S.bodies) {
    let m = R.pools.get(b.id);
    if (!m) { const tex = new THREE.CanvasTexture(poolCanvas(b.id)); tex.colorSpace = THREE.SRGBColorSpace; m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.65), new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; R.scene.add(m); R.pools.set(b.id, m); }
    const k = Math.min(1, 0.25 + (b.age || 0) / 3); m.scale.set(k, k, 1); m.position.set(b.x, 0.02, b.y + 0.1); m.visible = true; pseen.add(b.id);
  }
  for (const [id, m] of R.pools) if (!pseen.has(id)) m.visible = false;
  // Fahrzeuge / Kunden als einfache Koerper
  const movers = S.map.movers || [];
  let mi = 0;
  const mesh = () => { let m = R.moverMeshes[mi]; if (!m) { m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: "#d9dde2" })); R.scene.add(m); R.moverMeshes[mi] = m; } mi++; m.visible = true; return m; };
  for (const v of movers) {
    if (!v.on) continue;
    if (v.k === "crowd") for (const q of v.people) { const m = mesh(); m.scale.set(0.5, 1.7, 0.4); m.position.set(q.x, 0.85, q.y); m.material.color.set("#4a5a7a"); }
    else { const m = mesh(); m.scale.set(v.w, v.k === "truck" ? 3 : 1.45, v.h); m.position.set(v.x, (v.k === "truck" ? 3 : 1.45) / 2, v.y); m.rotation.y = -v.a; m.material.color.set(v.k === "truck" ? "#e9ecef" : "#c9ced6"); }
  }
  for (let i = mi; i < R.moverMeshes.length; i++) R.moverMeshes[i].visible = false;
  R.renderer.render(R.scene, R.cam);
}
