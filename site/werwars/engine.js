// "Wer war's?" – Spiellogik (laeuft auf dem PC/Fernseher ODER auf einem Handy, das die Lobby aufmacht).
// Kein DOM hier drin: die Oberflaeche haengt sich ueber ui-Callbacks an.
import { MAPS, buildMap, lineOfSight, nearestFree, updateMovers } from "./maps.js";
import { AVATARS } from "./chars.js";

export const RANGE = { kill: 1.7, report: 2.6, use: 2.0, bell: 2.2, hatch: 1.6, hide: 1.8, cams: 2.0 };
export const SET_DEF = { map: 0, moles: 0, tasks: 5, cd: 30, talk: 45, vote: 30, vision: 1, confirm: true, blood: true, mode3d: false, facecam: false, voice: false };
export const INTRO = 9; // s: Countdown (3) + Rolle (4.5) + "Los!" (1.5)

export function createEngine({ net, test = false, ui = {}, storeKey = "werwars_set", game = "werwars" }) {
  const SET = { ...SET_DEF };
  try { Object.assign(SET, JSON.parse(localStorage.getItem(storeKey)) || {}); } catch (e) {}
  const saveSet = () => { try { localStorage.setItem(storeKey, JSON.stringify(SET)); } catch (e) {} };
  const call = (k, ...a) => { try { ui[k] && ui[k](...a); } catch (e) { console.warn(e); } };
  const minPlayers = test ? 2 : 4;

  const G = { phase: "lobby", players: new Map(), map: null, bodies: [], sab: null, sabCd: 0, doorCd: 0, doors: new Map(), meet: null, over: null, t: 0, bellCd: 0, introT: 0, faceT: new Map() };
  function player(id) {
    let p = G.players.get(id);
    if (!p) {
      const used = new Set([...G.players.values()].map(q => q.av));
      const av = (AVATARS.find(a => !used.has(a.id)) || AVATARS[0]).id;
      p = { id, name: "Handy", av, role: "team", alive: true, x: 0, y: 0, f: 1, mv: 0, tasks: [], done: new Set(), bellLeft: 1, killCd: 0, spect: false, vent: -1, hide: -1, cams: false, vpeer: null };
      G.players.set(id, p);
    }
    return p;
  }
  const players = () => [...G.players.values()].filter(p => !p.spect);
  const online = (p) => !!net.phone(p.id)?.online;
  const send = (p, m) => net.send(p.id, m);
  const sendAll = (m) => { for (const p of G.players.values()) send(p, m); };
  const pubPlayers = () => players().map(p => ({ id: p.id, name: p.name, av: p.av }));
  const def = () => MAPS[SET.map] || MAPS[0];

  net.on("join", (id) => {
    const pg = net.phone(id).pg;
    if (pg && pg !== game) { net.send(id, { t: "go", game }); return; }
    const p = player(id);
    p.name = net.phone(id).name || p.name;
    if (G.phase === "lobby") p.spect = false;
    else if (!p.tasks.length && p.role === "team" && !p.inRound) p.spect = true;
    resync(p);
    call("lobby");
  });
  net.on("leave", () => call("lobby"));
  net.on("msg", (id, m) => { const p = G.players.get(id); if (p) onMsg(p, m); });

  function resync(p) {
    if (G.phase === "lobby") { lobbyBroadcast(); return; }
    if (p.spect) { send(p, { t: "spect", text: "Es läuft gerade eine Runde – du bist in der nächsten dabei." }); return; }
    send(p, startMsg(p));
    if (p.vent >= 0) send(p, ventMsg(p));
    if (p.hide >= 0) send(p, { t: "hide", i: p.hide });
    if (G.phase === "meet") send(p, meetMsg());
    if (G.phase === "over") send(p, G.over);
    vpeersBroadcast();
  }
  const near = (p, q, r) => Math.hypot(p.x - q.x, p.y - q.y) <= r;

  function onMsg(p, m) {
    switch (m.t) {
      case "av": if (G.phase === "lobby" && AVATARS.some(a => a.id === m.av) && !players().some(q => q !== p && q.av === m.av)) { p.av = m.av; lobbyBroadcast(); call("lobby"); } break;
      case "start": if (G.phase === "lobby") startGame(); else if (G.phase === "over") toLobby(); break;
      case "pos":
        if (G.phase !== "play" && G.phase !== "intro") break;
        if (p.vent >= 0 || p.hide >= 0) break; // im Schacht / Versteck bestimmt der PC die Position
        if (typeof m.x === "number" && typeof m.y === "number" && m.x > 0 && m.y > 0 && m.x < G.map.W && m.y < G.map.H) { p.x = m.x; p.y = m.y; p.f = m.f > 0 ? 1 : -1; p.mv = m.mv ? 1 : 0; p.busy = !!m.busy; }
        break;
      case "done": {
        if (G.phase !== "play" || p.role !== "team" || !p.tasks.includes(m.id) || p.done.has(m.id)) break;
        const t = G.map.tasks.find(t => t.id === m.id);
        if (t && near(p, t, RANGE.use + 1.4)) { p.done.add(m.id); checkWin(); }
        break;
      }
      case "kill": {
        if (G.phase !== "play" || p.role !== "mole" || !p.alive || p.killCd > 0 || p.vent >= 0) break;
        const v = G.players.get(m.who);
        if (!v || !v.alive || v.role === "mole" || v.spect || v.vent >= 0 || !near(p, v, RANGE.kill + 0.4)) break;
        if (v.hide >= 0) { const h = G.map.def.hides[v.hide]; v.x = h.ex; v.y = h.ey; v.hide = -1; }
        v.alive = false; v.killedBy = p.av; v.cams = false;
        G.bodies.push({ id: v.id, av: v.av, x: v.x, y: v.y, t: G.t });
        p.killCd = SET.cd;
        send(v, { t: "dead", by: p.av, fx: true });
        send(p, { t: "killfx", v: v.av, k: p.av });
        checkWin();
        break;
      }
      case "report": {
        if (G.phase !== "play" || !p.alive) break;
        const b = G.bodies.find(b => b.id === m.who);
        if (b && near(p, b, RANGE.report + 0.6)) startMeeting("report", p, b);
        break;
      }
      case "bell": {
        const bell = G.map.def.bell;
        if (G.phase !== "play" || !p.alive || p.bellLeft <= 0 || G.bellCd > 0 || (G.sab && G.sab.k === "crit")) { if (G.bellCd > 0) send(p, { t: "toast", text: `Glocke geht erst in ${Math.ceil(G.bellCd)} s` }); break; }
        if (!near(p, bell, RANGE.bell + 0.6)) break;
        p.bellLeft--; startMeeting("bell", p, null);
        break;
      }
      case "sab": {
        if (G.phase !== "play" || p.role !== "mole" || !p.alive) break;
        if (m.k === "doors") {
          if (G.doorCd > 0) break;
          const ids = G.map.doors.filter(d => d.rooms.includes(+m.room)).map(d => d.id);
          if (!ids.length) break;
          for (const id of ids) G.doors.set(id, G.t + 10);
          G.doorCd = 22; syncDoors();
          break;
        }
        if (G.sab || G.sabCd > 0) break;
        if (m.k === "lights") G.sab = { k: "lights" };
        else if (m.k === "crit") G.sab = { k: "crit", t: 45, a: new Set(), b: new Set() };
        break;
      }
      case "fixLights": {
        const f = G.map.def.fuse;
        if (G.sab?.k === "lights" && (p.alive || p.role === "team") && near(p, f, RANGE.use + 1.4)) { G.sab = null; G.sabCd = 30; }
        break;
      }
      case "hold": {
        if (G.sab?.k !== "crit" || !p.alive) break;
        const spot = G.map.def.crit[m.s]; if (!spot) break;
        const set = G.sab[m.s];
        if (m.on && near(p, spot, RANGE.use + 1.4)) set.add(p.id); else set.delete(p.id);
        if (G.sab.a.size && G.sab.b.size) { G.sab = null; G.sabCd = 30; }
        break;
      }
      case "vent": {
        const H = G.map.def.hatches;
        if (G.phase !== "play" || p.role !== "mole" || !p.alive) break;
        if (m.a === "in" && p.vent < 0) { const h = H[m.i]; if (!h || !near(p, h, RANGE.hatch + 0.7)) break; p.vent = m.i; p.ventT = G.t; p.x = h.x; p.y = h.y; p.cams = false; send(p, ventMsg(p)); }
        else if (m.a === "go" && p.vent >= 0) { const h = H[m.to]; if (!h || h.g !== H[p.vent].g || G.t - p.ventT < 0.35) break; p.vent = m.to; p.ventT = G.t; p.x = h.x; p.y = h.y; send(p, ventMsg(p)); }
        else if (m.a === "out" && p.vent >= 0) { const h = H[p.vent]; p.vent = -1; p.popT = G.t; send(p, { t: "vent", i: -1, x: h.x, y: h.y }); }
        break;
      }
      case "hide": {
        if (G.phase !== "play" || !p.alive) break;
        const L = G.map.def.hides || [];
        if (m.a === "in" && p.hide < 0) { const h = L[m.i]; if (!h || !near(p, h, RANGE.hide + 0.8)) break; p.hide = m.i; p.x = h.x; p.y = h.y; send(p, { t: "hide", i: m.i }); }
        else if (m.a === "out" && p.hide >= 0) { const h = L[p.hide]; p.hide = -1; p.x = h.ex; p.y = h.ey; send(p, { t: "hide", i: -1, x: h.ex, y: h.ey }); }
        break;
      }
      case "cams": { const c = G.map?.def.cams; p.cams = !!(m.on && c && p.alive && G.phase === "play" && near(p, c.at, RANGE.cams + 0.8)); break; }
      case "vote": {
        const M = G.meet;
        if (G.phase !== "meet" || !M || M.stage !== "vote" || !p.alive || M.votes.has(p.id)) break;
        if (m.who !== "skip" && !players().some(q => q.id === m.who && q.alive)) break;
        M.votes.set(p.id, m.who); call("sfx", "vote");
        sendAll(meetMsg()); call("meet");
        if (players().filter(q => q.alive && online(q)).every(q => M.votes.has(q.id))) M.end = Math.min(M.end, G.t + 1.2);
        break;
      }
      case "face": { // Facecam-Bild weiterreichen (max. 5 pro Sekunde)
        if (!SET.facecam || typeof m.img !== "string" || m.img.length > 14000) break;
        const last = G.faceT.get(p.id) || 0, now = performance.now(); if (now - last < 190) break; G.faceT.set(p.id, now);
        for (const q of G.players.values()) if (q !== p) send(q, { t: "face", id: p.id, img: m.img });
        break;
      }
      case "vpeer": if (typeof m.id === "string") { p.vpeer = m.id.slice(0, 64); vpeersBroadcast(); } break;
    }
  }

  function startGame() {
    const ps = players();
    if (ps.length < minPlayers) { call("flash", `Mindestens ${minPlayers} Spieler nötig`); return false; }
    const d = def();
    G.map = buildMap(d); G.map.movers = null;
    G.bodies = []; G.sab = null; G.sabCd = 15; G.doorCd = 12; G.doors = new Map(); G.meet = null; G.over = null; G.bellCd = 15 + INTRO; G.t = 0;
    const nm = SET.moles || (ps.length >= 9 ? 3 : ps.length >= 7 ? 2 : 1);
    const order = ps.slice().sort(() => Math.random() - 0.5);
    ps.forEach(p => { p.role = "team"; p.alive = true; p.done = new Set(); p.bellLeft = 1; p.killCd = 12 + INTRO; p.killedBy = null; p.vent = -1; p.hide = -1; p.cams = false; p.inRound = true; });
    order.slice(0, Math.min(nm, Math.max(1, ps.length - 1))).forEach(p => p.role = "mole");
    const ids = d.tasks.map(t => t.id);
    ps.forEach((p, i) => {
      p.tasks = ids.slice().sort(() => Math.random() - 0.5).slice(0, SET.tasks);
      const a = i / ps.length * Math.PI * 2;
      [p.x, p.y] = nearestFree(G.map, d.spawn.x + Math.cos(a) * 1.7, d.spawn.y + Math.sin(a) * 1.2); p.f = 1;
    });
    G.phase = "intro"; G.introT = INTRO;
    for (const p of ps) send(p, startMsg(p));
    syncDoors(); vpeersBroadcast();
    call("sfx", "start"); call("show", "game");
    return true;
  }
  function startMsg(p) {
    const mates = p.role === "mole" ? players().filter(q => q.role === "mole" && q !== p).map(q => q.id) : [];
    return { t: "start", map: G.map.id, role: p.role, mates, tasks: p.tasks, done: [...p.done], players: pubPlayers(), me: p.id, x: p.x, y: p.y, alive: p.alive,
      set: { cd: SET.cd, vision: SET.vision, blood: SET.blood, mode3d: SET.mode3d, facecam: SET.facecam, voice: SET.voice }, intro: G.phase === "intro" ? G.introT : 0, gt: G.t };
  }
  function ventMsg(p) {
    const H = G.map.def.hatches, h = H[p.vent];
    return { t: "vent", i: p.vent, x: h.x, y: h.y, opts: H.map((x, i) => ({ i, n: x.n, g: x.g })).filter(o => o.g === h.g && o.i !== p.vent) };
  }
  function startMeeting(kind, by, body) {
    G.phase = "meet";
    const since = G.bodies.map(b => b.id);
    G.meet = { kind, by: by.id, body: body ? body.id : null, bodyAv: body ? body.av : null, dead: since, stage: "talk", end: G.t + SET.talk, votes: new Map(), result: null };
    G.bodies = []; G.doors = new Map(); syncDoors();
    if (G.sab?.k === "lights") G.sab = null;
    const alive = players().filter(p => p.alive), bell = G.map.def.bell;
    for (const p of players()) { if (p.vent >= 0) { p.vent = -1; } if (p.hide >= 0) { p.hide = -1; } p.cams = false; }
    alive.forEach((p, i) => { const a = i / alive.length * Math.PI * 2; [p.x, p.y] = nearestFree(G.map, bell.x + Math.cos(a) * 1.9, bell.y + Math.sin(a) * 1.4); send(p, { t: "tp", x: p.x, y: p.y, reset: true }); });
    call("sfx", kind === "report" ? "report" : "bell");
    sendAll(meetMsg()); call("meet"); call("show", "meet");
  }
  function meetMsg() {
    const M = G.meet;
    return { t: "meet", kind: M.kind, by: M.by, body: M.body, dead: M.dead, stage: M.stage, left: Math.max(0, Math.ceil(M.end - G.t)), voted: [...M.votes.keys()], alive: players().filter(p => p.alive).map(p => p.id), result: M.result };
  }
  function tally() {
    const M = G.meet, count = new Map();
    for (const v of M.votes.values()) count.set(v, (count.get(v) || 0) + 1);
    let best = null, bestN = 0, tie = false;
    for (const [k, n] of count) { if (n > bestN) { best = k; bestN = n; tie = false; } else if (n === bestN) tie = true; }
    const out = best && best !== "skip" && !tie ? best : null;
    const votes = {}; for (const [voter, v] of M.votes) (votes[v] ||= []).push(voter);
    const ej = out ? G.players.get(out) : null;
    M.result = { out, tie, skip: !out, votes, wasMole: ej ? ej.role === "mole" : null, name: ej ? ej.name : null, av: ej ? ej.av : null, confirm: SET.confirm, molesLeft: players().filter(p => p.alive && p.role === "mole" && p !== ej).length };
  }
  function endMeeting() {
    const r = G.meet.result;
    if (r.out) { const p = G.players.get(r.out); p.alive = false; send(p, { t: "dead", by: null, ejected: true }); }
    G.meet = null; G.phase = "play"; G.bellCd = 15; G.sabCd = Math.max(G.sabCd, 10); G.doorCd = Math.max(G.doorCd, 8);
    for (const p of players()) if (p.role === "mole") p.killCd = SET.cd;
    sendAll({ t: "resume" }); call("show", "game");
    checkWin();
  }
  function checkWin() {
    if (G.phase === "over" || G.phase === "lobby") return;
    const ps = players(), alive = ps.filter(p => p.alive), moles = alive.filter(p => p.role === "mole").length, team = alive.length - moles;
    const tTotal = ps.filter(p => p.role === "team").reduce((s, p) => s + p.tasks.length, 0);
    const tDone = ps.filter(p => p.role === "team").reduce((s, p) => s + p.done.size, 0);
    let win = null, why = "";
    if (moles === 0) { win = "team"; why = "Alle Verräter wurden enttarnt!"; }
    else if (tTotal > 0 && tDone >= tTotal) { win = "team"; why = "Alle Aufgaben erledigt!"; }
    else if (moles >= team) { win = "mole"; why = "Die Verräter sind in der Überzahl."; }
    if (win) gameOver(win, why);
  }
  function gameOver(win, why) {
    G.phase = "over";
    G.over = { t: "over", win, why, roles: Object.fromEntries(players().map(p => [p.id, p.role])), moles: players().filter(p => p.role === "mole").map(p => p.id),
      stats: Object.fromEntries(players().map(p => [p.id, { done: p.done.size, of: p.tasks.length, alive: p.alive }])) };
    sendAll(G.over); call("sfx", win === "team" ? "winTeam" : "winMole"); call("over"); call("show", "over");
  }
  function toLobby() {
    G.phase = "lobby"; G.map = null; G.over = null; G.meet = null;
    for (const p of G.players.values()) { p.spect = false; p.role = "team"; p.tasks = []; p.inRound = false; }
    call("show", "lobby"); call("lobby"); lobbyBroadcast();
  }
  function lobbyBroadcast() {
    const ps = players();
    for (const p of ps) send(p, { t: "lobby", you: p.id, av: p.av, players: pubPlayers(), taken: ps.filter(q => q !== p).map(q => q.av), map: def().name, mapI: SET.map, set: SET, need: Math.max(0, minPlayers - ps.length) });
  }
  function syncDoors() { if (G.map) G.map.setClosed([...G.doors.keys()]); }
  function vpeersBroadcast() { if (!SET.voice) return; sendAll({ t: "vpeers", list: players().filter(p => p.vpeer).map(p => [p.id, p.vpeer]) }); }

  // ---------------- Takt
  let lastSnap = 0, lastTick = performance.now();
  setInterval(() => {
    const now = performance.now(), dt = Math.min(0.5, (now - lastTick) / 1000); lastTick = now;
    if (G.phase === "lobby" || G.phase === "over") return;
    G.t += dt;
    if (G.phase === "intro") { G.introT -= dt; if (G.introT <= 0) G.phase = "play"; }
    if (G.phase === "play") {
      for (const p of players()) if (p.killCd > 0 && p.alive && p.vent < 0) p.killCd -= dt;
      if (G.sabCd > 0 && !G.sab) G.sabCd -= dt;
      if (G.doorCd > 0) G.doorCd -= dt;
      if (G.bellCd > 0) G.bellCd -= dt;
      let ch = false; for (const [id, until] of G.doors) if (G.t >= until) { G.doors.delete(id); ch = true; } if (ch) syncDoors();
      if (G.sab?.k === "crit") {
        G.sab.t -= dt;
        for (const s of ["a", "b"]) for (const id of [...G.sab[s]]) { const p = G.players.get(id), sp = G.map.def.crit[s]; if (!p || !p.alive || !near(p, sp, RANGE.use + 1.6)) G.sab[s].delete(id); }
        if (G.sab.t <= 0) gameOver("mole", G.map.def.crit.n.replace("!", "") + " – zu spät reagiert!");
      }
      updateMovers(G.map, G.t);
    }
    if (G.phase === "meet") {
      const M = G.meet;
      if (G.t >= M.end) {
        if (M.stage === "talk") { M.stage = "vote"; M.end = G.t + SET.vote; call("sfx", "vote"); }
        else if (M.stage === "vote") { tally(); M.stage = "result"; M.end = G.t + (M.result.out ? 7 : 5); call("sfx", "drum"); }
        else if (M.stage === "result") { endMeeting(); return; }
        sendAll(meetMsg()); call("meet");
      }
    }
    if (now - lastSnap > 80) { lastSnap = now; snapshots(); }
  }, 50);

  function vision(p) {
    if (!p.alive) return 99;
    const base = p.role === "mole" ? 8.5 : 6.2;
    return (G.sab?.k === "lights" && p.role !== "mole" ? 2.3 : base) * SET.vision;
  }
  function voiceGain(p, q) {
    if (!q.vpeer) return 0;
    if (G.phase === "meet" || G.phase === "intro") return q.alive || !p.alive ? 1 : 0;
    if (!q.alive && p.alive) return 0; // Lebende hoeren Geister nicht
    if (!p.alive && !q.alive) return 1; // Geister untereinander
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d > 10) return 0;
    let g = d < 2.5 ? 1 : 1 - (d - 2.5) / 7.5;
    if (!lineOfSight(G.map, p.x, p.y - 0.4, q.x, q.y - 0.4)) g *= 0.35;
    if (q.vent >= 0) g *= 0.5;
    return +g.toFixed(2);
  }
  function snapshots() {
    if (!G.map) return;
    const ps = players();
    const tTotal = ps.filter(p => p.role === "team").reduce((s, p) => s + p.tasks.length, 0) || 1;
    const tDone = ps.filter(p => p.role === "team").reduce((s, p) => s + p.done.size, 0);
    const sab = G.sab ? (G.sab.k === "lights" ? { k: "lights" } : { k: "crit", t: Math.ceil(G.sab.t), a: G.sab.a.size, b: G.sab.b.size }) : null;
    const camsOn = ps.some(p => p.cams);
    const dr = [...G.doors.keys()];
    for (const p of ps) {
      const R = vision(p), vis = [], bodies = [];
      for (const q of ps) {
        if (q === p) continue;
        if (!q.alive && p.alive) continue;
        if (p.alive && q.vent >= 0) continue;
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (p.alive && q.hide >= 0 && d > 1.3) continue;
        if (p.alive && (d > R + 0.4 || !lineOfSight(G.map, p.x, p.y - 0.4, q.x, q.y - 0.4))) continue;
        vis.push([q.id, +q.x.toFixed(2), +q.y.toFixed(2), q.f, q.mv, q.alive ? 0 : 1, q.busy ? 1 : 0, q.popT && G.t - q.popT < 0.7 ? 1 : 0, q.hide >= 0 ? 1 : 0]);
      }
      for (const b of G.bodies) { const d = Math.hypot(b.x - p.x, b.y - p.y); if (!p.alive || (d < R + 0.4 && lineOfSight(G.map, p.x, p.y - 0.4, b.x, b.y))) bodies.push([b.id, +b.x.toFixed(2), +b.y.toFixed(2), +(G.t - b.t).toFixed(1)]); }
      const msg = { t: "st", ps: vis, b: bodies, cd: p.role === "mole" ? Math.max(0, Math.ceil(p.killCd)) : 0, bar: tDone / tTotal, sab, sabCd: Math.ceil(G.sabCd), doorCd: Math.ceil(G.doorCd), dr, bell: p.bellLeft, bellCd: Math.ceil(G.bellCd), done: [...p.done], al: p.alive ? 1 : 0, ph: G.phase, gt: +G.t.toFixed(2), cl: camsOn ? 1 : 0 };
      if (p.cams) {
        const cams = G.map.def.cams.list, cv = [];
        cams.forEach((c, ci) => {
          for (const q of ps) if (q.alive && q.vent < 0 && q.hide < 0 && Math.hypot(q.x - c.x, q.y - c.y) < 7 && lineOfSight(G.map, c.x, c.y, q.x, q.y - 0.4)) cv.push([ci, 0, +q.x.toFixed(2), +q.y.toFixed(2), q.f, q.mv]);
          for (const b of G.bodies) if (Math.hypot(b.x - c.x, b.y - c.y) < 7 && lineOfSight(G.map, c.x, c.y, b.x, b.y)) cv.push([ci, 0, +b.x.toFixed(2), +b.y.toFixed(2), 0, -1]);
        });
        msg.cv = cv;
      }
      if (SET.voice) { const vg = {}; for (const q of ps) if (q !== p) vg[q.id] = voiceGain(p, q); msg.vg = vg; }
      send(p, msg);
    }
  }

  return {
    G, SET, players, online, minPlayers, def,
    setSet(k, v) { SET[k] = v; saveSet(); lobbyBroadcast(); call("lobby"); },
    start: startGame, toLobby, lobbyBroadcast,
  };
}
