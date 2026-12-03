// DS-Kart nur mit Handys: Touch-Steuerung direkt auf dem Handy + "Spiegel" des Rennens auf den Mitspieler-Handys.
// Das Lobby-Handy rechnet das Rennen (KI, Items, Treffer). Jedes Mitspieler-Handy zeigt das Rennen selbst an,
// faehrt sein eigenes Kart lokal (sofortige Lenkung) und meldet die Lage 20x pro Sekunde.
import { ITEMS } from "./items.js";
import { makeBox, makeBottle, makePack, makeKasten, makeAmt } from "./items.js";

// ---------------- Touch-Steuerung
export function createTouchUI() {
  const T = window.__touch = { steer: 0, at: {} };
  const css = document.createElement("style");
  css.textContent = `
  #touch{position:fixed;inset:0;z-index:60;pointer-events:none;display:none;touch-action:none;-webkit-user-select:none;user-select:none}
  #touch.on{display:block}
  #touch .zone{position:absolute;left:0;bottom:0;width:46%;height:72%;pointer-events:auto}
  #touch .knob{position:absolute;width:74px;height:74px;margin:-37px;border-radius:50%;background:rgba(255,255,255,.35);border:3px solid rgba(255,255,255,.8);pointer-events:none}
  #touch .track{position:absolute;height:12px;margin-top:-6px;border-radius:6px;background:rgba(255,255,255,.18);pointer-events:none}
  #touch .btns{position:absolute;right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));display:grid;grid-template-columns:auto auto;gap:10px;pointer-events:auto}
  #touch button{width:78px;height:78px;border-radius:50%;border:3px solid rgba(255,255,255,.8);color:#fff;font:900 13px Arial,sans-serif;box-shadow:0 4px 0 rgba(0,0,0,.4);touch-action:none}
  #touch button.down{transform:translateY(3px);box-shadow:none;filter:brightness(1.25)}
  #touch .gas{background:#2e8b57;width:96px;height:96px;grid-row:span 2;align-self:center}
  #touch .drift{background:#d4a017}#touch .item{background:#c4302b}#touch .brake{background:#4a5470}
  #touch .top{position:absolute;top:max(8px,env(safe-area-inset-top));right:12px;display:flex;gap:8px;pointer-events:auto}
  #touch .top button{width:46px;height:46px;font-size:20px;background:rgba(10,16,34,.7)}
  #touch .menu{position:absolute;left:0;right:0;bottom:max(14px,env(safe-area-inset-bottom));display:none;justify-content:center;gap:12px;pointer-events:auto}
  #touch.menu .menu{display:flex}#touch.menu .zone,#touch.menu .btns{display:none}
  #touch .menu button{width:64px;height:64px;background:rgba(43,58,92,.9);font-size:22px}
  @media (max-width:700px), (pointer:coarse) and (max-height:540px){
    #touch .menu{gap:4px;padding:0 4px}
    #touch .menu button{width:clamp(34px,calc((100vw - 32px)/7),56px);height:48px;font-size:16px}
    #touch.menu .top{display:none}
  }
  #touch .menu .ok{background:#2e8b57}`;
  document.head.append(css);
  const el = document.createElement("div"); el.id = "touch";
  el.innerHTML = `<div class="zone"><div class="track"></div><div class="knob"></div></div>
    <div class="btns"><button class="drift" data-k="drift">DRIFT</button><button class="gas" data-k="gas">GAS</button><button class="item" data-k="item">ITEM</button><button class="brake" data-k="brake">BREMSE</button></div>
    <div class="top"><button data-k="cam">🎥</button><button data-k="start">⏸</button></div>
    <div class="menu"><button data-k="left">◀</button><button data-k="up">▲</button><button data-k="down">▼</button><button data-k="right">▶</button><button class="ok" data-k="ok">OK</button><button data-k="cancel">✕</button><button data-k="start">▶︎Start</button></div>`;
  document.body.append(el);
  // Tasten (mehrere Finger gleichzeitig)
  const held = new Map();
  const set = (k, on) => { if (on && !T[k]) T.at[k] = performance.now(); T[k] = on; };
  el.querySelectorAll("[data-k]").forEach(b => {
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); held.set(e.pointerId, b); b.classList.add("down"); set(b.dataset.k, true); if (navigator.vibrate) navigator.vibrate(8); });
    const up = (e) => { if (held.get(e.pointerId) !== b) return; held.delete(e.pointerId); b.classList.remove("down"); set(b.dataset.k, false); };
    b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up);
  });
  // Lenken: Daumen links waagrecht ziehen (fester Mittelpunkt, kein wandernder Stick)
  const zone = el.querySelector(".zone"), knob = el.querySelector(".knob"), track = el.querySelector(".track");
  let sid = null, cx = 0, cy = 0;
  const place = () => { const r = zone.getBoundingClientRect(); cx = Math.min(140, r.width * 0.45); cy = r.height - Math.min(120, r.height * 0.4); knob.style.left = cx + "px"; knob.style.top = cy + "px"; track.style.left = (cx - 80) + "px"; track.style.width = "160px"; track.style.top = cy + "px"; };
  zone.addEventListener("pointerdown", (e) => { if (sid !== null) return; sid = e.pointerId; zone.setPointerCapture(sid); mv(e); e.preventDefault(); });
  const mv = (e) => { if (e.pointerId !== sid) return; const r = zone.getBoundingClientRect(); const dx = Math.max(-80, Math.min(80, e.clientX - r.left - cx)); knob.style.left = (cx + dx) + "px"; let v = dx / 80; v = Math.abs(v) < 0.08 ? 0 : v; T.steer = Math.sign(v) * Math.pow(Math.abs(v), 1.3); };
  zone.addEventListener("pointermove", mv);
  const end = (e) => { if (e.pointerId !== sid) return; sid = null; T.steer = 0; knob.style.left = cx + "px"; };
  zone.addEventListener("pointerup", end); zone.addEventListener("pointercancel", end);
  addEventListener("resize", place); place();
  document.addEventListener("gesturestart", e => e.preventDefault());
  document.addEventListener("dblclick", e => e.preventDefault(), { passive: false });
  return { el, show(mode) { el.classList.toggle("on", !!mode); el.classList.toggle("menu", mode === "menu"); place(); } };
}

// ---------------- Mitspieler-Handy: Spielstand vom Lobby-Handy uebernehmen
const STEP = 1 / 60;
export function mirrorInit(race, meIdx) {
  race.mirrorClient = { me: race.racers[meIdx], meIdx, snap: null, snapAt: 0, acc: 0, objs: new Map(), poseT: 0, beeped: 5 };
  // andere Handys/KI werden nur angezeigt
  for (const r of race.racers) if (r !== race.racers[meIdx]) { r.human = false; r.remote = true; }
  race.humans = [race.racers[meIdx]];
  race.cams = race.cams.slice(0, 1);
}
export function mirrorApply(race, m) {
  const C = race.mirrorClient; if (!C) return;
  C.snap = m; C.snapAt = performance.now();
  m.rs.forEach((a, i) => {
    const r = race.racers[i]; if (!r) return;
    const [x, y, z, h, sp, spinT, boostT, bk, invT, blindT, flashT, smokeT, item, itemCount, roulette, pfand, place, lap, total, fin, finT, dd, dl, resp, air, sv, cu, sq, lock, best] = a;
    if (r === C.me) {
      // eigenes Kart faehrt lokal - nur Treffer/Boosts/Items vom Lobby-Handy uebernehmen
      if (spinT > r.spinT + 0.1) r.spinT = spinT;
      if (boostT > r.boostT + 0.1) { r.boostT = boostT; r.boostKind = bk; }
      r.invT = Math.max(r.invT, invT); r.blindT = Math.max(r.blindT, blindT); r.flashT = Math.max(r.flashT, flashT); r.smokeT = Math.max(r.smokeT, smokeT);
      r.item = item || null; r.itemCount = itemCount; r.roulette = roulette; r.pfand = pfand; r.place = place; r.cu = cu; r.lockItem = lock;
      if (fin && !r.finished) { r.finished = true; r.finishTime = finT; }
      if (best >= 0) r.bestLap = best;
      if (Math.hypot(r.x - x, r.z - z) > 25) { r.x = x; r.y = y; r.z = z; } // grob daneben (z.B. nach Neuverbindung)
      return;
    }
    r.tx = x; r.ty = y; r.tz = z; r.th = h;
    if (r.rx === undefined || Math.hypot((r.x || 0) - x, (r.z || 0) - z) > 30) { r.x = x; r.y = y; r.z = z; r.heading = h; }
    r.speed = sp; r.spinT = spinT; r.boostT = boostT; r.boostKind = bk; r.invT = invT; r.blindT = blindT; r.flashT = flashT; r.smokeT = smokeT;
    r.item = item || null; r.itemCount = itemCount; r.roulette = roulette; r.pfand = pfand; r.place = place; r.lap = lap; r.total = total;
    r.finished = !!fin; r.finishTime = finT; r.drift = dd ? { dir: dd, charge: 0 } : null; r.driftLevel = dl; r.respawnT = resp; r.air = !!air; r.steerVis = sv; r.squash = sq;
    if (best >= 0) r.bestLap = best;
  });
  // Ereignisse (Geraeusche, Meldungen, Animationen)
  for (const [id, t, by, victim, item, lvl, impact, air] of m.ev || []) {
    const r = race.racers[id]; if (!r) continue;
    if (r === C.me && ["wall", "crash", "land", "spark", "trick", "splash", "finish"].includes(t)) continue; // die macht das eigene Kart schon selbst
    r.events.push({ t, by: by >= 0 ? race.racers[by] : null, victim: victim >= 0 ? race.racers[victim] : null, item: item || undefined, lvl, impact, air });
  }
  // Item-Kisten + Pfandflaschen
  race.items.boxes.forEach((b, i) => { const on = m.bx[i] === "1"; if (b.m.visible !== on) { b.m.visible = on; b.t = on ? 0 : 1; } });
  race.items.bottles.forEach((b, i) => { const on = m.bt[i] === "1"; b.m.visible = on; b.t = on ? 0 : 1; });
  // geworfene/liegende Items
  const seen = new Set();
  for (const [id, kind, x, y, z, ry] of m.o) {
    seen.add(id);
    let o = C.objs.get(id);
    if (!o) {
      const mk = kind === "pack" ? makePack() : kind === "kasten" ? makeKasten() : kind === "amt" ? makeAmt() : makeBottle("#1f4d2a", "#e88a1a");
      if (kind === "jaegi") mk.scale.setScalar(1.3);
      race.scene.add(mk); o = { m: mk, kind }; C.objs.set(id, o);
    }
    o.m.position.set(x, kind === "jaegi" ? y + 0.8 : y, z); o.m.rotation.y = ry;
    if (kind === "jaegi") o.m.rotation.x += 0.2;
  }
  for (const [id, o] of C.objs) if (!seen.has(id)) { race.scene.remove(o.m); C.objs.delete(id); }
}
// ersetzt Race.update auf dem Mitspieler-Handy
export function mirrorUpdate(race, dt, sendPose, readInput) {
  const C = race.mirrorClient;
  if (race.paused || race.ended) return;
  if (race.replay) { race.replay.update(dt); race.world.update(dt, race.time + 100); race.deco.update(dt, race.time + 100); if (race.replay.done) race.endNow(); return; }
  const sn = C.snap, me = C.me;
  if (sn) {
    race.countdown = sn.cd;
    const n = Math.ceil(sn.cd); if (!sn.st && n < C.beeped && n <= 3 && n >= 1) { C.beeped = n; race.sfx("beep"); }
    if (sn.st && !race.started) { race.started = true; race.sfx("go"); race.sfx("letsgo"); race.audio.voice(me.driver.id, "start"); }
    race.time = sn.time + (sn.st ? (performance.now() - C.snapAt) / 1000 : 0);
  }
  // eigenes Kart: feste 60 Hz wie auf dem PC
  C.acc = Math.min(C.acc + dt, 0.25);
  while (C.acc >= STEP) {
    const s = readInput();
    Object.assign(me.input, { steer: -s.steer, gas: s.gas, brake: s.brake, drift: s.drift, item: s.item, back: s.back });
    const prevTotal = me.total;
    me.step(STEP, race);
    if (!race.started) me.total = prevTotal;
    C.acc -= STEP;
  }
  // Rempler mit den anderen (nur das eigene Kart wird geschoben)
  for (const o of race.racers) {
    if (o === me || o.respawnT > 0 || Math.abs(o.y - me.y) > 1.5) continue;
    const dx = me.x - o.x, dz = me.z - o.z, d2 = dx * dx + dz * dz;
    if (d2 < 3.2 * 3.2 && d2 > 1e-6) { const d = Math.sqrt(d2), over = 3.2 - d, w = o.driver.stats.weight / (o.driver.stats.weight + me.driver.stats.weight); me.x += dx / d * over * w; me.z += dz / d * over * w; me.speed *= 0.985; }
  }
  // Andere: weich zur gemeldeten Lage
  const k = Math.min(1, dt * 14);
  for (const r of race.racers) {
    if (r === me || r.tx === undefined) continue;
    r.ox = r.x; r.oy = r.y; r.oz = r.z; r.oh = r.heading;
    r.x += (r.tx - r.x) * k; r.y += (r.ty - r.y) * k; r.z += (r.tz - r.z) * k;
    let dh = r.th - r.heading; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI; r.heading += dh * k;
    r.ox = r.x; r.oy = r.y; r.oz = r.z; r.oh = r.heading;
  }
  // Lage melden
  C.poseT -= dt;
  if (C.poseT <= 0) { C.poseT = 0.05; sendPose({ t: "kp", x: +me.x.toFixed(2), y: +me.y.toFixed(2), z: +me.z.toFixed(2), h: +me.heading.toFixed(3), sp: +me.speed.toFixed(2), tot: +me.total.toFixed(2), s: +me.s.toFixed(2), d: +me.d.toFixed(2), i: me.hint, air: me.air ? 1 : 0, dd: me.drift ? me.drift.dir : 0, dl: me.driftLevel || 0, sv: +(me.steerVis || 0).toFixed(2), gh: +(me.groundH || 0).toFixed(2) }); }
  // Kisten drehen sich, Effekte, Ereignisse, Aufnahme fuer das Best-of
  for (const b of race.items.boxes) if (b.m.visible) { b.m.rotation.y += dt * 1.4; b.m.position.y = b.y + 1.3 + Math.sin(race.time * 2 + b.ph) * 0.25; }
  for (const b of race.items.bottles) if (b.m.visible) b.m.rotation.y += dt * 3;
  if (race.started) { race.laps_(); }
  race.effects(dt);
  race.handleEvents();
  race.rec.tick(dt);
  race.world.update(dt, race.time + 100);
  race.deco.update(dt, race.time + 100);
  race.fx.update(dt);
  for (const r of race.racers) r.syncModel(dt, 1);
}
