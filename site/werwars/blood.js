// Blut: Lache unter Leichen, Spritzer bei der Kill-Szene, Flecken in 3D.
// Realistisch statt Comic: dunkel, duenn, matt, zieht in den Boden ein (multiply), Spritzer mit Schweif.
// Aus im Kindermodus (dskart_family) oder wenn in der Lobby "Blut: aus" gewaehlt wurde.
const FAMILY = (() => { try { return localStorage.getItem("dskart_family") === "1"; } catch (e) { return false; } })();
export const bloodOn = (set) => !FAMILY && (!set || set.blood !== false);
export function loadBlood() {} // (frueher: Codex-Bilder - die sahen zu sehr nach Marmelade aus)

function rnd(seed) { let s = (seed * 9301 + 49297) % 233280; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }
function hashStr(id) { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 100003; return h; }

// weicher, unregelmaessiger Umriss (Summe von Sinuswellen statt Zacken)
function blob(g, cx, cy, R, r, sx = 1, sy = 1, rot = 0) {
  const n = 40, ph = [r() * 6.28, r() * 6.28, r() * 6.28], am = [0.12 + r() * 0.1, 0.06 + r() * 0.06, 0.03 + r() * 0.03];
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    const k = 1 + am[0] * Math.sin(a * 2 + ph[0]) + am[1] * Math.sin(a * 5 + ph[1]) + am[2] * Math.sin(a * 9 + ph[2]);
    const x = Math.cos(a) * R * k * sx, y = Math.sin(a) * R * k * sy;
    pts.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]);
  }
  g.moveTo((pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2);
  for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
  g.closePath();
}
// einzelner Tropfen mit Schweif (Richtung a), wie beim Aufprall
function drop(g, x, y, s, a, tail) {
  g.beginPath(); g.ellipse(x, y, s * 1.15, s, a, 0, 7); g.fill();
  if (tail > 0) { g.beginPath(); g.moveTo(x + Math.cos(a + 1.57) * s * 0.7, y + Math.sin(a + 1.57) * s * 0.7); g.lineTo(x + Math.cos(a) * (s + tail), y + Math.sin(a) * (s + tail)); g.lineTo(x + Math.cos(a - 1.57) * s * 0.7, y + Math.sin(a - 1.57) * s * 0.7); g.closePath(); g.fill(); }
}

function paintPool(g, S, r) {
  const cx = S / 2, cy = S / 2, R = S * 0.2, flow = r() * 6.28;
  // Maske: Hauptlache + ein paar Auslaeufer in eine Richtung (Blut laeuft)
  const m = document.createElement("canvas"); m.width = m.height = S; const mg = m.getContext("2d");
  mg.fillStyle = "#000"; mg.beginPath(); blob(mg, cx, cy, R, r, 1.25, 0.9, flow); mg.fill();
  const lobes = 2 + ((r() * 3) | 0);
  for (let i = 0; i < lobes; i++) { const a = flow + (r() - 0.5) * 1.3, d = R * (0.8 + r() * 0.6), rr = R * (0.28 + r() * 0.3); mg.beginPath(); blob(mg, cx + Math.cos(a) * d, cy + Math.sin(a) * d, rr, r, 1.4, 0.75, a); mg.fill(); }
  // Farbe: innen fast schwarzrot, Rand etwas heller und duenner
  g.drawImage(m, 0, 0);
  g.globalCompositeOperation = "source-in";
  const gr = g.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 2.1);
  gr.addColorStop(0, "rgba(52,2,4,.97)"); gr.addColorStop(0.45, "rgba(74,4,7,.93)"); gr.addColorStop(0.8, "rgba(98,8,11,.82)"); gr.addColorStop(1, "rgba(112,14,14,.7)");
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  // angetrockneter, dunklerer Rand
  g.globalCompositeOperation = "source-atop";
  g.save(); g.filter = `blur(${Math.max(1, S * 0.006)}px)`; g.globalAlpha = 0.55; g.strokeStyle = "#2a0103"; g.lineWidth = S * 0.012;
  g.beginPath(); blob(g, cx, cy, R, rnd(7), 1.25, 0.9, flow); g.stroke(); g.restore();
  // ganz leichter, matter Schimmer (kein Gelee-Glanz)
  const sh = g.createRadialGradient(cx - R * 0.3, cy - R * 0.35, 1, cx - R * 0.3, cy - R * 0.35, R * 0.7);
  sh.addColorStop(0, "rgba(255,220,220,.10)"); sh.addColorStop(1, "rgba(255,220,220,0)");
  g.fillStyle = sh; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = "source-over";
  // Spritzer drumherum: viele kleine Tropfen, manche mit Schweif nach aussen
  g.fillStyle = "rgba(78,4,7,.9)";
  for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = R * (1.3 + r() * 1.1), s = S * (0.002 + r() * r() * 0.012); drop(g, cx + Math.cos(a) * d * 1.2, cy + Math.sin(a) * d * 0.85, s, a, r() < 0.5 ? s * (1 + r() * 3) : 0); }
}
const cache = new Map();
// fertige Lache als Canvas (pro Leiche immer gleich)
export function poolCanvas(id, S = 256) {
  const key = "pool" + id + "|" + S;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement("canvas"); c.width = c.height = S;
  paintPool(c.getContext("2d"), S, rnd(hashStr(id)));
  cache.set(key, c);
  return c;
}
// Lache auf der Karte: zieht in den Boden ein (multiply), waechst in den ersten Sekunden
export function drawPool(g, id, X, Y, sc, age = 9) {
  const grow = Math.min(1, 0.3 + (age || 0) / 4), c = poolCanvas(id), s = sc * 3.6 * grow;
  g.save(); g.globalCompositeOperation = "multiply"; g.globalAlpha = 0.95;
  g.drawImage(c, X - s / 2, Y - s * 0.39 + sc * 0.1, s, s * 0.78);
  g.restore();
}
// Spritzer (Aufprall von vorne): feiner Nebel + Tropfen mit Schweif, sternfoermig nach aussen
export function splatCanvas(seed, S = 256) {
  const key = "splat" + seed + "|" + S;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d"), r = rnd(seed + 11);
  const cx = S / 2, cy = S / 2;
  g.fillStyle = "rgba(92,6,10,.85)";
  g.beginPath(); blob(g, cx, cy, S * 0.07, r, 1.1, 0.9, r() * 6); g.fill();
  for (let i = 0; i < 18; i++) { const a = r() * 6.28, d = S * (0.08 + r() * 0.32), s = S * (0.004 + r() * r() * 0.022); drop(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, s, a, s * (1.5 + r() * 5)); }
  g.fillStyle = "rgba(110,10,14,.6)";
  for (let i = 0; i < 70; i++) { const a = r() * 6.28, d = S * (0.05 + r() * 0.42), s = S * (0.0015 + r() * 0.004); g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, s, 0, 7); g.fill(); }
  cache.set(key, c);
  return c;
}
