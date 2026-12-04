import * as THREE from "three";
import { Race } from "./game.js";
import { HUD } from "./hud.js";
import { Audio } from "./audio.js";
import { Net } from "./net.js";
import { Inputs, devLabel } from "./input.js";
import { DRIVERS, statBarsHTML, statLevels } from "./cars.js";
import { CLASSES } from "./kart.js";
import { TRACKS } from "./tracks.js";
import { RoomEnvironment } from "../vendor/RoomEnvironment.js";
import { initAudioUI } from "./audioui.js";
import { Pipeline, QUALITY } from "./render.js";
import { AutoRes } from "./perf.js";
import { loadSpriteSet, SPRITE_DRIVERS } from "./sprites.js";
import { FAMILY, setFamily } from "./family.js";
import { createTouchUI, mirrorInit, mirrorApply, mirrorUpdate } from "./mobile.js";
// Handy-Modus: ?m=host -> dieses Handy ist Lobby + rechnet das Rennen; ?m=join -> Mitspieler-Handy mit eigener Ansicht
const MODE = new URLSearchParams(location.search).get("m");
const SLOT = new URLSearchParams(location.search).get("slot") || ""; // Test: mehrere Handys im selben Browser
const touchUI = MODE ? createTouchUI() : null;

const $ = (s) => document.querySelector(s);
// Kantenglaettung macht ab "Mittel" das HDR-Zwischenbild (MSAA) - die Leinwand selbst braucht dann keine (spart Grafikspeicher + Zeit)
let q0 = "high"; try { q0 = localStorage.getItem("dskart_quality") || "high"; } catch (e) {}
const renderer = new THREE.WebGLRenderer({ canvas: $("#gl"), antialias: !(QUALITY[q0] || QUALITY.high).post, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const pmrem = new THREE.PMREMGenerator(renderer);
window.__env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
renderer.setSize(innerWidth, innerHeight, false); // vor der Pipeline, sonst baut Bloom mit 300x150 (rechte Splitscreen-Haelfte weiss)
const pipeline = new Pipeline(renderer);
window.__pipeline = pipeline;
const autoRes = new AutoRes(renderer, pipeline);
window.__autoRes = autoRes;

// ---------- Welche Grafikkarte nutzt der Browser? (haeufigster Grund fuer 5 FPS: gar nicht die richtige)
const GPU = (() => {
  try { const gl = renderer.getContext(), d = gl.getExtension("WEBGL_debug_renderer_info"); return d ? String(gl.getParameter(d.UNMASKED_RENDERER_WEBGL)) : ""; } catch (e) { return ""; }
})();
const gpuShort = GPU.replace(/^ANGLE \(/, "").replace(/\(0x[0-9a-f]+\)|Direct3D.*$|vs_\d.*$|, D3D\d+.*$/gi, "").replace(/\s+/g, " ").replace(/,\s*$/, "").trim();
const SOFTWARE = /swiftshader|llvmpipe|software|basic render|microsoft basic/i.test(GPU);
const DESKTOP_POINTER = matchMedia("(pointer:fine)").matches;
const ONBOARD = !SOFTWARE && /intel|uhd graphics|iris|radeon\(tm\) graphics|radeon graphics|vega \d/i.test(GPU) && !/nvidia|geforce|rtx|gtx|radeon rx|arc a/i.test(GPU);
function notice(html, ms = 6000) {
  let n = document.querySelector("#notice");
  if (!n) { n = document.createElement("div"); n.id = "notice"; document.body.appendChild(n); n.onclick = () => n.classList.remove("on"); }
  n.innerHTML = html; n.classList.add("on");
  clearTimeout(notice.t); if (ms) notice.t = setTimeout(() => n.classList.remove("on"), ms);
}
if (SOFTWARE) {
  if (pipeline.level !== "low") pipeline.setLevel("low");
  if (DESKTOP_POINTER) addEventListener("load", () => notice(`⚠️ <b>Der Browser rechnet ohne Grafikkarte</b> (${gpuShort || "Software"}) – deshalb ruckelt es.<br>Chrome: Einstellungen → System → „Grafikbeschleunigung verwenden, wenn verfügbar“ einschalten und Chrome neu starten.`, 0));
} else if (ONBOARD && DESKTOP_POINTER) {
  addEventListener("load", () => notice(`⚠️ <b>Chrome nutzt die Onboard-Grafik</b> (${gpuShort}).<br>Hat der PC eine NVIDIA/AMD-Karte? Bildschirm an die Grafikkarte anstecken (nicht ans Mainboard) und in Windows: Einstellungen → System → Anzeige → Grafik → Chrome → „Hohe Leistung“.`, 0));
}
// Automatisch eine Grafikstufe runter, wenn es trotz kleinster Aufloesung ruckelt
autoRes.onLevel = (lv, f) => {
  if (state.race) state.race.scene.traverse(o => { const m = o.material; if (m) for (const x of Array.isArray(m) ? m : [m]) x.needsUpdate = true; });
  notice(`🎮 Grafik automatisch auf <b>${QUALITY[lv].name}</b> gestellt (lief mit ${Math.round(1000 / f)} Bildern/s).`, 4500);
};

// ---------- FPS-Anzeige (Taste F3 oder Einstellungen)
let showFps = false; try { showFps = localStorage.getItem("dskart_fps") === "1"; } catch (e) {}
const fpsEl = document.createElement("div"); fpsEl.id = "fps"; document.body.appendChild(fpsEl);
const fpsStat = { n: 0, t: 0, worst: 0 };
function setFps(on) { showFps = on; fpsEl.style.display = on ? "block" : "none"; try { localStorage.setItem("dskart_fps", on ? "1" : "0"); } catch (e) {} }
setFps(showFps);
addEventListener("keydown", (e) => { if (e.code === "F3") { e.preventDefault(); setFps(!showFps); } });
function fpsTick(ms) {
  if (!showFps) return;
  fpsStat.n++; fpsStat.t += ms; fpsStat.worst = Math.max(fpsStat.worst, ms);
  if (fpsStat.t < 500) return;
  const fps = Math.round(fpsStat.n * 1000 / fpsStat.t), el = renderer.domElement, L = autoRes.last;
  fpsEl.innerHTML = `<b style="color:${fps >= 50 ? "#6aff7a" : fps >= 30 ? "#ffd23a" : "#ff6a5a"}">${fps} FPS</b> · schlechtestes Bild ${Math.round(fpsStat.worst)} ms<br>`
    + `${el.width}×${el.height} (${Math.round(pipeline.scale * 100)} %) · ${QUALITY[pipeline.level].name}${pipeline.econ ? " · Splitscreen-Sparmodus" : ""}`
    + (L ? `<br>CPU ${L.c.toFixed(1)} ms · GPU ${L.g == null ? "?" : L.g.toFixed(1) + " ms"}` : "") + `<br>${gpuShort || "Grafikkarte unbekannt"}`;
  fpsStat.n = 0; fpsStat.t = 0; fpsStat.worst = 0;
}
const hudCanvas = $("#hud");
const hud = new HUD(hudCanvas);
const audio = new Audio();
const net = new Net({ key: "tt_code" }); // gleicher Raum-Code wie im Timtendo-Menue
const inputs = new Inputs(net);
let audioUI = null;

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  // HUD (2D-Leinwand, wird jedes Bild neu gezeichnet) hoechstens in Full-HD-Pixelmenge - auf 4K-Fernsehern sonst sehr teuer
  const dpr = Math.min(devicePixelRatio || 1, Math.sqrt(2.1e6 / Math.max(1, innerWidth * innerHeight)));
  hudCanvas.width = Math.round(innerWidth * dpr); hudCanvas.height = Math.round(innerHeight * dpr);
  if (window.__pipeline) window.__pipeline.applyPR(); // Pixel-Budget haengt von der Fenstergroesse ab
}
addEventListener("resize", resize); resize();

const state = {
  screen: "title",
  players: [],            // {dev, di (Fahrer-Index), ready}
  ...(() => { try { const o = JSON.parse(localStorage.getItem("dskart_setup")) || {}; return { track: o.track ?? 0, cls: o.cls || "golf", laps: o.laps || 3 }; } catch (e) { return { track: 0, cls: "golf", laps: 3 }; } })(),
  race: null,
  focus: { row: 0, col: 0 },
  lastResults: null,
};

function show(id) {
  for (const s of document.querySelectorAll(".screen")) s.classList.toggle("on", s.id === "s-" + id || (id === "pause" && s.id === "pause"));
  document.body.classList.toggle("inmenu", id === "title" || id === "lobby");
  document.body.classList.toggle("inrace", id === "race");
  state.screen = id;
  if (touchUI) touchUI.show(id === "race" ? "race" : null);
  if (MODE === "host" && mhost) { mhost.classList.toggle("on", id === "lobby" || id === "setup" || id === "title"); if (id === "lobby" || id === "setup") renderMHost(); }
  if (MODE === "join") { $("#mclient").classList.toggle("on", id !== "race" && id !== "pause"); }
  if (id !== "race" && id !== "pause") { const g = hudCanvas.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, hudCanvas.width, hudCanvas.height); }
  for (const pid of net.phones.keys()) if (!waiting.has(pid)) net.send(pid, { t: "mode", m: id === "race" ? "race" : id === "lobby" ? "pick" : "menu" });
  if (id === "lobby") sendLobby();
}

// ---------------- Netz
net.on("ready", (code) => {
  $("#code").textContent = code;
  net.broadcast({ t: "go", game: "kart", phone: MODE === "host" ? 1 : 0 }); // Handys aus der Lobby / vom Timtendo-Menue mitnehmen
  try { const q = qrcode(0, "M"); q.addData(net.joinUrl()); q.make(); $("#pauseQr").innerHTML = q.createSvgTag({ cellSize: 3, margin: 0, scalable: true }); $("#pauseCode").textContent = code; } catch (e) {}
  const url = MODE === "host" ? net.joinUrl("kart.html") + "&m=join" : net.joinUrl();
  $("#joinurl").textContent = url;
  try {
    const q = qrcode(0, "M"); q.addData(url); q.make();
    $("#qr").innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  } catch (e) { $("#qr").textContent = "QR-Fehler"; }
});
net.on("msg", (id, m) => {
  if (m.t === "kp" && state.race) { const r = state.race.racers.find(q => q.dev === id); if (r) { r.pose = m; r.poseAt = performance.now(); } }
});
const waiting = new Set(); // Handys, die waehrend eines Rennens kamen -> danach automatisch rein
const inRace = () => state.screen === "race" || state.screen === "pause" || state.screen === "load";
net.on("join", (id) => {
  const pg = net.phone(id).pg;
  // Handy-Modus: jedes Handy bekommt seine eigene Rennansicht (nie nur Controller); sonst: Lobby/Menue-Handys als Controller rein
  if (MODE === "host" ? pg !== "kartm" : (pg && pg !== "kart" && pg !== "kartm")) { net.send(id, { t: "go", game: "kart", phone: MODE === "host" ? 1 : 0 }); return; }
  if (state.screen === "title") { show("lobby"); renderLobby(); } // Handy kommt vom Timtendo-Menue -> gleich in die Lobby
  if (!state.players.find(p => p.dev === id)) {
    if (state.players.length >= 8) net.send(id, { t: "full", why: "max" });
    else if (inRace()) { waiting.add(id); net.send(id, { t: "full", why: "race" }); }
    else addPlayer(id);
  }
  if (!(audioUI && audioUI.isRecording()) && !waiting.has(id)) net.send(id, { t: "mode", m: inRace() ? "race" : state.screen === "lobby" ? "pick" : "menu" });
  if (state.screen === "lobby") renderLobby();
  sendLobby();
});
// Handy weg: in der Lobby den Platz noch 25 s freihalten (Sperrbildschirm, Funkloch), dann erst entfernen
net.on("leave", (id) => {
  if (state.screen !== "lobby") return;
  renderLobby();
  setTimeout(() => {
    const ph = net.phone(id);
    if (state.screen === "lobby" && ph && !ph.online) { state.players = state.players.filter(p => p.dev !== id); renderLobby(); sendLobby(); }
  }, 25000);
});
function admitWaiting() {
  for (const id of waiting) if (net.phone(id)?.online && !state.players.find(p => p.dev === id) && state.players.length < 8) addPlayer(id);
  waiting.clear();
}
net.on("pick", (id, driver) => {
  const p = state.players.find(p => p.dev === id);
  if (!p) return;
  const di = DRIVERS.findIndex(d => d.id === driver);
  if (di < 0) return;
  const other = state.players.find(o => o !== p && o.di === di);
  // bereits fest gewaehlt -> Pech; nur vorbelegt (noch nicht bereit) -> der andere rutscht weiter
  if (other && other.ready) { net.send(id, { t: "toast", text: DRIVERS[di].name + " ist schon vergeben." }); sendLobby(); return; }
  p.di = di; p.ready = true; savePref(p); audio.sfx("confirm");
  if (other) other.di = freeDriver(di + 1, 1, other);
  renderLobby(); sendLobby();
});
function sendLobby() {
  for (const p of state.players) {
    if (!p.dev.startsWith("ph")) continue;
    net.send(p.dev, { t: "lobby", mine: DRIVERS[p.di]?.id, ready: p.ready,
      drivers: DRIVERS.map((d, i) => ({ id: d.id, name: d.name, car: d.car, color: d.hud, trait: d.trait || "", st: statLevels(d), portrait: d.portrait || "", taken: state.players.some(o => o !== p && o.di === i && o.ready) })) });
  }
}
if (MODE !== "join") net.start(); // sofort erreichbar (Handys springen vom Timtendo-Menue direkt hierher)
setInterval(() => { $("#netst").textContent = "Handy-Verbindung: " + net.status + (net.code ? " · Code " + net.code : ""); $("#netmsg").textContent = net.status === "bereit" ? "" : net.status; }, 500);

if (!(state.track >= 0 && state.track <= TRACKS.length)) state.track = 0;
if (!CLASSES[state.cls]) state.cls = "golf";
if (![2, 3, 5].includes(state.laps)) state.laps = 3;

// ---------------- Lobby
// Jedes Geraet bekommt beim naechsten Mal wieder seinen Fahrer (Handys ueber ihr Token, Tastatur/Controller ueber den Platz)
const PREF = (() => { try { return JSON.parse(localStorage.getItem("dskart_pref")) || {}; } catch (e) { return {}; } })();
const prefKey = (dev) => dev.startsWith("ph") ? "t:" + (net.phone(dev)?.token || dev) : dev;
function savePref(p) { const d = DRIVERS[p.di]; if (!d) return; PREF[prefKey(p.dev)] = d.id; try { localStorage.setItem("dskart_pref", JSON.stringify(PREF)); } catch (e) {} }
function freeDriver(from = 0, dir = 1, self = null) {
  for (let k = 0; k < DRIVERS.length; k++) {
    const i = ((from + k * dir) % DRIVERS.length + DRIVERS.length) % DRIVERS.length;
    if (!state.players.some(p => p !== self && p.di === i)) return i;
  }
  return 0;
}
function addPlayer(dev) {
  if (state.players.length >= 8) return;
  const want = DRIVERS.findIndex(d => d.id === PREF[prefKey(dev)]);
  const di = want >= 0 && !state.players.some(o => o.di === want) ? want : freeDriver(state.players.length);
  state.players.push({ dev, di, ready: false });
  audio.sfx("confirm");
  renderLobby();
}
function renderLobby() {
  const box = $("#slots");
  let html = "";
  const slots = Math.max(4, Math.min(8, state.players.length + 1));
  for (let i = 0; i < slots; i++) {
    const p = state.players[i];
    if (!p) { html += `<div class="slot"><div class="p">Spieler ${i + 1}</div><div class="small">frei</div></div>`; continue; }
    const d = DRIVERS[p.di];
    const name = p.dev.startsWith("ph") ? (net.phone(p.dev)?.name || "Handy") : devLabel(p.dev);
    html += `<div class="slot on ${p.ready ? "ready" : ""}" style="border-color:${p.ready ? "" : d.hud}">
      <div class="p" style="color:${d.hud}">P${i + 1}</div>
      ${d.portrait ? `<img src="${d.portrait}" alt="" style="width:92px;height:92px;object-fit:cover;border-radius:50%;border:3px solid ${d.hud};background:#0b1730">` : `<div class="swatch" style="background:${d.color}"></div>`}
      <div class="nm">${d.name}</div><div class="car">${d.car}</div>${d.trait ? `<div class="trait">${d.trait}</div>` : ""}${statBarsHTML(d)}
      <div class="dev">${name}${p.dev.startsWith("ph") ? (net.phone(p.dev)?.online ? (net.phone(p.dev).via === "relay" ? " ☁" : " 📶") : " · 📵 getrennt…") : ""}</div>
      <div class="arrows">${p.ready ? "✔ bereit" : p.dev.startsWith("ph") ? "wählt am Handy…" : "◀ ▶ wählen · OK"}</div></div>`;
  }
  box.innerHTML = html;
  if (MODE === "host") renderMHost();
}

// ---------------- Strecken-Auswahl
const TRACK_IMG = { schemmerhofen: "schemmerhofen", mcd: "maecces", baggersee: "baggersee" };
function renderSetup() {
  const f = state.focus;
  $("#trackCards").innerHTML = TRACKS.map((t, i) => `<div class="card ${state.track === i ? "sel" : ""} ${f.row === 0 && f.col === i ? "focus" : ""}" data-t="${i}">
    <div class="prev" style="background-image:url(img/tracks/${TRACK_IMG[t.id] || t.id}.jpg)"></div><div class="stripe" style="background:${t.color}"></div><div class="t">${t.name}</div><div class="s">${t.sub}</div></div>`).join("")
    + `<div class="card ${state.track === TRACKS.length ? "sel" : ""} ${f.row === 0 && f.col === TRACKS.length ? "focus" : ""}" data-t="${TRACKS.length}">
    <div class="prev" style="background-image:url(img/tracks/gp.jpg)"></div><div class="stripe" style="background:linear-gradient(90deg,#ffd23a,#e8412f,#39d4ff)"></div><div class="t">🏆 Grand Prix</div><div class="s">Alle ${TRACKS.length} Strecken hintereinander · Punkte · Siegerehrung</div></div>`;
  const cls = Object.entries(CLASSES);
  $("#clsBtns").innerHTML = cls.map(([k, c], i) => `<button class="btn ${state.cls === k ? "sel" : ""} ${f.row === 1 && f.col === i ? "focus" : ""}" data-c="${k}">${c.name} <span style="font-size:14px">(${c.sub})</span></button>`).join("");
  $("#lapBtns").innerHTML = [2, 3, 5].map((n, i) => `<button class="btn ${state.laps === n ? "sel" : ""} ${f.row === 2 && f.col === i ? "focus" : ""}" data-l="${n}">${n}</button>`).join("");
  const ql = Object.keys(QUALITY);
  $("#qBtns").innerHTML = ql.map((k, i) => `<button class="btn ${pipeline.level === k ? "sel" : ""} ${f.row === 3 && f.col === i ? "focus" : ""}" data-q="${k}">${QUALITY[k].name}</button>`).join("");
  $("#go").classList.toggle("focus", f.row === 4);
}
$("#trackCards").addEventListener("click", e => { const c = e.target.closest("[data-t]"); if (c) { state.track = +c.dataset.t; state.focus = { row: 0, col: state.track }; renderSetup(); } });
$("#clsBtns").addEventListener("click", e => { const c = e.target.closest("[data-c]"); if (c) { state.cls = c.dataset.c; renderSetup(); } });
$("#lapBtns").addEventListener("click", e => { const c = e.target.closest("[data-l]"); if (c) { state.laps = +c.dataset.l; renderSetup(); } });
$("#qBtns").addEventListener("click", e => { const c = e.target.closest("[data-q]"); if (c) { pipeline.setLevel(c.dataset.q); renderSetup(); } });
$("#go").onclick = () => startRace();
$("#toSetup").onclick = () => toSetup();
$("#toAudio").onclick = () => audioUI.open("lobby");
$("#homeBtn").onclick = () => goHome();
if (MODE) { const th = $("#ttHome"); if (th) th.onclick = (e) => { e.preventDefault(); goHome(); }; }
// ---------------- Einstellungen
const vol = (() => { try { return JSON.parse(localStorage.getItem("dskart_vol")) || { mus: 70, sfx: 80 }; } catch (e) { return { mus: 70, sfx: 80 }; } })();
function applyVol() { audio.ensure(); if (audio.musicBus) { audio.musicBus.gain.value = 0.32 * vol.mus / 100; audio.sfxBus.gain.value = 0.75 * vol.sfx / 100; } }
function renderSettings() {
  $("#sQ").innerHTML = Object.keys(QUALITY).map(k => `<button class="btn ${pipeline.level === k ? "sel" : ""}" data-q="${k}">${QUALITY[k].name}</button>`).join("");
  $("#sMus").value = vol.mus; $("#sSfx").value = vol.sfx;
  $("#sTest").textContent = FAMILY ? "👶 Kindermodus ✓" : "👶 Kindermodus";
  $("#sFps").textContent = showFps ? "FPS-Anzeige ✓" : "FPS-Anzeige";
  $("#sGpu").textContent = "Grafikkarte im Browser: " + (gpuShort || "unbekannt") + (SOFTWARE ? " ⚠️ ohne Hardwarebeschleunigung" : ONBOARD ? " ⚠️ Onboard-Grafik" : "");
}
$("#toSettings").onclick = () => { renderSettings(); show("settings"); };
$("#sBack").onclick = () => { show("lobby"); renderLobby(); };
$("#sQ").addEventListener("click", e => { const c = e.target.closest("[data-q]"); if (c) { pipeline.setLevel(c.dataset.q); renderSettings(); } });
for (const [id, k] of [["#sMus", "mus"], ["#sSfx", "sfx"]]) $(id).addEventListener("input", e => { vol[k] = +e.target.value; try { localStorage.setItem("dskart_vol", JSON.stringify(vol)); } catch (x) {} applyVol(); audio.sfx(k === "sfx" ? "pfand" : "select"); });
$("#sTest").onclick = () => setFamily(!FAMILY);
$("#kidBtn").textContent = FAMILY ? "👶 Kindermodus: an" : "👶 Kindermodus: aus"; $("#kidBtn").classList.toggle("on", FAMILY);
$("#kidBtn").onclick = (e) => { e.stopPropagation(); setFamily(!FAMILY); };
$("#sFps").onclick = () => { setFps(!showFps); renderSettings(); };
addEventListener("pointerdown", () => applyVol(), { once: true });

// bereit = alle verbundenen Spieler haben gewaehlt; getrennte Handys ohne Wahl werden dann weggelassen
const phoneGone = (q) => q.dev.startsWith("ph") && !net.phone(q.dev)?.online;
function lobbyReady() { return state.players.some(q => !phoneGone(q)) && state.players.every(q => q.ready || phoneGone(q)); }
function toSetup() {
  state.players = state.players.filter(q => q.ready || !phoneGone(q));
  if (!state.players.length) { addPlayer("kb1"); state.players[0].ready = true; }
  for (const p of state.players) p.ready = true;
  state.focus = { row: 0, col: state.track };
  show("setup"); renderSetup();
}

// ---------------- Rennen
const cache = {};
const TIPS = [
  "<b>Raketenstart:</b> Gas genau ab der „2“ halten – zu früh und der Motor säuft ab.",
  "<b>Driften:</b> Drift halten, bis 🔥🔥🔥 kommt – je länger, desto größer der Boost.",
  "<b>Windschatten:</b> Dicht hinter jemandem fahren lädt einen Gratis-Boost auf.",
  "<b>Sprünge:</b> In der Luft kurz Drift tippen = Trick = Boost bei der Landung.",
  "<b>Pfand:</b> Jede Flasche macht dich ein kleines bisschen schneller (bis 10 Stück).",
  "<b>Hinten liegen lohnt sich:</b> Wer weit zurück ist, bekommt die stärkeren Items.",
  "<b>Kamera:</b> Taste C, Controller-Select oder 🎥 am Handy wechselt die Ansicht.",
  "<b>Ruckelt es?</b> F3 zeigt FPS und welche Grafikkarte der Browser benutzt.",
  "<b>Handy weg?</b> Kein Stress – der Autopilot fährt weiter, bis du wieder da bist.",
  "<b>Fahrerwahl:</b> Tempo, Beschleunigung, Handling und Gewicht siehst du als Balken.",
  "<b>Letzte Runde:</b> Dann zählt jede Kurve – die schnellste Runde gibt eine Auszeichnung.",
];
async function startRace() {
  audio.ensure(); audio.sfx("confirm");
  show("load");
  $("#tip").innerHTML = "💡 " + TIPS[(Math.random() * TIPS.length) | 0];
  try { localStorage.setItem("dskart_setup", JSON.stringify({ track: state.track, cls: state.cls, laps: state.laps })); } catch (e) {}
  let ti = state.track;
  if (state.track === TRACKS.length) {
    if (!state.gp || state.gp.over) state.gp = { i: 0, pts: {}, over: false };
    ti = state.gp.i;
  } else state.gp = null;
  const def = TRACKS[ti];
  $("#loading").textContent = state.gp ? `Grand Prix · Rennen ${state.gp.i + 1}/${TRACKS.length}: ${def.name}` : "Lade Strecke…";
  try {
    cache[def.id] ||= await (await fetch(`data/${def.id}.json`)).json();
  } catch (e) { $("#loading").textContent = "Strecke konnte nicht geladen werden."; return; }
  await new Promise(r => setTimeout(r, 30));
  const sprites = {};
  // kleine Sprite-Texturen im Splitscreen ab 3 Spielern bzw. auf Niedrig/Mittel (Figuren sind dann eh klein im Bild)
  const lv = pipeline.level, small = lv === "low" || lv === "medium" || (lv !== "ultra" && state.players.length >= 3);
  await Promise.all(SPRITE_DRIVERS.map(id => loadSpriteSet(id, small).then(s => sprites[id] = s).catch(e => console.warn("Sprite fehlt", id, e))));
  if (state.race) { state.race.dispose(); state.race = null; }
  const players = state.players.map(p => ({ dev: p.dev, driver: DRIVERS[p.di].id }));
  state.race = new Race({ sprites, renderer, pipeline, hud, audio, net, inputs, def, data: cache[def.id], players, cls: state.cls, laps: state.laps, onEnd: showResults });
  window.__race = state.race;
  if (MODE === "host") {
    state.race.mirror = true;
    for (const r of state.race.racers) if (r.dev && net.phone(r.dev)?.pg === "kartm") { r.remoteAuth = true; net.send(r.dev, { t: "kstart", ti, cls: state.cls, laps: state.laps, players, you: r.dev, small }); }
    // nur die eigene Ansicht (Touch) - die anderen sehen das Rennen auf ihrem Handy
    state.race.humans = state.race.humans.filter(h => h.dev === "touch").concat(state.race.humans.filter(h => h.dev !== "touch" && !h.remoteAuth));
    state.race.cams = state.race.cams.slice(0, state.race.humans.length);
  }
  pipeline.setViews(Math.max(1, players.length));
  autoRes.reset(Math.max(1, players.length));
  if (new URLSearchParams(location.search).has("auto")) state.race.autopilot = true;
  show("race");
}

const GP_PTS = [15, 12, 10, 8, 6, 4, 2, 1];
const portraitOf = (id) => DRIVERS.find(d => d.id === id)?.portrait;
const avatar = (id, color, size = 34) => portraitOf(id) ? `<img src="${portraitOf(id)}" style="width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;vertical-align:middle;margin-right:8px;border:2px solid ${color}">` : `<span class="dot" style="background:${color};width:${size * 0.5}px;height:${size * 0.5}px"></span>`;
function showResults(res) {
  state.lastResults = res;
  admitWaiting();
  const fmt = (t) => t == null ? "–" : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}`;
  const best = res.find(r => r.human);
  const fl = Math.min(...res.map(r => r.bestLap ?? 1e9));
  const lapTd = (r) => `<td class="small" title="beste Runde">${r.bestLap == null ? "" : (r.bestLap === fl ? "⏱⭐ " : "⏱ ") + fmt(r.bestLap)}</td>`;
  $("#awards").innerHTML = (state.race?.awards?.() || []).map(a => `<div class="aw"><div class="k">${a.k}</div><div>${a.who}</div><div class="v">${a.v}</div></div>`).join("");
  if (state.gp) {
    const gp = state.gp;
    for (const r of res) gp.pts[r.driver] = (gp.pts[r.driver] || 0) + (GP_PTS[r.place - 1] || 0);
    const last = gp.i >= TRACKS.length - 1;
    const stand = Object.entries(gp.pts).sort((a, b) => b[1] - a[1]);
    $("#resTitle").textContent = `Grand Prix · Rennen ${gp.i + 1}/${TRACKS.length} · ${TRACKS[gp.i].name}`;
    $("#resTable").innerHTML = res.map(r => `<tr class="${r.human ? "me" : ""}"><td class="pl">${r.place}.</td><td>${avatar(r.driver, r.color)}${r.name}</td><td>${fmt(r.time)}</td>${lapTd(r)}<td style="color:#6aff7a">+${GP_PTS[r.place - 1] || 0}</td><td style="font-family:'Lilita One';font-size:24px">${gp.pts[r.driver]} P</td><td class="small">${stand.findIndex(s => s[0] === r.driver) + 1}. gesamt</td></tr>`).join("");
    RES_BTNS = last ? [["Siegerehrung 🏆", () => podium()]] : [["Nächstes Rennen ▶", () => { gp.i++; startRace(); }], ["Grand Prix abbrechen", () => { state.gp = null; show("setup"); renderSetup(); }]];
  } else {
    $("#resTitle").textContent = best ? (best.place === 1 ? `🏆 ${best.name} gewinnt!` : `${best.name}: ${best.place}. Platz`) : "Ergebnis";
    $("#resTable").innerHTML = res.map(r => `<tr class="${r.human ? "me" : ""}"><td class="pl">${r.place}.</td><td>${avatar(r.driver, r.color)}${r.name}</td><td class="small">${r.car}</td><td>${fmt(r.time)}</td>${lapTd(r)}<td class="small">${FAMILY ? "♻️" : "🍾"} ${(r.pfand * 0.25).toFixed(2).replace(".", ",")} €</td></tr>`).join("");
    RES_BTNS = SINGLE_BTNS;
  }
  state.focus = { row: 0, col: 0 };
  show("results"); renderResults();
}
function podium() {
  const gp = state.gp; gp.over = true;
  $("#awards").innerHTML = "";
  const stand = Object.entries(gp.pts).sort((a, b) => b[1] - a[1]);
  const D = (id) => DRIVERS.find(d => d.id === id);
  const top = [stand[1], stand[0], stand[2]].filter(Boolean);
  const h = { 0: 120, 1: 170, 2: 90 };
  $("#resTitle").textContent = `🏆 ${D(stand[0][0]).name} gewinnt den Grand Prix!`;
  $("#resTable").innerHTML = `<tr><td colspan="6"><div style="display:flex;align-items:flex-end;justify-content:center;gap:18px;padding:10px 0 4px">${top.map(([id, p]) => {
    const d = D(id), place = stand.findIndex(s => s[0] === id) + 1, idx = place === 1 ? 1 : place === 2 ? 0 : 2;
    return `<div style="text-align:center;width:150px">${avatar(id, d.hud, place === 1 ? 110 : 84)}<div style="font-family:'Lilita One';font-size:22px;margin-top:6px">${d.name}</div><div class="small">${p} Punkte</div>
      <div style="height:${h[idx]}px;margin-top:8px;border-radius:14px 14px 0 0;background:${place === 1 ? "linear-gradient(#ffe680,#d4a017)" : place === 2 ? "linear-gradient(#f2f5f8,#9aa6b2)" : "linear-gradient(#f0b27a,#a0602a)"};display:flex;align-items:flex-start;justify-content:center;font-family:'Lilita One';font-size:46px;color:#3a1a05;padding-top:8px">${place}</div></div>`;
  }).join("")}</div></td></tr>` + stand.slice(3).map(([id, p], i) => `<tr><td class="pl">${i + 4}.</td><td>${avatar(id, D(id).hud)}${D(id).name}</td><td colspan="4">${p} Punkte</td></tr>`).join("");
  audio.sfx("finish");
  RES_BTNS = [["Neuer Grand Prix", () => { state.gp = null; state.track = TRACKS.length; startRace(); }], ["Zum Menü", () => { state.gp = null; show("setup"); renderSetup(); }]];
  state.focus = { row: 0, col: 0 };
  renderResults();
}
const SINGLE_BTNS = [["Nochmal", () => startRace()], ["Andere Strecke", () => { show("setup"); state.focus = { row: 0, col: state.track }; renderSetup(); }], ["Fahrer wechseln", () => { for (const p of state.players) p.ready = false; show("lobby"); renderLobby(); }]];
let RES_BTNS = SINGLE_BTNS;
function renderResults() {
  $("#resBtns").innerHTML = RES_BTNS.map(([n], i) => `<button class="btn ${state.focus.col === i ? "focus" : ""}" data-i="${i}">${n}</button>`).join("");
}
$("#resBtns").addEventListener("click", e => { const b = e.target.closest("[data-i]"); if (b) RES_BTNS[+b.dataset.i][1](); });
const quitRace = () => { if (state.race) { state.race.dispose(); state.race = null; } audio.stopMusic(); };
// Zurueck zur Timtendo-Lobby (alle Handys kommen mit)
function goHome() {
  if (MODE === "host") { net.broadcast({ t: "go", game: "lobby" }); setTimeout(() => { location.href = "lobby.html?host=1" + (SLOT ? "&slot=" + SLOT : ""); }, 300); }
  else if (MODE === "join") location.href = "lobby.html?r=" + (new URLSearchParams(location.search).get("r") || "") + (SLOT ? "&slot=" + SLOT : "");
  else location.href = "./";
}
window.__goHome = goHome;
const PAUSE_BTNS = [["Weiter", () => resume()], ["Neustart", () => startRace()], ["Andere Strecke", () => { quitRace(); show("setup"); renderSetup(); }],
  ["Fahrer wechseln", () => { quitRace(); for (const p of state.players) p.ready = false; show("lobby"); renderLobby(); sendLobby(); }]];
if (MODE === "host") { SINGLE_BTNS.push(["🏠 Lobby", goHome]); PAUSE_BTNS.push(["🏠 Lobby", goHome]); }
function renderPause() { $("#pauseBtns").innerHTML = PAUSE_BTNS.map(([n], i) => `<button class="btn ${state.focus.col === i ? "focus" : ""}" data-i="${i}">${n}</button>`).join(""); }
$("#pauseBtns").addEventListener("click", e => { const b = e.target.closest("[data-i]"); if (b) PAUSE_BTNS[+b.dataset.i][1](); });
function pause() { if (!state.race) return; state.race.paused = true; audio.stopEngines(); state.focus = { row: 0, col: 0 }; show("pause"); renderPause(); }
function resume() { if (!state.race) return; state.race.paused = false; show("race"); }

// ---------------- Menue-Steuerung mit allen Geraeten
function menuInput() {
  const devs = inputs.devices();
  for (const dev of devs) {
    const e = inputs.edges(dev);
    if (state.screen === "title") {
      if (e.ok || e.start || e.up || e.down || e.left || e.right) { audio.ensure(); audio.sfx("confirm"); net.start(); show("lobby"); renderLobby(); return; }
    } else if (state.screen === "lobby") {
      const p = state.players.find(p => p.dev === dev);
      if (!p) {
        if (e.ok && !dev.startsWith("ph")) addPlayer(dev);
        if (e.cancel && dev === "kb1" && !state.players.length) show("title");
        continue;
      }
      if (dev.startsWith("ph")) { if (e.start && lobbyReady()) toSetup(); continue; }
      if (!p.ready) {
        if (e.left) { p.di = freeDriver(p.di - 1, -1, p); audio.sfx("select"); renderLobby(); sendLobby(); }
        if (e.right) { p.di = freeDriver(p.di + 1, 1, p); audio.sfx("select"); renderLobby(); sendLobby(); }
        if (e.ok) { p.ready = true; savePref(p); audio.sfx("confirm"); renderLobby(); sendLobby(); }
        if (e.cancel) { state.players = state.players.filter(q => q !== p); renderLobby(); sendLobby(); }
      } else {
        if (e.cancel) { p.ready = false; renderLobby(); sendLobby(); }
        if ((e.ok || e.start) && lobbyReady()) { toSetup(); return; }
      }
    } else if (state.screen === "setup") {
      const f = state.focus;
      const rowLen = [TRACKS.length + 1, 3, 3, 4, 1];
      if (e.up) { f.row = Math.max(0, f.row - 1); f.col = Math.min(f.col, rowLen[f.row] - 1); audio.sfx("select"); }
      if (e.down) { f.row = Math.min(4, f.row + 1); f.col = Math.min(f.col, rowLen[f.row] - 1); audio.sfx("select"); }
      if (e.left) { f.col = Math.max(0, f.col - 1); audio.sfx("select"); }
      if (e.right) { f.col = Math.min(rowLen[f.row] - 1, f.col + 1); audio.sfx("select"); }
      if (e.left || e.right || e.up || e.down) {
        if (f.row === 0) state.track = f.col;
        if (f.row === 1) state.cls = Object.keys(CLASSES)[f.col];
        if (f.row === 2) state.laps = [2, 3, 5][f.col];
        if (f.row === 3 && (e.left || e.right)) pipeline.setLevel(Object.keys(QUALITY)[f.col]);
      }
      if (e.ok || e.start) { if (f.row === 4 || e.start) { startRace(); return; } f.row++; f.col = 0; audio.sfx("confirm"); }
      if (e.cancel) { for (const p of state.players) if (!p.dev.startsWith("ph")) p.ready = false; show("lobby"); renderLobby(); return; }
      renderSetup();
    } else if (state.screen === "settings") {
      if (e.cancel) { $("#sBack").click(); return; }
    } else if (state.screen === "audio") {
      if (e.cancel && !audioUI.isRecording()) { $("#aBack").click(); return; }
    } else if (state.screen === "race" && state.race && state.race.replay) {
      if (e.ok || e.start || e.cancel || e.item) { state.race.skipReplay(); return; }
    } else if (state.screen === "race") {
      if (e.start && !dev.startsWith("kb")) { pause(); return; }
    } else if (state.screen === "pause" || state.screen === "results") {
      const btns = state.screen === "pause" ? PAUSE_BTNS : RES_BTNS;
      const f = state.focus;
      if (e.left || e.up) { f.col = Math.max(0, f.col - 1); audio.sfx("select"); }
      if (e.right || e.down) { f.col = Math.min(btns.length - 1, f.col + 1); audio.sfx("select"); }
      if (e.ok) { btns[f.col][1](); return; }
      if (e.start && state.screen === "pause") { resume(); return; }
      state.screen === "pause" ? renderPause() : renderResults();
    }
  }
}
addEventListener("keydown", (e) => {
  if (e.code === "Escape" && state.screen === "race") pause();
  else if (e.code === "Escape" && state.screen === "pause") resume();
});
$("#gl").addEventListener("click", () => { if (state.race && state.race.replay) state.race.skipReplay(); });
addEventListener("keydown", (e) => { if ((e.code === "Space" || e.code === "Enter") && state.race && state.race.replay) state.race.skipReplay(); });
$("#s-title").addEventListener("click", (event) => {
  if (event.target.closest("a")) return;
  audio.ensure();
  net.start();
  show("lobby");
  renderLobby();
});

audioUI = initAudioUI({ audio, net, show: (id) => { show(id); if (id === "lobby") renderLobby(); } });

// ---------------- Schleife
let last = performance.now();
let snapT = 0;
function frame(now) {
  const ms = now - last, dt = Math.min(0.05, ms / 1000); last = now;
  if (MODE !== "join") menuInput();
  if (MODE === "host" && state.race && state.race.mirror && now - snapT > 50) {
    snapT = now;
    const ids = state.race.racers.filter(r => r.remoteAuth).map(r => r.dev);
    if (ids.length) { const sn = state.race.mirrorSnap(); sn.fin = state.race.replay ? 1 : 0; for (const id of ids) net.send(id, sn); }
  }
  if (state.race && (state.screen === "race" || state.screen === "pause")) {
    const t0 = performance.now();
    state.race.update(dt);
    autoRes.begin();
    state.race.render(dt);
    autoRes.end();
    const cpu = performance.now() - t0;
    if (state.screen === "race") autoRes.tick(ms, cpu); else autoRes.poll();
    fpsTick(ms);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------------- Handy-Modus
// Lobby-Handy: eigene Handy-Oberflaeche statt der Fernseher-Ansicht (Fahrer, Mitfahrer, Strecke, Start)
var mhost = null;
function renderMHost() {
  if (!mhost) return;
  const me = state.players.find(p => p.dev === "touch");
  const takenBy = new Map(state.players.filter(p => p !== me && p.ready).map(p => [p.di, p]));
  const pname = (p) => p.dev === "touch" ? "Du" : p.dev.startsWith("ph") ? (net.phone(p.dev)?.name || "Handy") : devLabel(p.dev);
  const n = state.players.length;
  const tr = TRACKS.map((t, i) => [i, t.name, `img/tracks/${TRACK_IMG[t.id] || t.id}.jpg`]).concat([[TRACKS.length, "🏆 Grand Prix", "img/tracks/gp.jpg"]]);
  mhost.innerHTML = `<div class="mcard">
    <div class="mhead"><div class="mtitle">🏎️ DS-Kart</div><div class="mchip">Code <b>${net.code || "····"}</b></div></div>
    <div class="msec"><div class="mlbl">Dein Fahrer</div><div class="mgrid">${DRIVERS.map((d, i) => { const t = takenBy.get(i); return `<button class="mdrv ${me && me.di === i ? "mine" : ""} ${t ? "taken" : ""}" data-di="${i}" ${t ? "disabled" : ""}>${d.portrait ? `<img src="${d.portrait}" alt="">` : `<span style="background:${d.hud}"></span>`}<b>${d.name}</b><small>${t ? pname(t) : d.car}</small></button>`; }).join("")}</div></div>
    <div class="msec"><div class="mlbl">Fahrer im Rennen (${n})</div><div class="mplist">${state.players.map(p => { const d = DRIVERS[p.di], on = !p.dev.startsWith("ph") || net.phone(p.dev)?.online; return `<div class="mpl ${on ? "" : "off"}">${d.portrait ? `<img src="${d.portrait}" alt="" style="border-color:${d.hud}">` : ""}<div><b>${pname(p)}</b><small>${d.name} · ${p.ready ? "✔ bereit" : "wählt noch…"}${on ? "" : " · getrennt"}</small></div></div>`; }).join("")}</div>
      <div class="small" style="margin-top:6px">Freie Plätze fahren Computer-Gegner. Neue Leute kommen mit dem Code <b>${net.code || ""}</b> über die Timtendo-Lobby dazu.</div></div>
    <div class="msec"><div class="mlbl">Strecke</div><div class="mtracks">${tr.map(([i, nm, img]) => `<button class="mtr ${state.track === i ? "sel" : ""}" data-t="${i}" style="background-image:url(${img})"><b>${nm}</b></button>`).join("")}</div></div>
    <div class="msec mrow2"><div><div class="mlbl">Klasse</div><div class="mseg">${Object.entries(CLASSES).map(([k, c]) => `<button class="${state.cls === k ? "sel" : ""}" data-c="${k}">${c.name}</button>`).join("")}</div></div>
      <div><div class="mlbl">Runden</div><div class="mseg">${[2, 3, 5].map(l => `<button class="${state.laps === l ? "sel" : ""}" data-l="${l}">${l}</button>`).join("")}</div></div></div>
    <button class="btn mgo" id="mstart">▶ Rennen starten</button>
    <div class="mrow2"><button class="btn malt" id="mkid">👶 Kindermodus: ${FAMILY ? "an" : "aus"}</button><button class="btn malt" id="mhome">🏠 Timtendo-Lobby</button></div>
  </div>`;
}
function mhostClick(e) {
  const b = e.target.closest("button"); if (!b || b.disabled) return;
  audio.ensure();
  const me = state.players.find(p => p.dev === "touch");
  if (b.dataset.di !== undefined && me) {
    const di = +b.dataset.di, other = state.players.find(o => o !== me && o.di === di && !o.ready);
    me.di = di; me.ready = true; savePref(me); audio.sfx("confirm");
    if (other) other.di = freeDriver(di + 1, 1, other);
    renderLobby(); sendLobby(); return;
  }
  if (b.dataset.t !== undefined) { state.track = +b.dataset.t; audio.sfx("select"); renderMHost(); return; }
  if (b.dataset.c) { state.cls = b.dataset.c; audio.sfx("select"); renderMHost(); return; }
  if (b.dataset.l) { state.laps = +b.dataset.l; audio.sfx("select"); renderMHost(); return; }
  if (b.id === "mstart") { state.players = state.players.filter(q => q.ready || !phoneGone(q)); for (const p of state.players) p.ready = true; startRace(); return; }
  if (b.id === "mhome") { goHome(); return; }
  if (b.id === "mkid") { setFamily(!FAMILY); return; }
}
if (MODE) document.body.classList.add("phonemode");
if (MODE === "host") {
  mhost = document.createElement("div"); mhost.id = "mclient"; mhost.className = "host"; document.body.append(mhost);
  mhost.addEventListener("click", mhostClick);
  net.on("ready", () => { if (state.screen === "lobby" || state.screen === "setup") renderMHost(); });
  // dieses Handy spielt per Touch mit und ist die Lobby
  setTimeout(() => { show("lobby"); if (!state.players.find(p => p.dev === "touch")) addPlayer("touch"); renderLobby(); }, 300);
}
if (MODE === "join") {
  const qsM = new URLSearchParams(location.search), code = (qsM.get("r") || "").toUpperCase();
  const getN = (k) => { try { return JSON.parse(localStorage.getItem(k)) || ""; } catch (e) { return ""; } };
  let myName = getN("tt_name" + SLOT) || getN("tt_name") || getN("dsk2_name") || "";
  const ov = document.createElement("div"); ov.id = "mclient"; ov.className = "on";
  document.body.append(ov);
  const BITS = ["gas", "brake", "drift", "item", "back", "up", "down", "left", "right", "ok", "cancel", "start", "cam"];
  let link = null, seq = 0, lastKey = "", lastSend = 0, lobby = null;
  const render = (html) => { ov.innerHTML = `<div class="mcard"><div class="mtitle">🏎️ DS-Kart · Handy-Rennen</div>${html}</div>`; };
  const askName = () => {
    render(`<div class="small">Raum-Code <b>${code}</b></div><input id="mname" maxlength="14" placeholder="Dein Name" value="${myName}"><button class="btn" id="mgo">Mitfahren</button><div class="small" id="mmsg"></div>`);
    $("#mgo").onclick = () => { const n = $("#mname").value.trim().slice(0, 14); if (!n) return; myName = n; try { localStorage.setItem("dsk2_name", JSON.stringify(n)); } catch (e) {} connect(); };
  };
  const connect = () => {
    render(`<div class="small">Verbinde mit ${code} …</div>`);
    link = new PhoneLink({ getCode: () => code, getName: () => myName, tokenKey: "dskm_token" + SLOT, page: "kartm", onStatus: (t, ok) => { const e = document.querySelector("#mnet"); if (e) e.textContent = t; }, onMsg });
    link.start();
    setInterval(sendInput, 50);
  };
  const sendInput = () => {
    if (!link || !link.open) return;
    const s = inputs.read("touch"); let b = 0; BITS.forEach((k, i) => { if (s[k]) b |= 1 << i; });
    const key = b + "|" + s.steer.toFixed(2), now = performance.now();
    if (key === lastKey && now - lastSend < 100) return;
    lastKey = key; lastSend = now; link.send({ t: "s", b, x: +s.steer.toFixed(3), n: ++seq });
  };
  function renderPick() {
    if (!lobby) { render(`<div class="small" id="mnet">verbunden</div><div class="small">Warte auf das Lobby-Handy …</div>`); return; }
    render(`<div class="small" id="mnet">verbunden</div><div class="small">${lobby.ready ? "✔ Bereit – warte auf den Start …" : "Wähl deinen Fahrer:"}</div><div class="mgrid">${lobby.drivers.map(d => `<button class="mdrv ${d.id === lobby.mine ? "mine" : ""} ${d.taken ? "taken" : ""}" data-d="${d.id}" ${d.taken ? "disabled" : ""}>${d.portrait ? `<img src="${d.portrait}" alt="">` : `<span style="background:${d.color}"></span>`}<b>${d.name}</b><small>${d.taken ? "vergeben" : d.car}</small></button>`).join("")}</div>`);
    ov.querySelectorAll("[data-d]").forEach(b => b.onclick = () => link.send({ t: "pick", driver: b.dataset.d }));
  }
  async function startMirror(m) {
    render(`<div class="small">Lade Strecke …</div>`);
    const def = TRACKS[m.ti];
    cache[def.id] ||= await (await fetch(`data/${def.id}.json`)).json();
    const sprites = {};
    await Promise.all(SPRITE_DRIVERS.map(id => loadSpriteSet(id, true).then(s => sprites[id] = s).catch(() => {})));
    if (state.race) { state.race.dispose(); state.race = null; }
    const players = m.players.map(p => ({ dev: p.dev === m.you ? "touch" : "remote:" + p.dev, driver: p.driver }));
    const race = new Race({ sprites, renderer, pipeline, hud, audio, net, inputs, def, data: cache[def.id], players, cls: m.cls, laps: m.laps, onEnd: (res) => { showResults(res); $("#resBtns").innerHTML = `<div class="small">Das Lobby-Handy entscheidet, wie's weitergeht …</div>`; } });
    mirrorInit(race, race.racers.findIndex(r => r.dev === "touch"));
    race.update = (dt) => mirrorUpdate(race, dt, (msg) => link.send(msg), () => inputs.read("touch"));
    state.race = race; window.__race = race;
    pipeline.setViews(1); autoRes.reset(1);
    show("race");
  }
  function onMsg(m) {
    if (m.t === "lobby") { lobby = m; if (state.screen !== "race") renderPick(); }
    else if (m.t === "mode") { if (m.m === "pick") { show("mobile"); renderPick(); } else if (m.m === "menu" && state.screen !== "race" && state.screen !== "results") { show("mobile"); render(`<div class="small">Das Lobby-Handy wählt gerade die Strecke …</div>`); } }
    else if (m.t === "kstart") startMirror(m);
    else if (m.t === "ks" && state.race && state.race.mirrorClient) { mirrorApply(state.race, m); if (m.fin && !state.race.replay && !state.race.ended) state.race.finish(); }
    else if (m.t === "full") render(`<div class="small">${m.why === "race" ? "Gerade läuft ein Rennen – du fährst im nächsten mit." : "Schon 8 Fahrer drin."}</div>`);
    else if (m.t === "rumble" && navigator.vibrate) navigator.vibrate(m.ms);
    else if (m.t === "go" && m.game !== "kart") {
      render(`<div class="small">Es geht weiter …</div>`);
      const sl = SLOT ? "&slot=" + SLOT : "";
      setTimeout(() => {
        if (m.game === "lobby") location.href = "lobby.html?r=" + code + sl;
        else if (m.game === "werwars") { try { localStorage.setItem("ww_code", JSON.stringify(code)); localStorage.setItem("ww_name" + SLOT, JSON.stringify(myName)); localStorage.setItem("ww_joinedAt" + SLOT, JSON.stringify(Date.now())); localStorage.setItem("ww_hostMode" + SLOT, "false"); } catch (e) {} location.href = "werwars/handy.html?r=" + code + sl; }
        else if (m.game === "hub") location.href = "hub.html?r=" + code;
      }, m.game === "lobby" ? 1600 : 900);
    }
  }
  show("mobile");
  if (myName && code) connect(); else askName();
}

window.__show = (id) => { show(id); if (id === "setup") renderSetup(); }; // Test
// Test-Hook: ?test=track,players  (z.B. ?test=0,1)
const qs = new URLSearchParams(location.search);
if (qs.has("test")) {
  const [t, n] = qs.get("test").split(",").map(Number);
  state.track = t || 0;
  for (let i = 0; i < (n || 1); i++) state.players.push({ dev: ["kb1", "kb2", "gp0", "gp1"][i] || "test" + i, di: i, ready: true });
  if (qs.has("drv")) { const di = DRIVERS.findIndex(d => d.id === qs.get("drv")); if (di >= 0) state.players[0].di = di; } // z.B. &drv=aileen
  if (qs.has("cls")) state.cls = qs.get("cls");
  if (qs.has("laps")) state.laps = +qs.get("laps");
  startRace();
}

// Test-Hook: ?at=0.4 setzt Spieler 1 an diese Stelle der Strecke (Anteil der Runde)
if (qs.has("at")) {
  const wait = setInterval(() => {
    const r = state.race;
    if (!r) return;
    clearInterval(wait);
    const h = r.humans[0];
    h.place_on_grid(r.track, parseFloat(qs.get("at")) * r.track.L, 0);
    h.total = 0; r.countdown = 0.01;
  }, 50);
}

// Titelbild: echtes Logo, falls vorhanden (sonst Text-Logo)
{
  const img = document.querySelector("#logoImg");
  if (FAMILY) img.removeAttribute("src");
  const ok = () => { document.querySelector("#s-title").classList.add("hasLogo"); document.querySelector(".logoWrap").style.setProperty("--logo-mask", `url(${img.src}) center/contain no-repeat`); };
  if (img.complete && img.naturalWidth) ok(); else img.addEventListener("load", ok);
}
