// "Wer war's?" – Handy: eigener Bildschirm (Sichtradius), Steuerung, Aufgaben, Meeting.
// Kann auch selbst die Lobby aufmachen (dann laeuft engine.js hier drin, ganz ohne PC).
import { MAPS, buildMap, renderMap, moveCircle, visPoly, roomLabels, blocked, loadMapAssets, updateMovers, speedAt, SHUT } from "./maps.js";
import { AVATARS, loadAvatars, drawChar, bustCanvas, avatarOf, avatarImg } from "./chars.js";
import { GAMES, TASK_CSS, TIPS, taskBg, TASK_BG } from "./tasks.js";
import { bloodOn, loadBlood, drawPool, splatCanvas, poolCanvas } from "./blood.js";

const $ = (s) => document.querySelector(s);
const qs = new URLSearchParams(location.search);
const store = { get(k, d) { try { const v = localStorage.getItem("ww_" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem("ww_" + k, JSON.stringify(v)); } catch (e) {} } };
const SLOT = qs.get("slot") || ""; // Test: mehrere "Handys" im selben Browser
document.head.append(Object.assign(document.createElement("style"), { textContent: TASK_CSS }));
const RANGE = { use: 1.8, report: 2.3, kill: 1.6, bell: 2.0, hatch: 1.4, hide: 1.6, cams: 1.8 };
const RADIUS = 0.22; // Spieler-Kreis (Fuesse) - schmal genug fuer Tueren, ohne an Ecken zu haengen
const INTRO = 9;

// ---------------- Zustand
const S = {
  scr: "join", me: null, role: "team", mates: [], tasks: [], done: new Set(), players: [], alive: true,
  x: 0, y: 0, f: 1, mv: 0, walk: 0, busy: false, map: null, mapImg: null, MS: 40, set: {},
  others: new Map(), bodies: [], cd: 0, bar: 0, sab: null, sabCd: 0, doorCd: 0, bell: 1, bellCd: 0, ph: "play",
  meet: null, myVote: null, task: null, introEnd: 0, gt: 0, gtAt: 0, vent: -1, ventOpts: [], hide: -1, cams: false, cv: [], cl: 0,
  view: store.get("view", 17), faces: new Map(), fx: [],
};
window.__ww = S;
function show(id) { document.querySelectorAll(".scr").forEach(s => s.classList.toggle("on", s.id === "s-" + id)); S.scr = id; }
function ov(id, on) { $("#" + id).classList.toggle("on", on); }
function toast(t, ms = 1800) { const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove("on"), ms); }
function vib(ms) { if (navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} }
let ac = null;
function tone(f, d = 0.08, type = "sine", vol = 0.08, at = 0, slide = 0) { try { ac ||= new AudioContext(); if (ac.state === "suspended") ac.resume(); const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t + d); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d + 0.02); } catch (e) {} }

// ---------------- Browser-Zoom komplett verhindern (Doppeltippen, Pinch) - war beim Spielen staendig im Weg
document.addEventListener("gesturestart", e => e.preventDefault());
document.addEventListener("gesturechange", e => e.preventDefault());
document.addEventListener("dblclick", e => e.preventDefault(), { passive: false });
let lastTouchEnd = 0;
document.addEventListener("touchend", e => { const n = Date.now(); if (n - lastTouchEnd < 320 && !e.target.closest("input")) e.preventDefault(); lastTouchEnd = n; }, { passive: false });
document.addEventListener("touchmove", e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

// ---------------- Verbindung (normal: zum PC/Fernseher oder zum Lobby-Handy)
$("#code").value = (qs.get("r") || store.get("code", "")).toUpperCase();
$("#name").value = store.get("name" + SLOT, "");
let link = new PhoneLink({
  getCode: () => $("#code").value.trim().toUpperCase(),
  getName: () => store.get("name" + SLOT, "") || "Handy",
  tokenKey: "ww_token" + SLOT,
  page: "werwars",
  force: qs.get("via"),
  onStatus: (t, ok) => { $("#net").textContent = t; if (S.scr === "join") $("#jmsg").textContent = ok ? "" : t; },
  onMsg: (m) => onMsg(m),
});
function checkName() { const name = $("#name").value.trim().slice(0, 14); if (!name) { $("#jmsg").textContent = "Wie heißt du?"; return null; } store.set("name" + SLOT, name); return name; }
$("#joinBtn").onclick = () => {
  const code = $("#code").value.trim().toUpperCase();
  if (code.length !== 4) { $("#jmsg").textContent = "Der Code hat 4 Buchstaben."; return; }
  if (!checkName()) return;
  store.set("code", code); store.set("joinedAt" + SLOT, Date.now()); store.set("hostMode" + SLOT, false);
  $("#jmsg").textContent = "Verbinde…"; link.start(); tone(660); keepAwake();
};
if ($("#code").value && $("#code").value === store.get("code", "") && store.get("name" + SLOT, "") && !store.get("hostMode" + SLOT, false) && Date.now() - store.get("joinedAt" + SLOT, 0) < 3 * 3600e3) { $("#jmsg").textContent = "Verbinde wieder…"; link.start(); }

// ---------------- Lobby ohne PC: dieses Handy ist die Spielleitung
let HOST = null;
$("#hostBtn").onclick = async () => {
  const name = checkName(); if (!name) return;
  $("#jmsg").textContent = "Lobby wird aufgemacht…";
  const [{ Net }, { createEngine }] = await Promise.all([import("../js/net.js"), import("./engine.js")]);
  const net = new Net({ key: FROM_LOBBY ? "tt_code" : "ww_phonehost" + SLOT });
  const E = createEngine({ net, test: qs.has("test"), storeKey: "ww_phoneset", ui: {} });
  HOST = { net, E };
  net.on("ready", (code) => { $("#hcode").textContent = code; const url = net.joinUrl("handy.html"); try { const q = qrcode(0, "M"); q.addData(url); q.make(); $("#hqr").innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); } catch (e) {} });
  net.start();
  link = net.localLink(name, "host-" + (store.get("hostTok", "") || (store.set("hostTok", Math.random().toString(36).slice(2)), store.get("hostTok", ""))), (m) => onMsg(m));
  store.set("hostMode" + SLOT, true);
  $("#net").textContent = "Lobby-Handy";
  $("#homeL").style.display = ""; $("#oHome").style.display = "";
  keepAwake(); tone(660);
};

// aus der Timtendo-Lobby: Name kommt von dort, Lobby-Handy macht direkt auf
const FROM_LOBBY = qs.get("m") === "host";
if (FROM_LOBBY) {
  const tn = (() => { try { return JSON.parse(localStorage.getItem("tt_name" + SLOT)) || JSON.parse(localStorage.getItem("tt_name")) || ""; } catch (e) { return ""; } })();
  if (!$("#name").value && tn) $("#name").value = tn;
  setTimeout(() => $("#hostBtn").click(), 30);
}
// zurueck in die Timtendo-Lobby (Host nimmt alle mit)
function goHome() {
  const sl = SLOT ? "&slot=" + SLOT : "";
  store.set("joinedAt" + SLOT, 0);
  if (HOST) { HOST.net.broadcast({ t: "go", game: "lobby" }); setTimeout(() => { location.href = "../lobby.html?host=1" + sl; }, 300); }
  else location.href = "../lobby.html?r=" + $("#code").value.trim().toUpperCase() + sl;
}
let wake = null;
async function keepAwake() { if (wake || !navigator.wakeLock || document.visibilityState !== "visible") return; try { wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => { wake = null; }); } catch (e) {} }
document.addEventListener("visibilitychange", keepAwake); setInterval(keepAwake, 5000);

function onMsg(m) {
  switch (m.t) {
    case "lobby": renderLobby(m); break;
    case "spect": show("lobby"); $("#lmsg").textContent = m.text; break;
    case "start": startRound(m); break;
    case "st": snap(m); break;
    case "tp": S.x = m.x; S.y = m.y; if (m.reset) { S.vent = -1; S.hide = -1; closeCams(); ov("ovVent", false); ov("ovHide", false); } break;
    case "meet": meeting(m); break;
    case "resume": S.meet = null; ov("ovMeet", false); S.myVote = null; break;
    case "dead": died(m); break;
    case "killfx": playKill(m.k, m.v, false); break;
    case "over": over(m); break;
    case "vent": ventState(m); break;
    case "hide": hideState(m); break;
    case "face": S.faces.set(m.id, faceImg(m.img)); break;
    case "vpeers": window.__voice && window.__voice.peers(m.list); break;
    case "go": goGame(m.game, m.phone); break;
    case "toast": toast(m.text); break;
    case "rumble": vib(m.ms); break;
  }
}
// Timtendo: Konsole wechselt das Spiel -> Handy wechselt mit (gleicher Raum-Code)
function goGame(game, phone) { setTimeout(() => goGame2(game, phone), game === "lobby" ? 1600 : 900); }
function goGame2(game, phone) {
  const code = $("#code").value.trim().toUpperCase(), sl = SLOT ? "&slot=" + SLOT : "";
  if (HOST || !code) return;
  store.set("joinedAt" + SLOT, 0);
  if (game === "kart") location.href = phone ? "../kart.html?m=join&r=" + code + sl : "../pad.html?r=" + code;
  else if (game === "hub") location.href = "../hub.html?r=" + code;
  else if (game === "lobby") location.href = "../lobby.html?r=" + code + sl;
}

// ---------------- Lobby
function renderLobby(m) {
  show("lobby"); closeAllOv();
  S.set = m.set || {};
  $("#lmap").textContent = m.map;
  const box = $("#avs"); box.innerHTML = "";
  for (const a of AVATARS) {
    const b = document.createElement("button"); b.className = (m.av === a.id ? "mine " : "") + (m.taken.includes(a.id) ? "taken" : "");
    b.append(bustCanvas(a.id, 56)); b.append(document.createTextNode(a.name));
    b.onclick = () => { if (!m.taken.includes(a.id)) { link.send({ t: "av", av: a.id }); vib(10); } };
    box.append(b);
  }
  $("#lplayers").textContent = "Dabei: " + m.players.map(p => p.name).join(", ");
  $("#lstart").disabled = m.need > 0;
  $("#lstart").textContent = m.need > 0 ? `Noch ${m.need} Spieler…` : "▶ Runde starten";
  $("#hostBox").style.display = HOST ? "" : "none";
  if (HOST) renderHostOpts(m);
}
function renderHostOpts(m) {
  const E = HOST.E, SET = E.SET;
  const opt = (k, vals, label, f) => `<div class="hopt"><span>${label}</span>${vals.map(v => `<button class="${SET[k] === v ? "sel" : ""}" data-k="${k}" data-v="${v}">${f(v)}</button>`).join("")}</div>`;
  const yn = (v) => v ? "an" : "aus";
  $("#hopts").innerHTML =
    `<div class="hopt"><span>Karte</span>${MAPS.map((d, i) => `<button class="${SET.map === i ? "sel" : ""}" data-k="map" data-v="${i}">${d.name}</button>`).join("")}</div>` +
    opt("moles", [0, 1, 2], "Verräter", v => v || "Auto") + opt("tasks", [3, 5, 7], "Aufgaben", v => v) + opt("talk", [30, 45, 90], "Diskussion", v => v + " s") +
    opt("blood", [true, false], "🩸 Blut", yn) + opt("mode3d", [false, true], "🧪 3D", yn) + opt("facecam", [false, true], "🧪 Facecam", yn) + opt("voice", [false, true], "🧪 Sprachchat", yn);
}
$("#hopts").addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (!b || !HOST) return; const v = b.dataset.v; HOST.E.setSet(b.dataset.k, v === "true" ? true : v === "false" ? false : +v); vib(8); });
$("#lstart").onclick = () => link.send({ t: "start" });
function closeAllOv() { for (const id of ["ovRole", "ovTask", "ovMeet", "ovDead", "ovOver", "mapOv", "ovVent", "ovHide", "ovCams", "ovMenu", "ovKill"]) ov(id, false); closeTask(); }

// ---------------- Runde
async function startRound(m) {
  closeAllOv();
  S.me = m.me; S.role = m.role; S.mates = m.mates; S.tasks = m.tasks; S.done = new Set(m.done || []); S.players = m.players; S.alive = m.alive !== false; S.set = m.set || {};
  S.x = m.x; S.y = m.y; S.others.clear(); S.bodies = []; S.sab = null; S.meet = null; S.vent = -1; S.hide = -1; S.cams = false; S.fx = [];
  S.gt = m.gt || 0; S.gtAt = performance.now();
  const def = MAPS.find(d => d.id === m.map);
  if (!S.map || S.map.id !== def.id) { S.map = buildMap(def); S.mapImg = renderMap(S.map, S.MS, await loadMapAssets("assets/")); }
  S.map.movers = null;
  show("game"); renderTasks(); setupActs();
  $("#roleTag").textContent = S.role === "mole" ? "VERRÄTER" : "CREW";
  $("#roleTag").style.background = S.role === "mole" ? "var(--red)" : "var(--blue)";
  if (m.intro > 0) runIntro(m.intro);
  // Experimente
  if (S.set.mode3d) { try { const r3 = await import("./r3d.js"); S.r3d = r3; r3.init(S, $("#cv3d")); } catch (e) { console.warn("3D", e); S.r3d = null; } } else S.r3d = null;
  document.body.classList.toggle("mode3d", !!S.r3d);
  if (S.set.facecam && !window.__face) { try { const f = await import("./facecam.js"); window.__face = await f.startFacecam((img) => link.send({ t: "face", img })); } catch (e) { console.warn("Facecam", e); } }
  if (S.set.voice && !window.__voice) { try { const v = await import("./voice.js"); window.__voice = v.startVoice({ onId: (id) => link.send({ t: "vpeer", id }), me: S.me }); } catch (e) { console.warn("Voice", e); } }
  else if (window.__voice && window.__voice.id) link.send({ t: "vpeer", id: window.__voice.id });
}
const USE_IC = { "📹": "cams", "🔔": "bell", "🙈": "hide", "🔒": "door", "🚪": "door", "✋": "use" };
// Rollen-Countdown: 3-2-1, dann Rolle, dann "Los!"
function runIntro(left) {
  S.introEnd = performance.now() + left * 1000;
  ov("ovRole", true);
  const big = $("#roleBig"), sub = $("#roleSub"), mates = $("#roleMates");
  const step = () => {
    const rem = (S.introEnd - performance.now()) / 1000, el = INTRO - rem;
    if (rem <= 0) { ov("ovRole", false); return; }
    if (el < 3.2) {
      const n = 3 - Math.floor(el / 1.05);
      if (big.dataset.n !== String(n)) { big.dataset.n = n; big.textContent = n > 0 ? n : "…"; big.style.color = "#fff"; sub.textContent = "Die Rollen werden verteilt … schaut euch nicht aufs Handy! 🤫"; mates.innerHTML = ""; tone(330 + n * 60, 0.16, "triangle", 0.1); vib(30); }
    } else if (el < 7.6) {
      if (big.dataset.n !== "role") {
        big.dataset.n = "role";
        big.textContent = S.role === "mole" ? "VERRÄTER" : "CREW";
        $("#ovRole").classList.add(S.role === "mole" ? "mole" : "crew"); big.classList.remove("pop"); void big.offsetWidth; big.classList.add("pop");
        big.style.color = S.role === "mole" ? "var(--red)" : "var(--blue)";
        sub.textContent = S.role === "mole" ? "Kill heimlich die Crew, sabotiere, flieh durch die Schächte – und lüg beim Meeting. Deine Aufgaben sind nur Tarnung." : "Erledigt alle Aufgaben und findet heraus, wer der Verräter ist.";
        mates.innerHTML = "";
        if (S.role === "mole") for (const id of S.mates) { const p = S.players.find(q => q.id === id); if (p) { const d = document.createElement("div"); d.style.textAlign = "center"; d.append(bustCanvas(p.av, 48, { ring: "#ff4a3d" })); d.append(document.createTextNode(p.name)); mates.append(d); } }
        vib(S.role === "mole" ? [80, 40, 80, 40, 200] : [60, 60, 60]);
        if (S.role === "mole") { tone(110, 0.9, "sawtooth", 0.09); tone(116, 0.9, "sawtooth", 0.06); } else { tone(523, 0.2, "triangle", 0.1); tone(784, 0.35, "triangle", 0.1, 0.15); }
      }
    } else if (big.dataset.n !== "go") { big.dataset.n = "go"; big.textContent = "LOS!"; big.style.color = "#6aff7a"; sub.textContent = ""; tone(988, 0.25, "square", 0.06); }
    requestAnimationFrame(step);
  };
  $("#roleBig").dataset.n = ""; $("#ovRole").classList.remove("mole", "crew"); step();
}
function renderTasks() {
  const t = $("#tlist"), M = S.map; if (!M) return;
  const head = S.role === "mole" ? "Tarnung (nur so tun)" : S.alive ? "Aufgaben" : "Aufgaben (als Geist)";
  t.innerHTML = `<b>${head}</b>` + S.tasks.map(id => { const k = M.tasks.find(x => x.id === id); const r = k && M.roomAt(k.x, k.y); return `<div class="t ${S.done.has(id) ? "ok" : ""}">${k ? k.n : id}${r ? ` <i>· ${r.n}</i>` : ""}</div>`; }).join("");
  if (S.sab?.k === "lights") t.innerHTML += `<div class="t" style="color:var(--red)">⚡ Sicherungskasten reparieren!</div>`;
  if (S.sab?.k === "crit") t.innerHTML += `<div class="t" style="color:var(--red)">🔥 ${M.def.crit.fixN} halten! (${S.sab.t} s)</div>`;
}
$("#tlist").onclick = () => $("#tlist").classList.toggle("mini");

function snap(m) {
  const seen = new Set();
  for (const [id, x, y, f, mv, ghost, busy, pop, hid] of m.ps) {
    seen.add(id);
    let o = S.others.get(id);
    if (!o) { o = { id, rx: x, ry: y, walk: 0 }; S.others.set(id, o); }
    if (Math.hypot(o.rx - x, o.ry - y) > 6) { o.rx = x; o.ry = y; } // Teleport (Meeting/Schacht): nicht durch Waende gleiten
    o.x = x; o.y = y; o.f = f; o.mv = mv; o.ghost = !!ghost; o.busy = !!busy; o.hid = !!hid;
    if (pop && !o.popShown) { o.popShown = true; S.fx.push({ k: "pop", x, y, t: performance.now() }); } else if (!pop) o.popShown = false;
  }
  for (const [id] of S.others) if (!seen.has(id)) S.others.delete(id);
  const prevBodies = new Set(S.bodies.map(b => b.id));
  S.bodies = m.b.map(([id, x, y, age]) => ({ id, x, y, age }));
  for (const b of S.bodies) if (!prevBodies.has(b.id) && b.age < 2) S.fx.push({ k: "ko", x: b.x, y: b.y, t: performance.now() });
  S.cd = m.cd; S.bar = m.bar; S.sabCd = m.sabCd; S.doorCd = m.doorCd; S.bell = m.bell; S.bellCd = m.bellCd; S.ph = m.ph; S.cl = m.cl;
  S.gt = m.gt; S.gtAt = performance.now();
  if (S.map && JSON.stringify(m.dr) !== JSON.stringify(S.map.closed)) { if (m.dr.length > (S.map.closed || []).length) { tone(140, 0.25, "square", 0.08); vib(80); } S.map.setClosed(m.dr); }
  if (m.cv) S.cv = m.cv;
  if (m.vg && window.__voice) window.__voice.gains(m.vg);
  const sabChanged = JSON.stringify(m.sab) !== JSON.stringify(S.sab);
  if (sabChanged && m.sab && !S.sab) { vib([100, 60, 100]); tone(m.sab.k === "crit" ? 880 : 300, 0.4, "square", 0.08); }
  S.sab = m.sab;
  const d = new Set(m.done); if (d.size !== S.done.size || sabChanged) { S.done = d; renderTasks(); }
  if (!m.al && S.alive) S.alive = false;
  $("#bar i").style.width = (S.bar * 100) + "%";
  const al = $("#alert");
  if (S.sab?.k === "crit") { al.textContent = `🔥 ${S.map.def.crit.n} ${S.sab.t} s – ${S.map.def.crit.fixN} (${S.sab.a ? "✔" : "✗"} / ${S.sab.b ? "✔" : "✗"})`; al.classList.add("on"); }
  else if (S.sab?.k === "lights") { al.textContent = "💡 Stromausfall! Sicherungskasten reparieren"; al.classList.add("on"); }
  else al.classList.remove("on");
}
const gameTime = () => S.gt + (performance.now() - S.gtAt) / 1000;

// ---------------- Steuerung: fester Joystick (bewegt sich nicht mehr mit) + Tastatur
const zone = $("#stickzone"), base = $("#base"), knob = $("#knob");
let sid = null, bx = 0, by = 0, jx = 0, jy = 0;
const STICK_R = 62;
function placeStick() { const r = zone.getBoundingClientRect(); bx = Math.min(130, r.width * 0.45); by = r.height - Math.min(130, r.height * 0.42); base.style.left = knob.style.left = bx + "px"; base.style.top = knob.style.top = by + "px"; }
function stickMove(e) {
  const r = zone.getBoundingClientRect(); let dx = e.clientX - r.left - bx, dy = e.clientY - r.top - by; const d = Math.hypot(dx, dy);
  if (d > STICK_R) { dx *= STICK_R / d; dy *= STICK_R / d; }
  knob.style.left = (bx + dx) + "px"; knob.style.top = (by + dy) + "px";
  const m = Math.hypot(dx, dy) / STICK_R; jx = m < 0.15 ? 0 : dx / STICK_R; jy = m < 0.15 ? 0 : dy / STICK_R;
}
zone.addEventListener("pointerdown", (e) => { if (sid !== null) return; sid = e.pointerId; zone.setPointerCapture(e.pointerId); stickMove(e); e.preventDefault(); });
zone.addEventListener("pointermove", (e) => { if (e.pointerId === sid) stickMove(e); });
const stickUp = (e) => { if (e.pointerId !== sid) return; sid = null; jx = jy = 0; knob.style.left = bx + "px"; knob.style.top = by + "px"; };
zone.addEventListener("pointerup", stickUp); zone.addEventListener("pointercancel", stickUp);
addEventListener("resize", () => { if (sid === null) placeStick(); });
const keys = new Set();
addEventListener("keydown", (e) => { keys.add(e.code); if (e.code === "KeyE" || e.code === "Space") $("#bUse").click(); if (e.code === "KeyR") $("#bRep").click(); if (e.code === "KeyQ") $("#bKill").click(); if (e.code === "KeyV") $("#bHatch").click(); });
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => { keys.clear(); jx = jy = 0; });
// Zoom (nur das Spielbild, nicht der Browser)
function setView(v) { S.view = Math.max(11, Math.min(30, v)); store.set("view", S.view); }
$("#zIn").onclick = () => { setView(S.view - 2.5); vib(8); };
$("#zOut").onclick = () => { setView(S.view + 2.5); vib(8); };

// ---------------- Aktionen
let target = { use: null, rep: null, kill: null, hatch: null };
function setupActs() {
  const mole = S.role === "mole" && S.alive;
  for (const id of ["bKill", "bSab", "bHatch"]) $("#" + id).style.display = mole ? "" : "none";
}
function nearest(list, r) { let best = null, bd = r; for (const o of list) { const d = Math.hypot(o.x - S.x, o.y - S.y); if (d < bd) { bd = d; best = o; } } return best; }
function updateTargets() {
  const M = S.map; if (!M) return;
  const free = S.ph === "play" && !S.task && !S.meet && S.vent < 0 && S.hide < 0 && !S.cams;
  let use = null;
  if (S.sab?.k === "crit" && S.alive) for (const s of ["a", "b"]) { const sp = M.def.crit[s]; if (Math.hypot(sp.x - S.x, sp.y - S.y) < RANGE.use) use = { k: "hold", s, ic: "🧯", n: M.def.crit.fixN }; }
  if (!use && S.sab?.k === "lights") { const f = M.def.fuse; if (Math.hypot(f.x - S.x, f.y - S.y) < RANGE.use) use = { k: "fuse", ic: "⚡", n: "SICHERUNG" }; }
  if (!use && S.alive) { const b = M.def.bell; if (Math.hypot(b.x - S.x, b.y - S.y) < RANGE.bell) use = { k: "bell", ic: "🔔", n: S.bell > 0 ? "GLOCKE" : "LEER" }; }
  if (!use && S.alive && M.def.cams) { const c = M.def.cams.at; if (Math.hypot(c.x - S.x, c.y - S.y) < RANGE.cams) use = { k: "cams", ic: "📹", n: "KAMERAS" }; }
  if (!use) { const t = nearest(M.tasks.filter(t => S.tasks.includes(t.id) && !S.done.has(t.id)), RANGE.use); if (t) use = { k: "task", t, ic: "✋", n: "BENUTZEN" }; }
  if (!use && S.alive) { const h = nearest((M.def.hides || []).map((h, i) => ({ ...h, i })), RANGE.hide); if (h) use = { k: "hide", h, ic: "🙈", n: "VERSTECKEN" }; }
  target.use = free || (use && use.k === "hold") ? use : null;
  target.rep = free && S.alive ? nearest(S.bodies, RANGE.report) : null;
  target.kill = free && S.alive && S.role === "mole" ? nearest([...S.others.values()].filter(o => !o.ghost && !S.mates.includes(o.id)).map(o => ({ id: o.id, x: o.rx, y: o.ry })), RANGE.kill) : null;
  target.hatch = free && S.alive && S.role === "mole" ? M.def.hatches.map((h, i) => ({ ...h, i })).find(h => Math.hypot(h.x - S.x, h.y - S.y) < RANGE.hatch) : null;
  $("#bUse").disabled = !target.use || (target.use.k === "bell" && (S.bell <= 0 || S.bellCd > 0 || S.sab?.k === "crit"));
  { const ic = target.use ? target.use.ic : ""; const im = USE_IC[ic] || (ic ? null : "use"); const key = im || ic; if ($("#useIc").dataset.k !== key) { $("#useIc").dataset.k = key; $("#useIc").innerHTML = im ? `<img src="assets/ui/ic_${im}.webp" alt="">` : ic; } }
  $("#useTxt").textContent = target.use ? target.use.n : "BENUTZEN";
  $("#bRep").disabled = !target.rep;
  $("#bKill").disabled = !target.kill || S.cd > 0; $("#cdTxt").textContent = S.cd > 0 ? S.cd : "";
  $("#bSab").disabled = !free || !S.alive || (!!S.sab || S.sabCd > 0) && S.doorCd > 0;
  $("#bHatch").disabled = !target.hatch;
  $("#holdBtn").classList.toggle("on", !!(target.use && target.use.k === "hold"));
  if (!(target.use && target.use.k === "hold") && holding) { holding = false; $("#holdBtn").classList.remove("held"); }
}
$("#bUse").onclick = () => {
  const u = target.use; if (!u || $("#bUse").disabled) return;
  vib(15);
  if (u.k === "task") openTask(u.t);
  else if (u.k === "fuse") openTask({ id: "_fuse", n: "Sicherungen", g: "switches", p: {} });
  else if (u.k === "bell") link.send({ t: "bell" });
  else if (u.k === "hide") link.send({ t: "hide", a: "in", i: u.h.i });
  else if (u.k === "cams") openCams();
};
$("#bRep").onclick = () => { if (target.rep) { link.send({ t: "report", who: target.rep.id }); vib(40); } };
$("#bKill").onclick = () => { if (target.kill && S.cd <= 0) { link.send({ t: "kill", who: target.kill.id }); vib(60); } };
$("#bHatch").onclick = () => { if (target.hatch) { link.send({ t: "vent", a: "in", i: target.hatch.i }); vib(20); } };
$("#bSab").onclick = () => { renderSabMenu(); $("#sabMenu").classList.toggle("on"); };
function renderSabMenu() {
  const M = S.map, busy = !!S.sab || S.sabCd > 0;
  const rooms = [...new Set(M.doors.flatMap(d => d.rooms))].map(i => ({ i, n: M.def.rooms[i].n })).filter(r => !M.def.rooms[r.i].out);
  $("#sabMenu").innerHTML = `<button data-s="lights" ${busy ? "disabled" : ""}>💡 Licht aus</button><button data-s="crit" ${busy ? "disabled" : ""}>🔥 ${M.def.crit.n.replace("!", "")}</button>` +
    `<div class="sabT">🚪 Türen zu (10 s)${S.doorCd > 0 ? " – noch " + S.doorCd + " s" : ""}</div>` + rooms.map(r => `<button data-s="doors" data-r="${r.i}" ${S.doorCd > 0 ? "disabled" : ""}>${r.n}</button>`).join("");
}
$("#sabMenu").addEventListener("click", (e) => { const b = e.target.closest("[data-s]"); if (!b || b.disabled) return; link.send({ t: "sab", k: b.dataset.s, room: b.dataset.r }); $("#sabMenu").classList.remove("on"); vib(30); });
let holding = false;
const hb = $("#holdBtn");
hb.addEventListener("pointerdown", (e) => { e.preventDefault(); if (!target.use || target.use.k !== "hold") return; holding = true; hb.classList.add("held"); link.send({ t: "hold", s: target.use.s, on: true }); vib(20); });
const holdUp = () => { if (!holding) return; holding = false; hb.classList.remove("held"); if (target.use && target.use.k === "hold") link.send({ t: "hold", s: target.use.s, on: false }); };
hb.addEventListener("pointerup", holdUp); hb.addEventListener("pointercancel", holdUp); hb.addEventListener("pointerleave", holdUp);
setInterval(() => { if (holding && target.use?.k === "hold") link.send({ t: "hold", s: target.use.s, on: true }); }, 500);

// ---------------- Schacht: rein, zu verbundenen Schaechten krabbeln, raus (kein Sofort-Teleport mehr)
function ventState(m) {
  if (m.i < 0) { S.vent = -1; S.x = m.x; S.y = m.y; ov("ovVent", false); S.fx.push({ k: "pop", x: m.x, y: m.y, t: performance.now() }); tone(260, 0.12, "square", 0.05); return; }
  const was = S.vent; S.vent = m.i; S.x = m.x; S.y = m.y; S.ventOpts = m.opts;
  const h = S.map.def.hatches[m.i];
  $("#ventWhere").textContent = "Im Schacht: " + (h.n || "?");
  $("#ventOpts").innerHTML = m.opts.map(o => `<button data-to="${o.i}">➜ ${o.n}</button>`).join("");
  ov("ovVent", true); vib(20); tone(was < 0 ? 180 : 220, 0.18, "triangle", 0.07, 0, 0.6);
}
$("#ventOpts").addEventListener("click", (e) => { const b = e.target.closest("[data-to]"); if (b) link.send({ t: "vent", a: "go", to: +b.dataset.to }); });
$("#ventOut").onclick = () => link.send({ t: "vent", a: "out" });
// Verstecke
function hideState(m) {
  if (m.i < 0) { S.hide = -1; if (m.x) { S.x = m.x; S.y = m.y; } ov("ovHide", false); return; }
  S.hide = m.i; const h = S.map.def.hides[m.i]; S.x = h.x; S.y = h.y;
  $("#hideWhere").textContent = "🙈 Versteckt: " + h.n; $("#hideSub").textContent = "Wer direkt neben dir steht, sieht dich trotzdem.";
  ov("ovHide", true); vib(15);
}
$("#hideOut").onclick = () => link.send({ t: "hide", a: "out" });
// Kameras
let camRaf = 0;
function openCams() { S.cams = true; S.cv = []; link.send({ t: "cams", on: true }); ov("ovCams", true); drawCams(); }
function closeCams() { if (!S.cams) return; S.cams = false; link.send({ t: "cams", on: false }); ov("ovCams", false); cancelAnimationFrame(camRaf); }
$("#camsX").onclick = closeCams;
function drawShadow(g2, X, Y, sc, mv, t, n) {
  g2.save();
  g2.filter = `blur(${Math.max(1.5, sc * 0.07)}px)`;
  g2.fillStyle = "rgba(4,7,6,.88)";
  if (mv < 0) { // liegt am Boden
    if (bloodOn(S.set)) { g2.fillStyle = "rgba(70,6,8,.7)"; g2.beginPath(); g2.ellipse(X, Y, sc * 0.9, sc * 0.4, 0, 0, 7); g2.fill(); g2.fillStyle = "rgba(4,7,6,.88)"; }
    g2.beginPath(); g2.ellipse(X, Y - sc * 0.15, sc * 0.75, sc * 0.22, 0, 0, 7); g2.fill(); g2.beginPath(); g2.arc(X - sc * 0.85, Y - sc * 0.15, sc * 0.2, 0, 7); g2.fill();
  } else {
    const bob = mv ? Math.abs(Math.sin(t * 8 + n)) * sc * 0.07 : 0, sw = mv ? Math.sin(t * 8 + n) * sc * 0.12 : 0;
    g2.beginPath(); g2.ellipse(X, Y, sc * 0.35, sc * 0.12, 0, 0, 7); g2.fill();
    g2.fillRect(X - sc * 0.17 + sw * 0.5, Y - sc * 0.6, sc * 0.13, sc * 0.6); g2.fillRect(X + sc * 0.04 - sw * 0.5, Y - sc * 0.6, sc * 0.13, sc * 0.6);
    g2.beginPath(); g2.ellipse(X, Y - sc * 0.95 - bob, sc * 0.3, sc * 0.48, 0, 0, 7); g2.fill();
    g2.beginPath(); g2.arc(X, Y - sc * 1.6 - bob, sc * 0.22, 0, 7); g2.fill();
  }
  g2.restore();
}
function drawCams() {
  if (!S.cams) return;
  camRaf = requestAnimationFrame(drawCams);
  const c = $("#camsCv"), M = S.map, list = M.def.cams.list, dpr = Math.min(2, devicePixelRatio || 1);
  const W = Math.min(innerWidth - 24, 760), H = Math.min(innerHeight - 110, W * 0.66);
  if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.width = W + "px"; c.style.height = H + "px"; }
  const g2 = c.getContext("2d"), cw = c.width / 2, ch = c.height / 2, sc = Math.min(cw, ch) / 9, t = performance.now() / 1000;
  list.forEach((cam, i) => {
    const ox = (i % 2) * cw, oy = Math.floor(i / 2) * ch;
    g2.save(); g2.beginPath(); g2.rect(ox + 2, oy + 2, cw - 4, ch - 4); g2.clip();
    const k = sc / S.MS; g2.drawImage(S.mapImg, ox + cw / 2 - cam.x * sc, oy + ch / 2 - cam.y * sc, S.mapImg.width * k, S.mapImg.height * k);
    // Leute nur als unkenntliche Schatten (sonst weiss man immer, wer wo ist)
    S.cv.forEach(([ci, , x, y, f, mv], n) => { if (ci === i) drawShadow(g2, ox + cw / 2 + (x - cam.x) * sc, oy + ch / 2 + (y - cam.y) * sc, sc, mv, t, n); });
    // Ueberwachungs-Optik
    g2.fillStyle = "rgba(20,40,30,.22)"; g2.fillRect(ox, oy, cw, ch);
    // Rauschen + Bildstoerung
    for (let k = 0; k < 40; k++) { g2.fillStyle = `rgba(255,255,255,${Math.random() * 0.08})`; g2.fillRect(ox + Math.random() * cw, oy + Math.random() * ch, 2 * dpr + Math.random() * 30 * dpr, dpr); }
    if (Math.random() < 0.02) { g2.fillStyle = "rgba(255,255,255,.08)"; g2.fillRect(ox, oy + Math.random() * ch, cw, 10 * dpr); }
    for (let y = oy; y < oy + ch; y += 4 * dpr) { g2.fillStyle = "rgba(0,0,0,.12)"; g2.fillRect(ox, y, cw, dpr); }
    g2.restore();
    g2.fillStyle = "#fff"; g2.font = `900 ${12 * dpr}px Nunito, Arial`; g2.textAlign = "left"; g2.textBaseline = "top"; g2.fillText("📹 " + cam.n, ox + 8 * dpr, oy + 6 * dpr);
    if (Math.floor(t * 2) % 2) { g2.fillStyle = "#ff3b30"; g2.beginPath(); g2.arc(ox + cw - 12 * dpr, oy + 12 * dpr, 5 * dpr, 0, 7); g2.fill(); }
  });
  g2.strokeStyle = "#000"; g2.lineWidth = 4 * dpr; g2.strokeRect(0, 0, c.width, c.height); g2.beginPath(); g2.moveTo(cw, 0); g2.lineTo(cw, c.height); g2.moveTo(0, ch); g2.lineTo(c.width, ch); g2.stroke();
}

// ---------------- Aufgaben-Fenster
let taskClean = null;
function openTask(t) {
  const box = $("#taskBox"); box.innerHTML = ""; S.task = t; S.busy = true;
  ov("ovTask", true);
  const fake = S.role === "mole" && t.id !== "_fuse";
  if (fake) {
    box.innerHTML = `<div class="tt">🤫 ${t.n}</div><div class="msg">Du tust nur so, als ob … (zählt nicht)</div><div class="tbar" style="width:min(420px,100%)"><i class="zone" style="left:0;width:0;background:#6aff7a;transition:width 3s linear"></i></div>`;
    requestAnimationFrame(() => requestAnimationFrame(() => { const z = box.querySelector(".zone"); if (z) z.style.width = "100%"; }));
    taskClean = (() => { const h = setTimeout(closeTask, 3200); return () => clearTimeout(h); })();
    return;
  }
  const g = GAMES[t.g];
  box.hint = null;
  const bgUrl = taskBg(t.id);
  $("#ovTask").style.backgroundImage = bgUrl ? `linear-gradient(rgba(8,10,20,.62),rgba(8,10,20,.9)),url("${bgUrl}")` : "";
  taskClean = g ? g(box, t.p || {}, () => taskDone(t), { bg: TASK_BG[t.id] }) || null : null;
  // Tipps: nach 12 s ein Hinweis, nach 25 s hilft das Spiel aktiv mit (blinkt, zeigt nochmal ...)
  const hint = $("#taskHint"); hint.className = ""; hint.innerHTML = "";
  const tip = TIPS[t.g] || [];
  const show = (lvl) => {
    if (S.task !== t) return;
    const txt = tip[Math.min(lvl, tip.length - 1)]; if (!txt) return;
    hint.innerHTML = `<b>💡 Tipp</b> ${txt}`; hint.className = "on"; vib(20); tone(880, 0.08, "sine", 0.06);
    if (lvl >= 1 && typeof box.hint === "function") try { box.hint(lvl); } catch (e) {}
  };
  const h1 = setTimeout(() => show(0), 12000), h2 = setTimeout(() => show(1), 25000), h3 = setInterval(() => { if (S.task === t && typeof box.hint === "function") try { box.hint(2); } catch (e) {} }, 9000);
  const inner = taskClean;
  taskClean = () => { clearTimeout(h1); clearTimeout(h2); clearInterval(h3); hint.className = ""; if (inner) inner(); };
}
function taskDone(t) {
  if (t.id === "_fuse") link.send({ t: "fixLights" });
  else { S.done.add(t.id); link.send({ t: "done", id: t.id }); renderTasks(); }
  tone(1046, 0.12); tone(1318, 0.15, "sine", 0.08, 0.1); vib(30);
  closeTask();
}
function closeTask() { if (taskClean) { try { taskClean(); } catch (e) {} taskClean = null; } S.task = null; S.busy = false; ov("ovTask", false); }
$("#taskX").onclick = closeTask;

// ---------------- Kill-Animation (eigene Comic-Szene: Anlauf, Rumms, umfallen)
let killUntil = 0;
function playKill(killerAv, victimAv, iAmVictim) {
  const c = $("#killCv"); ov("ovKill", true); killUntil = performance.now() + 2150;
  const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  c.width = W * dpr; c.height = H * dpr; c.style.width = W + "px"; c.style.height = H + "px";
  const g2 = c.getContext("2d"), t0 = performance.now(), D = 2100, S2 = Math.min(W, H) * dpr / 3.2, gore = bloodOn(S.set);
  const drops = [], marks = Array.from({ length: 3 }, (_, i) => ({ x: (0.15 + Math.random() * 0.7) * W * dpr, y: (0.1 + Math.random() * 0.5) * H * dpr, s: (0.6 + Math.random() * 0.5) * S2, k: (Math.random() * 1000) | 0, at: 0.23 + i * 0.02 }));
  let sprayed = false;
  vib(iAmVictim ? [60, 40, 300] : [40, 30, 120]);
  tone(220, 0.25, "sawtooth", 0.06, 0, 1.8); tone(90, 0.35, "square", 0.12, 0.42, 0.5); tone(60, 0.5, "sine", 0.18, 0.45);
  const fr = () => {
    const u = (performance.now() - t0) / D;
    if (u >= 1) { ov("ovKill", false); return; }
    g2.clearRect(0, 0, c.width, c.height);
    const bg = g2.createLinearGradient(0, 0, 0, c.height); bg.addColorStop(0, "#0c0e13"); bg.addColorStop(0.7, "#1b1e25"); bg.addColorStop(1, "#2a2d35"); g2.fillStyle = bg; g2.fillRect(0, 0, c.width, c.height);
    // Speedlines
    g2.strokeStyle = "rgba(255,255,255,.08)"; g2.lineWidth = 3 * dpr; for (let i = 0; i < 26; i++) { const y = (i * 97 % 100) / 100 * c.height; g2.beginPath(); g2.moveTo(0, y); g2.lineTo(c.width, y + (i % 3 - 1) * 40); g2.stroke(); }
    const fy = c.height * 0.78, cx = c.width / 2;
    const run = Math.min(1, u / 0.22), hit = u > 0.22, fall = Math.min(1, Math.max(0, (u - 0.3) / 0.25));
    const shake = hit && u < 0.4 ? (Math.random() - 0.5) * 18 * dpr : 0;
    g2.save(); g2.translate(shake, shake * 0.5);
    // Blutlache unter dem Opfer
    if (gore && fall > 0) { const pc = poolCanvas("kill" + victimAv), pw = S2 * 2.6 * Math.min(1, 0.2 + fall), ph = pw * 0.22; g2.drawImage(pc, cx + S2 * 0.8 - pw / 2, fy - ph * 0.45, pw, ph); }
    // Opfer
    if (fall < 1) { g2.save(); g2.translate(cx + S2 * 0.35 + fall * S2 * 0.2, fy); g2.rotate(fall * 1.45); drawChar(g2, victimAv, 0, 0, S2, { frame: 5 }); g2.restore(); }
    else drawChar(g2, victimAv, cx + S2 * 0.7, fy, S2, { frame: 7 });
    // Angreifer kommt von links angelaufen
    drawChar(g2, killerAv, cx - S2 * 1.6 + run * S2 * 1.35, fy, S2, { frame: hit ? 6 : Math.floor(u * 40) % 4 });
    g2.restore();
    // Blut: Fontaene + Pfuetze + Spritzer auf dem "Bildschirm"
    if (gore) {
      const vx = cx + S2 * 0.35 + fall * S2 * 0.35, vy = fy - S2 * (1.15 - fall * 0.9);
      if (hit && !sprayed) { sprayed = true; for (let i = 0; i < 70; i++) { const a = -Math.PI / 2 + (Math.random() - 0.3) * 1.9; const sp = (0.6 + Math.random() * 1.4) * S2 * 2.2; drops.push({ x: vx, y: vy, px: vx, py: vy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: (0.8 + Math.random() * Math.random() * 3.2) * dpr }); } }
      g2.lineCap = "round";
      for (const d of drops) {
        if (d.vy || d.vx) { d.px = d.x; d.py = d.y; d.vy += S2 * 7 * (1 / 60); d.x += d.vx / 60; d.y += d.vy / 60; if (d.y > fy + d.r * 3) { d.y = fy + Math.random() * d.r * 4; d.vx = 0; d.vy = 0; } }
        if (d.vy || d.vx) { g2.strokeStyle = "rgba(120,10,14,.85)"; g2.lineWidth = d.r * 2; g2.beginPath(); g2.moveTo(d.px, d.py); g2.lineTo(d.x, d.y); g2.stroke(); }
        else { g2.fillStyle = "rgba(70,4,7,.9)"; g2.beginPath(); g2.ellipse(d.x, d.y, d.r * 1.6, d.r * 0.5, 0, 0, 7); g2.fill(); }
      }
      for (const m of marks) if (u > m.at) { const k = Math.min(1, (u - m.at) * 8); g2.globalAlpha = 0.85; g2.drawImage(splatCanvas(m.k, 256), m.x - m.s * k / 2, m.y - m.s * k / 2, m.s * k, m.s * k); g2.globalAlpha = 1; }
    }
    // Rumms
    if (hit && u < 0.62) {
      const k = (u - 0.22) / 0.4, R = S2 * (0.5 + k * 0.6);
      g2.save(); g2.translate(cx + S2 * 0.15, fy - S2 * 1.2); g2.rotate(-0.15);
      g2.fillStyle = "#ffd23a"; g2.beginPath(); for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, r = i % 2 ? R : R * 0.55; g2.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g2.closePath(); g2.fill();
      g2.strokeStyle = "#1a0a00"; g2.lineWidth = 6 * dpr; g2.stroke();
      g2.fillStyle = "#c4302b"; g2.font = `${R * 0.55}px "Lilita One", Nunito, sans-serif`; g2.textAlign = "center"; g2.textBaseline = "middle"; g2.fillText("RUMMS!", 0, 0);
      g2.restore();
    }
    if (fall >= 1) { g2.font = `${S2 * 0.35}px sans-serif`; g2.textAlign = "center"; g2.fillText("💫", cx + S2 * 0.4 + Math.sin(u * 30) * 10, fy - S2 * 0.55); }
    const txt = iAmVictim ? "Du wurdest gekillt!" : "Erledigt. Jetzt weg hier …";
    g2.font = `900 ${28 * dpr}px Nunito, Arial`; g2.textAlign = "center"; g2.fillStyle = "#fff"; g2.globalAlpha = Math.min(1, u * 3); g2.fillText(txt, cx, c.height * 0.14); g2.globalAlpha = 1;
    requestAnimationFrame(fr);
  };
  fr();
}

// ---------------- Meeting
function meeting(m) {
  closeTask(); closeCams(); $("#sabMenu").classList.remove("on"); ov("ovVent", false); ov("ovHide", false);
  if (!S.meet || S.meet.stage !== m.stage) { vib(m.stage === "talk" ? [200, 100, 200] : 60); if (m.stage === "talk") { for (let i = 0; i < 3; i++) tone(1320, 0.35, "sine", 0.1, i * 0.3); } }
  S.meet = m; ov("ovMeet", true);
  const by = S.players.find(p => p.id === m.by), body = S.players.find(p => p.id === m.body);
  $("#mtitle").textContent = m.kind === "report" ? "🚨 Leiche gefunden!" : "🔔 Notfall-Meeting!";
  const fresh = (m.dead || []).map(id => S.players.find(p => p.id === id)?.name).filter(Boolean);
  $("#msub").textContent = (m.kind === "report" ? `${by?.name || "?"} hat ${body ? avatarOf(body.av).name : "jemanden"} gefunden.` : `${by?.name || "?"} hat geläutet.`) + (fresh.length ? ` · Tot seit dem letzten Meeting: ${fresh.join(", ")}` : "");
  const alive = new Set(m.alive), canVote = m.stage === "vote" && alive.has(S.me) && !m.voted.includes(S.me);
  $("#mstage").innerHTML = m.stage === "talk" ? `🗣️ Diskutiert! Abstimmung in ${m.left} s` : m.stage === "vote" ? (alive.has(S.me) ? (m.voted.includes(S.me) ? `✔ Stimme abgegeben · noch ${m.left} s` : `🗳️ Wen werft ihr raus? Noch ${m.left} s`) : "👻 Geister stimmen nicht ab – psst!") : resultText(m.result);
  const L = $("#vlist"); L.innerHTML = "";
  for (const p of S.players) {
    const b = document.createElement("button");
    b.disabled = !canVote || !alive.has(p.id);
    if (S.myVote === p.id) b.classList.add("sel");
    b.append(bustCanvas(p.av, 52, { dead: !alive.has(p.id), ring: S.role === "mole" && (S.mates.includes(p.id) || p.id === S.me) ? "#ff4a3d" : undefined }));
    b.append(document.createTextNode(p.name + (p.id === S.me ? " (du)" : "")));
    if (m.voted.includes(p.id)) { const v = document.createElement("span"); v.className = "vd"; v.textContent = "✔"; b.append(v); }
    if (m.stage === "result" && m.result) { const n = (m.result.votes[p.id] || []).length; if (n) { const v = document.createElement("span"); v.className = "vn"; v.textContent = n + "×"; b.append(v); } }
    b.onclick = () => { if (b.disabled) return; if (S.myVote === p.id) { link.send({ t: "vote", who: p.id }); vib(40); } else { S.myVote = p.id; L.querySelectorAll("button").forEach(x => x.classList.remove("sel")); b.classList.add("sel"); toast("Nochmal tippen zum Bestätigen", 1200); } };
    L.append(b);
  }
  $("#vskip").style.display = canVote ? "" : "none";
}
$("#vskip").onclick = () => { if (S.myVote === "skip") { link.send({ t: "vote", who: "skip" }); vib(30); } else { S.myVote = "skip"; toast("Nochmal tippen zum Überspringen", 1200); } };
function resultText(r) {
  if (!r) return "";
  if (!r.out) return r.tie ? "⚖️ Gleichstand – niemand fliegt raus." : "🤷 Übersprungen.";
  return `👋 ${r.name} fliegt raus.` + (r.confirm ? (r.wasMole ? " Das war ein Verräter!" : " Das war kein Verräter.") : "");
}

// ---------------- Tot / Ende
function died(m) {
  S.alive = false; S.vent = -1; S.hide = -1; closeTask(); closeCams(); ov("ovVent", false); ov("ovHide", false); setupActs(); renderTasks();
  const after = () => {
    $("#deadT").textContent = m.ejected ? "Rausgeworfen!" : "Gekillt!";
    const by = $("#deadBy"); by.innerHTML = "";
    if (m.by) { by.append(bustCanvas(m.by, 70)); by.append(Object.assign(document.createElement("div"), { textContent: "Das war " + avatarOf(m.by).name + " …", style: "text-align:center;font-weight:800" })); }
    $("#deadSub").textContent = S.role === "team" ? "Du bist jetzt ein Geist: niemand sieht dich, du fliegst durch Wände und kannst weiter Aufgaben machen. Nicht verraten, wer's war! 🤐" : "Als Geist kannst du nur noch zuschauen.";
    ov("ovDead", true);
  };
  if (m.fx && m.by) { const me = S.players.find(p => p.id === S.me); playKill(m.by, me ? me.av : "tim", true); setTimeout(after, 2150); }
  else { vib([300, 100, 300]); tone(110, 0.5, "sawtooth", 0.1); after(); }
}
$("#deadOk").onclick = () => ov("ovDead", false);
function over(m) {
  if (performance.now() < killUntil) { setTimeout(() => over(m), killUntil - performance.now() + 50); return; } // erst die Kill-Szene zu Ende
  closeAllOv();
  const won = (m.win === "team") === (S.role === "team");
  $("#oT").textContent = (won ? "🎉 Gewonnen!" : "😵 Verloren") + (m.win === "team" ? " · Crew" : " · Verräter");
  $("#oT").style.color = won ? "#6aff7a" : "var(--red)";
  $("#ovOver").classList.remove("mole", "crew"); $("#ovOver").classList.add(m.win === "team" ? "crew" : "mole");
  $("#oWhy").textContent = m.why;
  const L = $("#oList"); L.innerHTML = "";
  for (const p of S.players) { const d = document.createElement("div"); d.style.textAlign = "center"; d.style.fontWeight = "800"; d.style.fontSize = "12px"; d.append(bustCanvas(p.av, 48, { ring: m.roles[p.id] === "mole" ? "#ff4a3d" : "#5aa0ff", dead: m.stats && m.stats[p.id] && !m.stats[p.id].alive })); d.append(document.createElement("br")); d.append(document.createTextNode(p.name + (m.roles[p.id] === "mole" ? " 🔪" : ""))); L.append(d); }
  ov("ovOver", true); vib(won ? [80, 60, 80, 60, 200] : 400);
  if (won) [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, "triangle", 0.1, i * 0.13)); else [392, 349, 311, 262].forEach((f, i) => tone(f, 0.3, "sawtooth", 0.05, i * 0.18));
}
$("#oAgain").onclick = () => link.send({ t: "start" });

// ---------------- Menue (☰): neu verbinden, Zoom, Sprachchat, Timtendo
$("#menuBtn").onclick = () => { $("#mcode").textContent = HOST ? (HOST.net.code || "") : $("#code").value; ov("ovMenu", true); };
$("#menuX").onclick = () => ov("ovMenu", false);
$("#mReconnect").onclick = () => { if (!HOST) { link.connect && link.connect(); toast("Verbinde neu …"); } ov("ovMenu", false); };
$("#mMic").onclick = () => { if (!window.__voice) { toast("Sprachchat ist in dieser Runde aus"); return; } window.__voice.mute(!window.__voice.muted); $("#mMic").textContent = window.__voice.muted ? "🎤 Mikro an" : "🔇 Mikro aus"; };
$("#mLeave").onclick = () => goHome();
$("#homeL").onclick = () => goHome();
$("#oHome").onclick = () => goHome();

// ---------------- Karte
$("#mapBtn").onclick = () => {
  if (!S.map) return;
  const c = $("#mapCv"), im = S.mapImg, k = Math.min(innerWidth * 0.94 / im.width, innerHeight * 0.78 / im.height);
  c.width = im.width * k * 2; c.height = im.height * k * 2; c.style.width = im.width * k + "px"; c.style.height = im.height * k + "px";
  const g = c.getContext("2d"), s = c.width / S.map.W;
  g.drawImage(im, 0, 0, c.width, c.height);
  g.font = `900 ${s * 0.7}px Nunito, Arial`; g.textAlign = "center"; g.textBaseline = "middle";
  for (const l of roomLabels(S.map)) { g.lineWidth = 5; g.strokeStyle = "rgba(0,0,0,.7)"; g.strokeText(l.n, l.x * s, l.y * s); g.fillStyle = "#fff"; g.fillText(l.n, l.x * s, l.y * s); }
  for (const id of S.tasks) { if (S.done.has(id)) continue; const t = S.map.tasks.find(x => x.id === id); if (!t) continue; g.fillStyle = S.role === "mole" ? "#b07ad8" : "#ffcf3a"; g.beginPath(); g.arc(t.x * s, t.y * s, s * 0.55, 0, 7); g.fill(); g.fillStyle = "#000"; g.fillText("!", t.x * s, t.y * s); }
  if (S.sab?.k === "lights") { const f = S.map.def.fuse; g.fillStyle = "#ff4a3d"; g.beginPath(); g.arc(f.x * s, f.y * s, s * 0.7, 0, 7); g.fill(); }
  if (S.sab?.k === "crit") for (const k2 of ["a", "b"]) { const f = S.map.def.crit[k2]; g.fillStyle = "#ff4a3d"; g.beginPath(); g.arc(f.x * s, f.y * s, s * 0.7, 0, 7); g.fill(); }
  if (S.role === "mole") for (const h of S.map.def.hatches) { g.fillStyle = "#7a8796"; g.fillRect(h.x * s - s * 0.4, h.y * s - s * 0.3, s * 0.8, s * 0.6); }
  g.fillStyle = "#3fd6ff"; g.beginPath(); g.arc(S.x * s, S.y * s, s * 0.6, 0, 7); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 3; g.stroke();
  ov("mapOv", true);
};
$("#mapX").onclick = () => ov("mapOv", false);

// ---------------- Spielschleife: Bewegung + Zeichnen
const cv = $("#cv"), g = cv.getContext("2d");
let last = performance.now(), sendT = 0, lastSent = "";
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (S.scr !== "game" || !S.map) return;
  const M = S.map;
  updateMovers(M, gameTime());
  // Bewegung
  let vx = jx, vy = jy;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) vx = -1; if (keys.has("KeyD") || keys.has("ArrowRight")) vx = 1;
  if (keys.has("KeyW") || keys.has("ArrowUp")) vy = -1; if (keys.has("KeyS") || keys.has("ArrowDown")) vy = 1;
  if (S.r3d) [vx, vy] = S.r3d.steer(vx, vy);
  const mag = Math.hypot(vx, vy); if (mag > 1) { vx /= mag; vy /= mag; }
  const canMove = S.ph === "play" && !S.task && !S.meet && !holding && S.vent < 0 && S.hide < 0 && !S.cams && performance.now() > S.introEnd;
  S.mv = 0;
  if (canMove && (vx || vy)) {
    const sp = S.alive ? 3.4 * speedAt(M, S.x, S.y) : 4.2;
    if (S.alive) { const [nx, ny] = moveCircle(M, S.x, S.y, vx * sp * dt, vy * sp * dt, RADIUS); S.walk += Math.hypot(nx - S.x, ny - S.y); S.x = nx; S.y = ny; }
    else { S.x = Math.max(0.5, Math.min(M.W - 0.5, S.x + vx * sp * dt)); S.y = Math.max(0.5, Math.min(M.H - 0.5, S.y + vy * sp * dt)); S.walk += sp * dt; }
    if (Math.abs(vx) > 0.15) S.f = vx > 0 ? 1 : -1;
    S.mv = 1;
  }
  // Fahrzeuge/Kunden schieben einen zur Seite
  if (S.alive && S.vent < 0 && S.hide < 0 && M.movers) for (const v of M.movers) if (v.on && blocked(M, S.x, S.y, RADIUS) && v.k !== "crowd") {
    const nx = -Math.sin(v.a), ny = Math.cos(v.a), side = (S.x - v.x) * nx + (S.y - v.y) * ny >= 0 ? 1 : -1;
    for (let i = 0; i < 12 && blocked(M, S.x, S.y, RADIUS); i++) { S.x += nx * side * 0.25; S.y += ny * side * 0.25; }
    if (!v.honk || performance.now() - v.honk > 1500) { v.honk = performance.now(); tone(392, 0.25, "square", 0.06); tone(494, 0.25, "square", 0.05); vib(60); }
  }
  sendT -= dt;
  if (sendT <= 0) { const k = `${S.x.toFixed(2)}|${S.y.toFixed(2)}|${S.f}|${S.mv}|${S.busy}`; if (k !== lastSent || sendT < -0.5) { link.send({ t: "pos", x: +S.x.toFixed(2), y: +S.y.toFixed(2), f: S.f, mv: S.mv, busy: S.busy }); lastSent = k; sendT = 1 / 15; } }
  for (const o of S.others.values()) { const k = Math.min(1, dt * 12); const ox = o.rx, oy = o.ry; o.rx += (o.x - o.rx) * k; o.ry += (o.y - o.ry) * k; o.walk += Math.hypot(o.rx - ox, o.ry - oy); }
  updateTargets();
  if (S.r3d) S.r3d.frame(dt, now / 1000); else draw(now / 1000);
  if (window.__voice) window.__voice.tick(S);
}
requestAnimationFrame(loop);

const charState = (av, x, y, o) => ({ frame: o.busy ? 6 : o.mv ? Math.floor(o.walk / 0.33) % 4 : 4, flip: o.f < 0, ghost: o.ghost, t: o.t, name: o.name, nameCol: o.nameCol, alpha: o.alpha });
export function sceneList(t) {
  // gemeinsame Liste fuer 2D und 3D: was ist zu sehen?
  const L = [];
  for (const b of S.bodies) { const p = S.players.find(q => q.id === b.id); if (p) L.push({ id: b.id, av: p.av, x: b.x, y: b.y, body: true }); }
  for (const o of S.others.values()) { const p = S.players.find(q => q.id === o.id); if (p) L.push({ id: o.id, av: p.av, x: o.rx, y: o.ry, f: o.f, mv: o.mv, walk: o.walk, busy: o.busy, ghost: o.ghost, hid: o.hid, name: p.name, mate: S.role === "mole" && S.mates.includes(o.id) }); }
  const meP = S.players.find(q => q.id === S.me);
  if (meP && S.vent < 0) L.push({ id: S.me, av: meP.av, x: S.x, y: S.y, f: S.f, mv: S.mv, walk: S.walk, busy: S.busy, ghost: !S.alive, hid: S.hide >= 0, name: meP.name, me: true, mate: S.role === "mole" });
  return L;
}
window.__sceneList = sceneList;
window.__playKill = (k, v, me) => playKill(k, v, me); // Test
window.__openTask = (id) => { const t = S.map && S.map.tasks.find(q => q.id === id); if (t) openTask(t); }; // Test
window.__openCams = () => openCams(); // Test

function draw(t) {
  const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); placeStick(); }
  const M = S.map, S0 = S.MS;
  // fester Massstab (Meter ueber die lange Seite) - kein Pumpen mehr, wenn die Browserleiste ein-/ausfaehrt
  const sc = Math.max(W, H) * dpr / S.view;
  const camX = S.x, camY = S.y - 0.7;
  const tx = (x) => (x - camX) * sc + cv.width / 2, ty = (y) => (y - camY) * sc + cv.height / 2;
  g.fillStyle = "#05070d"; g.fillRect(0, 0, cv.width, cv.height);
  const k = sc / S0;
  g.imageSmoothingEnabled = true;
  g.drawImage(S.mapImg, tx(0), ty(0), S.mapImg.width * k, S.mapImg.height * k);
  g.textAlign = "center"; g.textBaseline = "middle";
  const pulse = 1 + 0.12 * Math.sin(t * 5);
  // verschlossene Tueren
  for (const id of M.closed || []) { const d = M.doors[id]; if (!d) continue; const X = tx(d.x), Y = ty(d.y), w = d.w * sc, h = d.h * sc; g.fillStyle = "#5a6270"; g.fillRect(X, Y, w, h); g.strokeStyle = "#ffcf3a"; g.lineWidth = sc * 0.08; g.setLineDash([sc * 0.25, sc * 0.2]); g.strokeRect(X + sc * 0.05, Y + sc * 0.05, w - sc * 0.1, h - sc * 0.1); g.setLineDash([]); g.font = `${sc * 0.5}px sans-serif`; g.fillText("🔒", X + w / 2, Y + h / 2); }
  for (const id of S.tasks) { if (S.done.has(id)) continue; const tk = M.tasks.find(x => x.id === id); if (!tk) continue; ring(tx(tk.x), ty(tk.y), sc * 0.42 * pulse, S.role === "mole" ? "rgba(176,122,216,.9)" : "rgba(255,207,58,.95)"); }
  const bell = M.def.bell; g.font = `${sc * 0.8}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`; g.fillText("🔔", tx(bell.x), ty(bell.y));
  if (M.def.cams) { for (const c of M.def.cams.list) { g.font = `${sc * 0.45}px sans-serif`; g.fillText("📹", tx(c.x), ty(c.y) - sc * 0.6); if (S.cl && Math.floor(t * 2) % 2) { g.fillStyle = "#ff3b30"; g.beginPath(); g.arc(tx(c.x) + sc * 0.3, ty(c.y) - sc * 0.75, sc * 0.09, 0, 7); g.fill(); } } }
  if (S.sab?.k === "lights") { const f = M.def.fuse; ring(tx(f.x), ty(f.y), sc * 0.5 * pulse, "rgba(255,74,61,.95)"); g.fillText("⚡", tx(f.x), ty(f.y)); }
  if (S.sab?.k === "crit") for (const s of ["a", "b"]) { const f = M.def.crit[s]; ring(tx(f.x), ty(f.y), sc * 0.55 * pulse, "rgba(255,74,61,.95)"); g.fillText("🧯", tx(f.x), ty(f.y)); }
  for (const h of M.def.hatches) { const X = tx(h.x), Y = ty(h.y); g.fillStyle = "#2b3038"; g.fillRect(X - sc * 0.42, Y - sc * 0.3, sc * 0.84, sc * 0.6); g.strokeStyle = "#8a929e"; g.lineWidth = sc * 0.05; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(X + i * sc * 0.14, Y - sc * 0.26); g.lineTo(X + i * sc * 0.14, Y + sc * 0.26); g.stroke(); } }
  for (const h of M.def.hides || []) { g.font = `${sc * 0.4}px sans-serif`; g.globalAlpha = 0.55; g.fillText("🙈", tx(h.x), ty(h.y) - sc * 0.4); g.globalAlpha = 1; }
  // Blutpfuetzen (unter allem anderen)
  if (bloodOn(S.set)) for (const b of S.bodies) drawPool(g, b.id, tx(b.x), ty(b.y), sc, b.age);
  // Figuren + Fahrzeuge (nach y sortiert)
  const list = [];
  if (M.movers) for (const v of M.movers) {
    if (!v.on) continue;
    if (v.k === "crowd") for (const q of v.people) list.push({ y: q.y, draw: () => drawPerson(tx(q.x), ty(q.y), sc, q.i, t) });
    else list.push({ y: v.y + 1, draw: () => drawVehicle(v, tx, ty, sc) });
  }
  for (const it of sceneList(t)) {
    if (it.body) { list.push({ y: it.y, draw: () => { drawChar(g, it.av, tx(it.x), ty(it.y), sc, { frame: 7 }); g.font = `${sc * 0.45}px sans-serif`; g.fillText("💫", tx(it.x) - sc * 0.5, ty(it.y) - sc * 0.55 + Math.sin(t * 4) * 3); } }); continue; }
    if (it.me && S.hide >= 0) continue;
    list.push({ y: it.y, draw: () => { drawChar(g, it.av, tx(it.x), ty(it.y), sc, { frame: it.busy ? 6 : it.mv ? Math.floor(it.walk / 0.33) % 4 : 4, flip: it.f < 0, ghost: it.ghost, alpha: it.hid ? 0.45 : undefined, t, name: it.name, nameCol: it.mate ? "#ff6a5a" : "#fff" }); drawFace(it, tx(it.x), ty(it.y), sc); } });
  }
  list.sort((a, b) => a.y - b.y).forEach(o => o.draw());
  // Effekte: Rumms an frischer Leiche, Puff beim Schacht
  const nowMs = performance.now();
  S.fx = S.fx.filter(f => nowMs - f.t < 900);
  for (const f of S.fx) { const u = (nowMs - f.t) / 900, X = tx(f.x), Y = ty(f.y) - sc * 0.8; g.globalAlpha = 1 - u; if (f.k === "ko") { g.font = `${sc * (0.8 + u)}px sans-serif`; g.fillText("💥", X, Y); } else { g.fillStyle = "rgba(200,205,215,.8)"; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; g.beginPath(); g.arc(X + Math.cos(a) * sc * u, Y + sc * 0.6 + Math.sin(a) * sc * u * 0.5, sc * 0.25 * (1 - u), 0, 7); g.fill(); } } g.globalAlpha = 1; }
  // Dunkelheit ausserhalb der Sicht (Geister sehen alles)
  if (S.alive) {
    const R = (S.role === "mole" ? 8.5 : S.sab?.k === "lights" ? 2.3 : 6.2) * (S.set.vision || 1);
    const poly = visPoly(M, S.x, S.y - 0.3, R, 240);
    if (!draw.fog) draw.fog = document.createElement("canvas");
    const fog = draw.fog; if (fog.width !== cv.width || fog.height !== cv.height) { fog.width = cv.width; fog.height = cv.height; }
    const f = fog.getContext("2d");
    f.globalCompositeOperation = "source-over"; f.clearRect(0, 0, fog.width, fog.height);
    f.fillStyle = S.sab?.k === "lights" && S.role !== "mole" ? "rgba(2,3,8,.97)" : "rgba(4,6,14,.86)"; f.fillRect(0, 0, fog.width, fog.height);
    f.globalCompositeOperation = "destination-out";
    const gr = f.createRadialGradient(tx(S.x), ty(S.y - 0.3), R * sc * 0.55, tx(S.x), ty(S.y - 0.3), R * sc);
    gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    f.fillStyle = gr; f.beginPath(); f.moveTo(tx(poly[0]), ty(poly[1])); for (let i = 2; i < poly.length; i += 2) f.lineTo(tx(poly[i]), ty(poly[i + 1])); f.closePath(); f.fill();
    g.drawImage(fog, 0, 0);
  } else { g.fillStyle = "rgba(120,170,255,.08)"; g.fillRect(0, 0, cv.width, cv.height); }
  // Pfeile zu offenen Aufgaben am Rand
  if (!S.meet) for (const id of S.tasks) {
    if (S.done.has(id)) continue; const tk = M.tasks.find(x => x.id === id); if (!tk) continue;
    const X = tx(tk.x), Y = ty(tk.y), mg = 30 * dpr;
    if (X > mg && X < cv.width - mg && Y > mg && Y < cv.height - mg) continue;
    const a = Math.atan2(Y - cv.height / 2, X - cv.width / 2), r = Math.min(cv.width, cv.height) / 2 - 26 * dpr;
    g.save(); g.translate(cv.width / 2 + Math.cos(a) * r, cv.height / 2 + Math.sin(a) * r * (cv.height / cv.width < 1 ? 0.92 : 1)); g.rotate(a);
    g.fillStyle = S.role === "mole" ? "rgba(176,122,216,.85)" : "rgba(255,207,58,.9)"; g.beginPath(); g.moveTo(12 * dpr, 0); g.lineTo(-8 * dpr, -9 * dpr); g.lineTo(-8 * dpr, 9 * dpr); g.closePath(); g.fill(); g.restore();
  }
  const room = M.roomAt(S.x, S.y);
  if (room && !room.nolabel) { g.font = `900 ${15 * dpr}px Nunito, Arial`; g.textAlign = "center"; g.lineWidth = 4 * dpr; g.strokeStyle = "rgba(0,0,0,.7)"; g.strokeText(room.n, cv.width / 2, cv.height - 18 * dpr); g.fillStyle = "#fff"; g.fillText(room.n, cv.width / 2, cv.height - 18 * dpr); }
}
function ring(x, y, r, col) { g.strokeStyle = col; g.lineWidth = r * 0.22; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); }
// Fahrzeuge (Foto von oben, sonst Kasten)
let carImgs = null;
loadMapAssets("assets/").then(A => { carImgs = A.prop; });
function drawVehicle(v, tx, ty, sc) {
  g.save(); g.translate(tx(v.x), ty(v.y)); g.rotate(v.a);
  g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(-v.w / 2 * sc + sc * 0.1, -v.h / 2 * sc + sc * 0.15, v.w * sc, v.h * sc);
  if (v.k === "truck") {
    g.fillStyle = "#d9dde2"; g.fillRect(-v.w / 2 * sc, -v.h / 2 * sc, v.w * 0.72 * sc, v.h * sc); // Tank
    g.fillStyle = "#e2001a"; g.fillRect(-v.w / 2 * sc, -sc * 0.15, v.w * 0.72 * sc, sc * 0.3);
    g.fillStyle = "#1f62b8"; g.fillRect(v.w * 0.26 * sc, -v.h / 2 * sc, v.w * 0.24 * sc, v.h * sc); // Fuehrerhaus
    g.fillStyle = "rgba(20,30,45,.8)"; g.fillRect(v.w * 0.42 * sc, -v.h * 0.4 * sc, v.w * 0.06 * sc, v.h * 0.8 * sc);
    g.fillStyle = "#222"; g.font = `900 ${sc * 0.6}px Arial`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("BENZIN", -v.w * 0.14 * sc, 0);
  } else {
    const im = carImgs && carImgs.car_white;
    if (im) g.drawImage(im, -v.w / 2 * sc, -v.h / 2 * sc, v.w * sc, v.h * sc); else { g.fillStyle = v.color || "#ddd"; g.fillRect(-v.w / 2 * sc, -v.h / 2 * sc, v.w * sc, v.h * sc); }
  }
  g.restore();
}
// Kunden (Menschenmenge): einfache, aber echte Leute mit Beinen, Armen, Haaren
const SHIRTS = ["#3a5a8a", "#8a3a3a", "#3a7a4a", "#6a4a8a", "#c98a2a", "#2b2e33", "#d9d6cf", "#2d8adf"], PANTS = ["#2b3445", "#3a3d42", "#5a4a3a", "#1d2433"], HAIR = ["#2a1a10", "#6b4a2e", "#d9b46a", "#1a1a1a", "#8a8f96", "#a8452b"], SKIN = ["#f1c9a5", "#e0ac84", "#c58c5e", "#8d5a3a"];
function drawPerson(X, Y, sc, i, t) {
  const ph = t * 7 + i * 1.7, sw = Math.sin(ph), bob = Math.abs(Math.cos(ph)) * sc * 0.05, k = (n, a) => a[(i * n + 3) % a.length];
  g.fillStyle = "rgba(0,0,0,.3)"; g.beginPath(); g.ellipse(X, Y, sc * 0.34, sc * 0.12, 0, 0, 7); g.fill();
  g.lineCap = "round";
  // Beine
  g.strokeStyle = k(3, PANTS); g.lineWidth = sc * 0.16;
  g.beginPath(); g.moveTo(X - sc * 0.08, Y - sc * 0.62 - bob); g.lineTo(X - sc * 0.08 + sw * sc * 0.16, Y - sc * 0.04); g.stroke();
  g.beginPath(); g.moveTo(X + sc * 0.08, Y - sc * 0.62 - bob); g.lineTo(X + sc * 0.08 - sw * sc * 0.16, Y - sc * 0.04); g.stroke();
  // Arme
  const shirt = k(5, SHIRTS);
  g.strokeStyle = shirt; g.lineWidth = sc * 0.12;
  g.beginPath(); g.moveTo(X - sc * 0.2, Y - sc * 1.15 - bob); g.lineTo(X - sc * 0.26 - sw * sc * 0.12, Y - sc * 0.72 - bob); g.stroke();
  g.beginPath(); g.moveTo(X + sc * 0.2, Y - sc * 1.15 - bob); g.lineTo(X + sc * 0.26 + sw * sc * 0.12, Y - sc * 0.72 - bob); g.stroke();
  // Oberkoerper
  g.fillStyle = shirt; g.beginPath(); g.roundRect ? g.roundRect(X - sc * 0.22, Y - sc * 1.24 - bob, sc * 0.44, sc * 0.66, sc * 0.12) : g.rect(X - sc * 0.22, Y - sc * 1.24 - bob, sc * 0.44, sc * 0.66); g.fill();
  // Kopf + Haare
  g.fillStyle = k(7, SKIN); g.beginPath(); g.arc(X, Y - sc * 1.45 - bob, sc * 0.19, 0, 7); g.fill();
  g.fillStyle = k(2, HAIR); g.beginPath(); g.arc(X, Y - sc * 1.5 - bob, sc * 0.19, Math.PI * 1.05, Math.PI * 1.95); g.fill();
  g.fillStyle = "rgba(255,255,255,.7)"; g.font = `800 ${sc * 0.24}px Nunito, Arial`; g.textAlign = "center"; g.fillText("Kunde", X, Y - sc * 1.82 - bob);
}
// Facecam: Gesicht ueber den Kopf des Avatars
function faceImg(src) { const im = new Image(); im.src = src; return im; }
function drawFace(it, X, Y, sc) {
  const im = it.me ? (window.__face && window.__face.last) : S.faces.get(it.id);
  if (!im || !im.complete || !im.naturalWidth || it.ghost) return;
  const hm = it.av === "giovanni" ? 0.95 : 1.72, r = sc * (it.av === "giovanni" ? 0.3 : 0.24);
  const hx = X + (it.f < 0 ? -1 : 1) * sc * 0.03, hy = Y - hm * sc + r * 1.05;
  g.save(); g.beginPath(); g.ellipse(hx, hy, r, r * 1.22, 0, 0, 7); g.clip(); g.drawImage(im, hx - r, hy - r * 1.22, r * 2, r * 2.44); g.restore();
  g.strokeStyle = "rgba(255,255,255,.8)"; g.lineWidth = Math.max(1, sc * 0.03); g.beginPath(); g.ellipse(hx, hy, r, r * 1.22, 0, 0, 7); g.stroke();
}

loadAvatars("sprites/"); loadMapAssets("assets/"); loadBlood("assets/ui/");
placeStick();
if (qs.has("bot")) setInterval(() => { if (S.scr === "game") { jx = Math.cos(performance.now() / 1700 + (+SLOT || 0)); jy = Math.sin(performance.now() / 2300 + (+SLOT || 0)); } }, 200);
export { S, link };
