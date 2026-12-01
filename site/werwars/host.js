// "Wer war's?" – Fernseher: Lobby, Meetings, Ergebnis. Die Logik steckt in engine.js.
import { Net } from "../js/net.js";
import { MAPS, buildMap, renderMap, loadMapAssets } from "./maps.js";
import { loadAvatars, bustCanvas, avatarOf } from "./chars.js";
import { createEngine } from "./engine.js";

const $ = (s) => document.querySelector(s);
const TEST = new URLSearchParams(location.search).has("test");
// gemeinsamer Raum-Code mit dem Timtendo-Menue: Handys, die dort schon verbunden sind, wechseln automatisch mit
const net = new Net({ key: "tt_code" });
const E = createEngine({ net, test: TEST, ui: { lobby: renderLobby, meet: renderMeet, over: renderOver, show, sfx, flash } });
const G = E.G, SET = E.SET;
const players = () => E.players();

net.on("ready", (code) => {
  $("#code").textContent = code;
  const url = net.joinUrl("handy.html");
  $("#joinurl").textContent = url.replace(/^https?:\/\//, "");
  try { const q = qrcode(0, "M"); q.addData(url); q.make(); $("#qr").innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); } catch (e) {}
  // Handys, die am Timtendo-Menue haengen, hierher holen
  net.broadcast({ t: "go", game: "werwars" });
});
net.start();
setInterval(() => { $("#netst").textContent = "Handy-Verbindung: " + net.status + (net.code ? " · Code " + net.code : ""); }, 600);

function show(id) { for (const s of document.querySelectorAll(".scr")) s.classList.toggle("on", s.id === "s-" + id); document.body.dataset.scr = id; }
function flash(text) { const n = $("#flash"); n.textContent = text; n.classList.add("on"); clearTimeout(flash.t); flash.t = setTimeout(() => n.classList.remove("on"), 2600); }

function renderLobby() {
  if (G.phase !== "lobby") return;
  const ps = players();
  const box = $("#plist"); box.innerHTML = "";
  for (let i = 0; i < Math.max(8, ps.length); i++) {
    const p = ps[i], d = document.createElement("div");
    d.className = "pl" + (p ? " on" : "") + (p && !E.online(p) ? " off" : "");
    if (p) { d.append(bustCanvas(p.av, 64)); const n = document.createElement("div"); n.className = "n"; n.textContent = p.name; d.append(n); const a = document.createElement("div"); a.className = "a"; a.textContent = avatarOf(p.av).name; d.append(a); }
    else d.innerHTML = `<div class="free">frei</div>`;
    box.append(d);
  }
  $("#maps").innerHTML = MAPS.map((m, i) => `<div class="mcard ${SET.map === i ? "sel" : ""}" data-i="${i}" style="--c:${m.color}"><canvas data-m="${i}"></canvas><b>${m.name}</b><span>${m.sub}</span></div>`).join("");
  document.querySelectorAll("#maps canvas").forEach(c => mapThumb(c, +c.dataset.m));
  const opt = (k, vals, fmt) => `<div class="opt${fmt.exp ? " exp" : ""}"><span>${fmt.label}</span>${vals.map(v => `<button class="${SET[k] === v ? "sel" : ""}" data-k="${k}" data-v="${v}">${fmt.f(v)}</button>`).join("")}</div>`;
  const yn = (v) => v ? "an" : "aus";
  $("#opts").innerHTML =
    opt("moles", [0, 1, 2, 3], { label: "Verräter", f: v => v === 0 ? "Auto" : v }) +
    opt("tasks", [3, 5, 7], { label: "Aufgaben", f: v => v }) +
    opt("cd", [20, 30, 45], { label: "Kill-Abklingzeit", f: v => v + " s" }) +
    opt("talk", [30, 45, 90], { label: "Diskussion", f: v => v + " s" }) +
    opt("vote", [20, 30, 60], { label: "Abstimmen", f: v => v + " s" }) +
    opt("vision", [0.75, 1, 1.25], { label: "Sicht", f: v => v < 1 ? "klein" : v > 1 ? "weit" : "normal" }) +
    opt("confirm", [true, false], { label: "Rolle beim Rauswurf zeigen", f: v => v ? "ja" : "nein" }) +
    opt("blood", [true, false], { label: "🩸 Blut", f: yn }) +
    opt("mode3d", [false, true], { label: "🧪 3D-Ego-Sicht mit Taschenlampe", f: yn, exp: true }) +
    opt("facecam", [false, true], { label: "🧪 Facecam aufs Gesicht", f: yn, exp: true }) +
    opt("voice", [false, true], { label: "🧪 Sprachchat nach Nähe", f: yn, exp: true });
  const need = E.minPlayers - ps.length;
  $("#startBtn").disabled = need > 0;
  $("#startBtn").textContent = need > 0 ? `Noch ${need} Spieler…` : "▶ Runde starten";
}
const thumbs = {}; let MAP_A = null;
loadMapAssets("assets/").then(a => { MAP_A = a; for (const k in thumbs) delete thumbs[k]; renderLobby(); });
function mapThumb(c, i) {
  if (!thumbs[i]) thumbs[i] = renderMap(buildMap(MAPS[i]), 10, MAP_A);
  const im = thumbs[i]; c.width = im.width; c.height = im.height; c.getContext("2d").drawImage(im, 0, 0);
}
$("#maps").addEventListener("click", (e) => { const c = e.target.closest("[data-i]"); if (c) E.setSet("map", +c.dataset.i); });
$("#opts").addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (!b) return; const v = b.dataset.v; E.setSet(b.dataset.k, v === "true" ? true : v === "false" ? false : +v); });
$("#startBtn").onclick = () => E.start();
$("#againBtn").onclick = () => E.toLobby();

// Meeting-Bildschirm
function renderMeet() {
  const M = G.meet; if (!M) return;
  const by = G.players.get(M.by);
  $("#mtitle").textContent = M.kind === "report" ? "🚨 Leiche gefunden!" : "🔔 Notfall-Meeting!";
  $("#msub").textContent = M.kind === "report" ? `${by?.name} hat ${avatarOf(M.bodyAv).name} gefunden.` : `${by?.name} hat die ${G.map.def.bell.n} geläutet.`;
  const g = $("#mgrid"); g.innerHTML = "";
  for (const p of players()) {
    const fresh = M.dead && M.dead.includes(p.id);
    const d = document.createElement("div"); d.className = "mp" + (p.alive ? "" : " dead") + (M.votes.has(p.id) ? " voted" : "");
    d.append(bustCanvas(p.av, 70, { dead: !p.alive }));
    const n = document.createElement("div"); n.className = "n"; n.textContent = p.name + (fresh ? " ✝" : ""); d.append(n);
    if (M.stage === "result" && M.result) { const v = document.createElement("div"); v.className = "vs"; for (const voter of (M.result.votes[p.id] || [])) v.append(bustCanvas(G.players.get(voter).av, 18)); d.append(v); }
    g.append(d);
  }
  const skip = $("#mskip"); skip.innerHTML = "";
  if (M.stage === "result" && M.result) for (const voter of (M.result.votes.skip || [])) skip.append(bustCanvas(G.players.get(voter).av, 18));
  const R = M.result;
  $("#mstage").innerHTML = M.stage === "talk" ? `🗣️ Diskutiert! Abstimmung in <b>${Math.max(0, Math.ceil(M.end - G.t))} s</b>`
    : M.stage === "vote" ? `🗳️ Abstimmen am Handy! Noch <b>${Math.max(0, Math.ceil(M.end - G.t))} s</b> · ${M.votes.size}/${players().filter(p => p.alive).length} haben gewählt`
    : !R.out ? (R.tie ? "⚖️ Gleichstand – niemand fliegt raus." : "🤷 Übersprungen – niemand fliegt raus.")
    : `👋 <b>${R.name}</b> fliegt raus.` + (R.confirm ? (R.wasMole ? ` <span class="red">${R.name} war ein Verräter!</span>` : ` ${R.name} war <u>kein</u> Verräter.`) : "") + (R.confirm ? `<br><small>${R.molesLeft === 0 ? "Kein Verräter mehr übrig." : `Noch ${R.molesLeft} Verräter übrig.`}</small>` : "");
}
setInterval(() => { if (G.phase === "meet" && G.meet && G.meet.stage !== "result") renderMeet(); }, 500);

function renderOver() {
  const O = G.over;
  $("#otitle").textContent = O.win === "team" ? "🎉 Die Crew gewinnt!" : "🔪 Die Verräter gewinnen!";
  $("#otitle").className = O.win === "team" ? "blue" : "red";
  $("#owhy").textContent = O.why;
  const g = $("#ogrid"); g.innerHTML = "";
  for (const p of players()) {
    const d = document.createElement("div"); d.className = "mp" + (p.role === "mole" ? " mole" : "");
    d.append(bustCanvas(p.av, 76, { dead: !p.alive, ring: p.role === "mole" ? "#ff4a3d" : "#5aa0ff" }));
    const n = document.createElement("div"); n.className = "n"; n.textContent = p.name; d.append(n);
    const r = document.createElement("div"); r.className = "r"; r.textContent = p.role === "mole" ? "Verräter" : `Crew · ${p.done.size}/${p.tasks.length} Aufgaben`; d.append(r);
    g.append(d);
  }
}

// ---------------- Fernseher waehrend der Runde: so wenig wie moeglich
const cv = $("#tv"), g = cv.getContext("2d");
function resize() { cv.width = innerWidth * Math.min(2, devicePixelRatio || 1); cv.height = innerHeight * Math.min(2, devicePixelRatio || 1); }
addEventListener("resize", resize); resize();
const BG = new Image(); BG.src = "assets/bg/werwars_bg.jpg";
function frame(t) {
  requestAnimationFrame(frame);
  if (!G.map || (G.phase !== "play" && G.phase !== "intro" && G.phase !== "meet")) return;
  const W = cv.width, H = cv.height, dpr = cv.width / innerWidth;
  g.fillStyle = "#06080f"; g.fillRect(0, 0, W, H);
  if (BG.complete && BG.naturalWidth) { const k = Math.max(W / BG.width, H / BG.height); g.globalAlpha = 0.22; g.drawImage(BG, (W - BG.width * k) / 2, (H - BG.height * k) / 2, BG.width * k, BG.height * k); g.globalAlpha = 1; }
  if (G.phase === "meet") return;
  g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `${64 * dpr}px "Lilita One", Nunito, sans-serif`; g.fillStyle = "rgba(255,207,58,.85)"; g.fillText("Wer war's?", W / 2, H / 2 - 40 * dpr);
  const dots = ".".repeat(1 + Math.floor(t / 600) % 3);
  bigText(G.phase === "intro" ? "Schaut auf eure Handys – wer ist der Verräter? 🤫" : "Runde läuft – Augen aufs Handy" + dots, W / 2, H / 2 + 30 * dpr, "rgba(238,242,248,.8)", dpr, 0.9);
  g.font = `800 ${16 * dpr}px Nunito, Arial`; g.fillStyle = "rgba(160,175,200,.6)"; g.fillText(G.map.def.name + " · Code " + (net.code || "") + " (wieder rein: QR in der Lobby)", W / 2, H - 40 * dpr);
}
function bigText(s, x, y, col, dpr, k = 1) { g.font = `900 ${28 * dpr * k}px Nunito, Arial`; const w = g.measureText(s).width; if (w > cv.width * 0.94) { k *= cv.width * 0.94 / w; g.font = `900 ${28 * dpr * k}px Nunito, Arial`; } g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 7 * dpr; g.strokeStyle = "rgba(0,0,0,.8)"; g.lineJoin = "round"; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); }
requestAnimationFrame(frame);

// ---------------- Klaenge (eigene Synth-Toene)
let ac = null;
function tone(f, d, at = 0, type = "triangle", vol = 0.15, slide = 0) {
  try { ac ||= new AudioContext(); } catch (e) { return; }
  if (ac.state === "suspended") ac.resume();
  const o = ac.createOscillator(), gn = ac.createGain(), t0 = ac.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t0 + d);
  gn.gain.setValueAtTime(vol, t0); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + d); o.connect(gn); gn.connect(ac.destination); o.start(t0); o.stop(t0 + d + 0.02);
}
function sfx(k) {
  switch (k) {
    case "start": [392, 523, 659].forEach((f, i) => tone(f, 0.25, i * 0.18, "sine", 0.14)); break;
    case "bell": for (let i = 0; i < 3; i++) { tone(1320, 0.5, i * 0.35, "sine", 0.18); tone(1980, 0.3, i * 0.35, "sine", 0.06); } break;
    case "report": for (let i = 0; i < 4; i++) tone(i % 2 ? 520 : 780, 0.16, i * 0.17, "square", 0.08); break;
    case "vote": tone(880, 0.08, 0, "sine", 0.1); break;
    case "drum": for (let i = 0; i < 10; i++) tone(90 + (i % 2) * 10, 0.09, i * 0.09, "triangle", 0.2); break;
    case "winTeam": [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, i * 0.15, "triangle", 0.15)); break;
    case "winMole": [392, 370, 349, 262].forEach((f, i) => tone(f, 0.35, i * 0.2, "sawtooth", 0.08)); break;
  }
}

loadAvatars("sprites/").then(() => renderLobby());
show("lobby"); renderLobby();
addEventListener("pointerdown", () => { try { ac ||= new AudioContext(); ac.resume(); } catch (e) {} }, { once: true });
addEventListener("keydown", (e) => {
  if (e.code === "Enter" && G.phase === "lobby") E.start(); else if (e.code === "Enter" && G.phase === "over") E.toLobby();
  else if (e.code === "Escape" && G.phase === "lobby") location.href = "../";
});
window.__ww = G; window.__E = E;
