// Aufgaben-Minispiele (laufen auf dem Handy). Jede Funktion baut ihr UI in "box" und ruft done() bei Erfolg.
// Rueckgabe: Aufraeumfunktion. Optional box.hint(lvl): hilft aktiv mit, wenn jemand zu lange braucht (lvl 1-2).
const $el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a) => a[(Math.random() * a.length) | 0];
const euro = (v) => v.toFixed(2).replace(".", ",") + " €";
function shake(e) { e.classList.remove("shake"); void e.offsetWidth; e.classList.add("shake"); if (navigator.vibrate) navigator.vibrate(60); }
function buzz(ms = 12) { if (navigator.vibrate) navigator.vibrate(ms); }
const blink = (els) => { for (const e of [].concat(els)) if (e) { e.classList.remove("blink"); void e.offsetWidth; e.classList.add("blink"); } };

// ---------------- Bilder (Codex-Fotos, freigestellt). Fehlt ein Bild, bleibt das Emoji.
const BASE = new URL("./assets/tasks/", import.meta.url).href;
const OBJ = {
  "🥩": "patty", "🧀": "cheese", "🥬": "lettuce", "🍅": "tomato", "🧅": "onion", "🥒": "pickle", "🥓": "bacon", "🍞": "bun_bottom", "🍔": "burger", "🍟": "fries",
  "🍫": "choc", "🥨": "pretzel", "🛢️": "oilcan", "🧽": "sponge", "🍬": "gummy", "💧": "water", "🧸": "teddy", "🪀": "yoyo", "🚗": "toycar", "🎈": "balloon", "🪁": "kite",
  "🪙": "coin", "🔑": "carkey", "🧦": "sock", "🎧": "headphones", "🛑": "brakepad", "⚙️": "gear", "🔩": "bolt", "🔋": "battery", "🪛": "screwdriver", "💡": "bulb",
  "🧯": "extinguisher", "🔧": "wrench", "⛓️": "chain", "🟠": "ball_y", "🔴": "ball_r", "🟡": "ball_y", "🔵": "ball_b", "🟢": "ball_g", "⚫": "dust", "🟤": "dust", "⚪": "dust",
  "🥫": "t_can", "🍺": "t_beer", "🫙": "t_jar", "🍾": "t_glass", "🥤": "cup", "🧃": "juice", "🧴": "t_plastic", "📦": "t_box", "🥡": "t_takeaway", "🍕": "t_pizza",
};
// gleiche Emojis bedeuten je nach Aufgabe etwas anderes
const CTX = {
  "🗑️": { "🥤": "t_cup", "🍟": "t_fries", "🧃": "t_juice", "🍔": "t_wrap", "🧴": "t_plastic" },
  "🍾": { "🥤": "t_plastic", "🧃": "t_plastic" },
  "🛒": { "🥤": "soda", "🧃": "juice", "🍬": "gummy" },
  "🧹": { "🍬": "candy" },
};
const objName = (e, ctx) => (ctx && CTX[ctx] && CTX[ctx][e]) || OBJ[e];
function pic(e, ctx, cls = "ico") {
  const n = objName(e, ctx);
  if (!n) return `<span class="emo">${e}</span>`;
  return `<img class="${cls}" draggable="false" src="${BASE}${n}.webp" alt="${e}" onerror="this.outerHTML='<span class=&quot;emo&quot;>${e}</span>'">`;
}
const imgCache = {};
function loadImg(name, ext = "webp") { const k = name + "." + ext; if (!imgCache[k]) { const im = new Image(); im.src = BASE + k; imgCache[k] = im; } return imgCache[k]; }
const ready = (im) => im && im.complete && im.naturalWidth > 0;

// Hintergrund-Foto je Aufgabe (fuer das Aufgabenfenster)
const BG = {
  pommes: "fryer", broetchen: "oven", zapfen: "soda", luft: "tyre", oel: "engine", tanken: "pump", tische: "table", wc: "mirror", scheibe: "windshield",
  polieren: "hood", waschen: "carwash", kuehl: "thermo", kasse: "drawer", wechsel: "drawer", eis: "icemachine", kaffee: "coffee", entkalken: "coffee",
  kundenkaffee: "coffee", waschcode: "terminal", fehler: "diag", reifen: "wheel", _fuse: "fusebox", lieferung: "clipboard", vertrag: "clipboard",
  preise: "pylon", preisschild: "showroom", schluessel: "keycabinet", spiel: "ballpit", staub: "dust", teil: "partsshelf", muell: "bins", regal: "shelf",
  pfand: "bins", einlagern: "partsshelf", drivein: "drivein", kunde: "showroom", burger: "table",
};
export const TASK_BG = BG;
export const taskBg = (id) => BG[id] ? `${BASE}bg_${BG[id]}.jpg` : null;

// ---------------- Tipps (Text nach 12 s, aktive Hilfe nach 25 s)
export const TIPS = {
  seq: ["Die Liste oben ist die Reihenfolge – von oben nach unten drücken.", "Der richtige nächste Knopf blinkt jetzt."],
  burger: ["Von unten nach oben wie auf dem Bon belegen – zum Schluss den Deckel.", "Die nächste Zutat blinkt."],
  timing: ["Drück genau dann, wenn der weiße Strich im gelben Feld ist.", "Das gelbe Feld ist jetzt breiter – du schaffst das!"],
  hold: ["Gedrückt halten und loslassen, sobald es im grünen Bereich ist.", "Kurz vor Grün langsamer: lieber zweimal kurz drücken."],
  fuel: ["Lang halten bis knapp unter den Betrag, dann nur noch kurz tippen – jedes Tippen gibt ein paar Cent.", "Ab 39 € nur noch tippen, nicht halten!"],
  wipe: ["Mit dem Finger über ALLE Flecken wischen – auch an den Rändern.", "Die restlichen Flecken leuchten jetzt gelb."],
  slider: ["Regler genau auf die Zahl oben schieben und speichern.", "Der Regler springt jetzt in die Nähe – nur noch feinjustieren."],
  coins: ["Erst die großen Scheine/Münzen, dann immer kleiner. ↩ nimmt die letzte zurück.", "Die passende nächste Münze blinkt."],
  change: ["Wechselgeld = bezahlt minus Einkauf. Erst groß, dann klein.", "Die passende nächste Münze blinkt."],
  sort: ["Überleg, wo das hingehört – Fehler kosten nichts.", "Das richtige Fach blinkt jetzt."],
  find: ["Schau genau hin – nur die gesuchten Sachen zählen.", "Eins der gesuchten Dinge blinkt."],
  order: ["Merk dir die 3 Sachen – bei einem Fehler wird die Bestellung nochmal gezeigt.", "Sag sie dir leise vor, dann tippen und bestätigen."],
  code: ["Den Code gut merken, dann eintippen und ✔.", "Der Code wird nochmal gezeigt."],
  sign: ["Einfach eine längere Unterschrift kritzeln, dann „Fertig“.", "Mehr Linie! Ruhig zweimal drüber."],
  price: ["Mit ▲ ▼ jede Ziffer auf den Preis oben drehen.", "Falsche Ziffern sind jetzt rot."],
  lug: ["Über Kreuz: nach jeder Mutter eine überspringen.", "Die nächste richtige Mutter blinkt."],
  switches: ["Alle Sicherungen müssen oben (grün) sein.", "Die ausgeschalteten blinken."],
};

export const GAMES = {
  // Reihenfolge druecken (Eismaschine, Kaffee ...)
  seq(box, p, done) {
    const order = p.fixed ? p.btns.slice() : shuffle(p.btns);
    box.append($el("div", "tt", `${p.icon || ""} ${p.title || "Reihenfolge"}`));
    const list = $el("ol", "steps card", order.map(b => `<li>${b}</li>`).join("")); box.append(list);
    const grid = $el("div", "grid2"); box.append(grid);
    let k = 0; const btns = {};
    for (const b of shuffle(order)) {
      const bt = $el("button", "big", b); grid.append(bt); btns[b] = bt;
      bt.onclick = () => {
        if (b === order[k]) { bt.disabled = true; bt.classList.add("ok"); list.children[k].classList.add("ok"); buzz(); if (++k === order.length) setTimeout(done, 350); }
        else { shake(grid); k = 0; grid.querySelectorAll("button").forEach(x => { x.disabled = false; x.classList.remove("ok"); }); [...list.children].forEach(x => x.classList.remove("ok")); }
      };
    }
    box.hint = () => blink(btns[order[k]]);
  },
  // Burger nach Bon belegen
  burger(box, p, done) {
    const ING = [["🥩", "Patty"], ["🧀", "Käse"], ["🥬", "Salat"], ["🍅", "Tomate"], ["🧅", "Zwiebel"], ["🥒", "Gurke"], ["🥓", "Bacon"]];
    const want = ["🍞"].concat(shuffle(ING).slice(0, 4).map(x => x[0])).concat(["🍔"]);
    box.append($el("div", "tt", "🍔 Burger nach Bon belegen"));
    const row = $el("div", "burgerRow"); box.append(row);
    const bon = $el("div", "bon", "<b>BON #" + (100 + ((Math.random() * 900) | 0)) + "</b><br>" + want.slice(1, -1).map(e => "1× " + ING.find(i => i[0] === e)[1]).join("<br>")); row.append(bon);
    const stack = $el("div", "stack"); row.append(stack);
    const grid = $el("div", "grid4"); box.append(grid);
    let k = 0, n = 0; const btns = {};
    const put = (e) => { const s = $el("div", "layer", e === "🍔" ? pic("🍞", null, "ico top") : pic(e)); s.style.zIndex = ++n; stack.prepend(s); };
    put("🍞"); k = 1;
    for (const [e, nm] of ING.concat([["🍔", "Deckel drauf"]])) {
      const bt = $el("button", "big pick", `${e === "🍔" ? pic("🍞", null, "ico top") : pic(e)}<span>${nm}</span>`); grid.append(bt); btns[e] = bt;
      bt.onclick = () => {
        if (e === want[k]) { put(e); buzz(); if (++k === want.length) { stack.classList.add("done"); setTimeout(done, 500); } }
        else { shake(stack); stack.innerHTML = ""; put("🍞"); k = 1; }
      };
    }
    box.hint = () => blink(btns[want[k]]);
  },
  // Im richtigen Moment rausholen (Pommes, Broetchen)
  timing(box, p, done) {
    box.append($el("div", "tt", `${p.icon} ${p.what} goldbraun rausholen`));
    const pot = $el("div", "pot", pic(p.what === "Pommes" ? "🍟" : "🍞", null, "ico food")); box.append(pot);
    const food = () => pot.querySelector("img,.emo");
    const bar = $el("div", "tbar", `<i class="zone"></i><i class="mark"></i>`); box.append(bar);
    const msg = $el("div", "msg", "Warte, bis es goldbraun ist …"); box.append(msg);
    const bt = $el("button", "big wide go", "Rausholen!"); box.append(bt);
    let t0 = performance.now(), dur = 5200 + Math.random() * 1800, raf;
    let lo = 0.6, hi = 0.78;
    const setZone = () => { bar.querySelector(".zone").style.cssText = `left:${lo * 100}%;width:${(hi - lo) * 100}%`; };
    setZone();
    const loop = () => {
      const u = Math.min(1, (performance.now() - t0) / dur);
      // roh (blass) -> goldbraun -> verbrannt
      const f = food(); if (f) f.style.filter = u < 0.8 ? `brightness(${1.35 - u * 0.4}) saturate(${0.45 + u * 0.8}) sepia(${0.25 - u * 0.2})` : `brightness(${1.03 - (u - 0.8) * 3}) saturate(${1.1 - (u - 0.8) * 2})`;
      pot.classList.toggle("sizzle", u > 0.1);
      bar.querySelector(".mark").style.left = (u * 100) + "%";
      if (u >= 1) { msg.textContent = "Verbrannt! Nochmal …"; shake(pot); t0 = performance.now(); }
      raf = requestAnimationFrame(loop);
    };
    loop();
    bt.onclick = () => {
      const u = (performance.now() - t0) / dur;
      if (u >= lo && u <= hi) { cancelAnimationFrame(raf); msg.textContent = "Perfekt! 👌"; buzz(40); setTimeout(done, 450); }
      else { msg.textContent = u < lo ? "Noch zu blass – nochmal!" : "Zu dunkel – nochmal!"; shake(pot); t0 = performance.now(); }
    };
    box.hint = () => { lo = 0.54; hi = 0.84; setZone(); blink(bar); };
    return () => cancelAnimationFrame(raf);
  },
  // Gedrueckt halten bis zur Markierung (Getraenk, Oel, Luft)
  hold(box, p, done) {
    box.append($el("div", "tt", `${p.icon} ${p.what}`));
    const g = $el("div", "gauge", `<i class="band"></i><i class="fill"></i><i class="glass"></i>`); box.append(g);
    if (p.icon === "🥤") g.classList.add("cupg");
    const val = $el("div", "val", "0"); box.append(val);
    const bt = $el("button", "big wide hold", "Gedrückt halten"); box.append(bt);
    const fmt = (v) => (p.dec ? v.toFixed(p.dec).replace(".", ",") : Math.round(v)) + " " + p.unit;
    g.querySelector(".band").style.cssText = `bottom:${p.lo / p.max * 100}%;height:${(p.hi - p.lo) / p.max * 100}%`;
    let v = 0, on = false, last = 0, raf, slow = 1;
    const loop = (t) => {
      const dt = last ? (t - last) / 1000 : 0; last = t;
      if (on) { v += p.speed * slow * dt; if (v > p.max) v = p.max; }
      g.querySelector(".fill").style.height = (v / p.max * 100) + "%"; val.textContent = fmt(v);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const start = (e) => { e.preventDefault(); on = true; bt.classList.add("on"); };
    const stop = () => {
      if (!on) return; on = false; bt.classList.remove("on");
      if (v >= p.lo && v <= p.hi) { buzz(40); val.textContent = fmt(v) + " ✔"; cancelAnimationFrame(raf); setTimeout(done, 400); }
      else if (v > p.hi) { val.textContent = "Zu viel! Nochmal"; shake(g); v = 0; }
    };
    bt.addEventListener("pointerdown", start); bt.addEventListener("pointerup", stop); bt.addEventListener("pointerleave", stop); bt.addEventListener("pointercancel", stop);
    box.hint = () => { slow = 0.55; blink(g.querySelector(".band")); };
    return () => cancelAnimationFrame(raf);
  },
  // Tanken: genau auf den Betrag
  fuel(box, p, done) {
    box.append($el("div", "tt", `⛽ Tanken für genau ${euro(p.target)}`));
    const disp = $el("div", "pumpdisp", `<div><small>BETRAG €</small><b class="eur">0,00</b></div><div><small>LITER</small><b class="lit">0,00</b></div><div><small>€/L</small><b class="pr">1,799</b></div>`); box.append(disp);
    const msg = $el("div", "msg", "Halten = tanken · kurz tippen = ein paar Cent"); box.append(msg);
    const bt = $el("button", "big wide hold", "⛽ Zapfhahn"); box.append(bt);
    const okb = $el("button", "big wide go", "Fertig – Zapfhahn einhängen"); box.append(okb);
    let v = 0, on = false, t0 = 0, last = 0, raf;
    const price = 1.799;
    const show = () => { disp.querySelector(".eur").textContent = v.toFixed(2).replace(".", ","); disp.querySelector(".lit").textContent = (v / price).toFixed(2).replace(".", ","); };
    const loop = (t) => { const dt = last ? (t - last) / 1000 : 0; last = t; if (on && t - t0 > 220) { v += (v < p.target - 4 ? 7 : 1.6) * dt; show(); } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    bt.addEventListener("pointerdown", (e) => { e.preventDefault(); on = true; t0 = performance.now(); bt.classList.add("on"); });
    const up = () => { if (!on) return; on = false; bt.classList.remove("on"); if (performance.now() - t0 <= 220) { v += 0.03 + Math.random() * 0.05; show(); buzz(8); } if (v > p.target + 0.05) { msg.textContent = "Drüber! Kunde zahlt nicht mehr … nochmal von vorn"; shake(disp); v = 0; show(); } };
    bt.addEventListener("pointerup", up); bt.addEventListener("pointerleave", up); bt.addEventListener("pointercancel", up);
    okb.onclick = () => { if (Math.abs(v - p.target) <= 0.05) { msg.textContent = "Punktlandung! 🎯"; cancelAnimationFrame(raf); setTimeout(done, 450); } else { msg.textContent = `Noch nicht genau ${euro(p.target)} (±5 Cent)`; shake(disp); } };
    box.hint = () => { if (v > p.target - 1.5) { msg.textContent = `Noch ${euro(Math.max(0, p.target - v))} – nur noch tippen!`; blink(okb); } else blink(bt); };
    return () => cancelAnimationFrame(raf);
  },
  // Wischen (Tisch, Spiegel, Scheibe, Auto) - auf dem echten Foto
  wipe(box, p, done, opts = {}) {
    box.append($el("div", "tt", `${p.icon} ${p.what}`));
    const cv = $el("canvas", "wipe"); box.append(cv);
    const msg = $el("div", "msg", "Mit dem Finger drüberwischen"); box.append(msg);
    const W = cv.width = 640, H = cv.height = 400, g = cv.getContext("2d");
    const bgIm = opts.bg ? loadImg("bg_" + opts.bg, "jpg") : null;
    const dirt = document.createElement("canvas"); dirt.width = W; dirt.height = H; const d = dirt.getContext("2d");
    // Dreck: mehrere Schichten, unregelmaessig
    for (let i = 0; i < 11; i++) {
      const x = 50 + Math.random() * (W - 100), y = 50 + Math.random() * (H - 100), r = 30 + Math.random() * 50;
      const gr = d.createRadialGradient(x, y, r * 0.2, x, y, r); gr.addColorStop(0, p.dirt); gr.addColorStop(0.7, p.dirt + "cc"); gr.addColorStop(1, p.dirt + "00");
      d.fillStyle = gr; d.beginPath(); d.ellipse(x, y, r * (1 + Math.random() * 0.6), r * (0.6 + Math.random() * 0.4), Math.random() * 3, 0, 7); d.fill();
      d.fillStyle = p.dirt; for (let k = 0; k < 14; k++) { d.globalAlpha = 0.5 + Math.random() * 0.5; d.beginPath(); d.arc(x + (Math.random() - 0.5) * r * 2.4, y + (Math.random() - 0.5) * r * 1.6, 2 + Math.random() * 6, 0, 7); d.fill(); } d.globalAlpha = 1;
    }
    let glow = 0;
    const draw = () => {
      if (ready(bgIm)) { const s = Math.max(W / bgIm.naturalWidth, H / bgIm.naturalHeight); g.drawImage(bgIm, (W - bgIm.naturalWidth * s) / 2, (H - bgIm.naturalHeight * s) / 2, bgIm.naturalWidth * s, bgIm.naturalHeight * s); }
      else { g.fillStyle = p.bg; g.fillRect(0, 0, W, H); g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(0, 0, W, H * 0.25); }
      if (glow) { g.save(); g.shadowColor = "#ffe14a"; g.shadowBlur = 22; g.drawImage(dirt, 0, 0); g.restore(); }
      g.drawImage(dirt, 0, 0);
    };
    if (bgIm && !ready(bgIm)) bgIm.addEventListener("load", draw, { once: true });
    draw();
    const total = () => { const a = d.getImageData(0, 0, W, H).data; let n = 0; for (let i = 3; i < a.length; i += 16) if (a[i] > 40) n++; return n; };
    const start = total(); let lastCheck = 0, fin = false;
    const rub = (e) => {
      if (fin) return;
      const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
      d.globalCompositeOperation = "destination-out"; d.globalAlpha = 0.35; d.beginPath(); d.arc(x, y, 40, 0, 7); d.fill(); d.globalCompositeOperation = "source-over"; d.globalAlpha = 1;
      draw();
      const now = performance.now();
      if (now - lastCheck > 150) { lastCheck = now; const left = total() / Math.max(1, start); if (left < 0.06) { fin = true; msg.textContent = "Blitzblank ✨"; sparkle(cv); setTimeout(done, 550); } }
    };
    cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); rub(e); });
    cv.addEventListener("pointermove", (e) => { if (e.buttons || e.pointerType === "touch") rub(e); });
    box.hint = () => { glow = 1; draw(); };
  },
  // Regler auf Zielwert
  slider(box, p, done) {
    box.append($el("div", "tt", `${p.icon} ${p.what}: ${p.target} ${p.unit}`));
    const val = $el("div", "val lcd", ""); box.append(val);
    const r = $el("input", "range"); r.type = "range"; r.min = p.min; r.max = p.max; r.step = 1; r.value = Math.random() < 0.5 ? p.min + 2 : p.max - 2; box.append(r);
    const bt = $el("button", "big wide go", "Speichern"); box.append(bt);
    const show = () => { val.textContent = r.value + " " + p.unit; };
    r.oninput = () => { show(); buzz(4); }; show();
    bt.onclick = () => { if (Math.abs(+r.value - p.target) <= p.tol) { val.textContent += " ✔"; setTimeout(done, 350); } else shake(val); };
    box.hint = () => { r.value = p.target + (Math.random() < 0.5 ? -3 : 3); show(); blink(r); };
  },
  // Muenzen abzaehlen (Kasse zaehlen / Wechselgeld)
  coins(box, p, done, opts = {}) {
    const target = opts.target ?? Math.round((3 + Math.random() * 14) * 20) / 20;
    box.append($el("div", "tt", opts.title || `💶 Lege genau ${euro(target)} in die Kasse`));
    if (opts.sub) box.append($el("div", "msg", opts.sub));
    const sum = $el("div", "val lcd", "0,00 €"); box.append(sum);
    const tray = $el("div", "tray"); box.append(tray);
    const grid = $el("div", "grid4"); box.append(grid);
    const V = [10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05], IM = ["note10", "note5", "coin2", "coin1", "coin50", "coin20", "coin10", "coin5"];
    let s = 0; const hist = [], btns = {};
    const show = () => { sum.textContent = euro(s); };
    const drop = (i) => { const m = $el("div", "drop", `<img src="${BASE}${IM[i]}.webp" onerror="this.remove()">`); m.style.left = (8 + Math.random() * 80) + "%"; m.style.top = (10 + Math.random() * 50) + "%"; m.style.transform = `rotate(${(Math.random() - 0.5) * 50}deg)`; tray.append(m); };
    V.forEach((v, i) => {
      const lab = v >= 1 ? v + " €" : Math.round(v * 100) + " ct";
      const bt = $el("button", "big coin" + (v >= 5 ? " note" : ""), `<img class="money" src="${BASE}${IM[i]}.webp" onerror="this.remove()"><span>${lab}</span>`); grid.append(bt); btns[v] = bt;
      bt.onclick = () => { s = Math.round((s + v) * 100) / 100; hist.push(v); drop(i); buzz(6); show(); if (Math.abs(s - target) < 0.001) { sum.textContent += " ✔"; setTimeout(done, 400); } else if (s > target) { sum.textContent = "Zu viel! " + euro(s); shake(sum); s = 0; hist.length = 0; tray.innerHTML = ""; setTimeout(show, 700); } };
    });
    const back = $el("button", "big wide", "↩ Letzte zurück"); box.append(back);
    back.onclick = () => { if (hist.length) { s = Math.round((s - hist.pop()) * 100) / 100; tray.lastChild && tray.lastChild.remove(); show(); } };
    box.hint = () => { const rest = Math.round((target - s) * 100) / 100; const v = V.find(x => x <= rest + 1e-9); if (v) blink(btns[v]); };
  },
  change(box, p, done) {
    const price = Math.round((5 + Math.random() * 30) * 10) / 10, paid = price < 20 ? 20 : 50;
    return GAMES.coins(box, p, done, { target: Math.round((paid - price) * 100) / 100, title: `💶 Wechselgeld geben`, sub: `Einkauf ${euro(price)} · Kunde zahlt mit ${paid} €` });
  },
  // Sortieren (Muell, Pfand, Regal, Reifen)
  sort(box, p, done) {
    box.append($el("div", "tt", `${p.icon} Richtig einsortieren`));
    const items = shuffle(p.items).slice(0, 6);
    const cur = $el("div", "item", ""); box.append(cur);
    const left = $el("div", "msg", ""); box.append(left);
    const grid = $el("div", "grid3"); box.append(grid);
    let k = 0; const bins = [];
    const show = () => { const it = items[k]; cur.innerHTML = /^\d+$/.test(it[0]) ? `<span class="tire">${it[0]}"</span>` : pic(it[0], p.icon, "ico big"); cur.classList.remove("pop"); void cur.offsetWidth; cur.classList.add("pop"); left.textContent = `${items.length - k} übrig`; };
    p.bins.forEach(([n, c], i) => {
      const bt = $el("button", "big bin", `<i></i>${n}`); bt.style.setProperty("--c", c); grid.append(bt); bins.push(bt);
      bt.onclick = () => { if (items[k][1] === i) { buzz(); if (++k === items.length) { cur.textContent = "✔"; left.textContent = "Alles sortiert"; setTimeout(done, 350); } else show(); } else shake(cur); };
    });
    show();
    box.hint = () => blink(bins[items[k] ? items[k][1] : 0]);
  },
  // Gesuchte Dinge finden (Spielzeug, Ersatzteil, Schluessel)
  find(box, p, done) {
    box.append($el("div", "tt", `${p.icon} ${p.what}`));
    const grid = $el("div", "grid5 findgrid"); box.append(grid);
    if (p.keys) {
      grid.classList.add("keys");
      const plates = shuffle(["BC-MO 204", "BC-MO 240", "BC-OM 204", "BC-MO 402", "BC-MD 204", "BC-NO 204", "BC-MO 2O4", "BC-M 204", "BC-MO 20", "BC-WO 204", "BC-MO 214", "BC-MQ 204"]);
      let right = null;
      for (const pl of plates) { const bt = $el("button", "keytag", `<span class="ring"></span>${pl}`); grid.append(bt); if (pl === "BC-MO 204") right = bt; bt.onclick = () => { if (pl === "BC-MO 204") { bt.classList.add("ok"); buzz(30); setTimeout(done, 350); } else shake(bt); }; }
      box.hint = () => blink(right);
      return;
    }
    const n = 20, cells = shuffle(p.targets.concat(Array.from({ length: n - p.targets.length }, () => pick(p.filler))));
    let left = p.targets.length; const tg = [];
    for (const c of cells) {
      const bt = $el("button", "cell", pic(c, p.icon)); grid.append(bt);
      bt.style.transform = `rotate(${(Math.random() - 0.5) * 24}deg)`;
      if (p.targets.includes(c)) tg.push(bt);
      bt.onclick = () => { if (p.targets.includes(c) && !bt.disabled) { bt.disabled = true; bt.classList.add("ok"); buzz(); if (--left === 0) setTimeout(done, 350); } else if (!bt.disabled) shake(bt); };
    }
    box.hint = () => blink(tg.find(b => !b.disabled));
  },
  // Bestellung merken (Drive-in, Kundenwunsch) - siehe orderOnce unten
  order(box, p, done) { return runOrder(box, p, done); },
  // Code merken und eintippen
  code(box, p, done) {
    const code = String(1000 + ((Math.random() * 9000) | 0));
    box.append($el("div", "tt", `${p.icon} ${p.what}`));
    const disp = $el("div", "codedisp", code); box.append(disp);
    const pad = $el("div", "keypad"); let typed = "", hideT = setTimeout(() => { disp.textContent = "····"; }, 2600);
    const reveal = (ms) => { disp.textContent = code; clearTimeout(hideT); hideT = setTimeout(() => { disp.textContent = typed.padEnd(4, "·"); }, ms); };
    for (const k of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "✔"]) {
      const bt = $el("button", "big", k); pad.append(bt);
      bt.onclick = () => {
        buzz(5);
        if (k === "⌫") typed = typed.slice(0, -1);
        else if (k === "✔") { if (typed === code) { disp.textContent = code + " ✔"; setTimeout(done, 350); return; } shake(disp); typed = ""; reveal(2000); return; }
        else if (typed.length < 4) typed += k;
        disp.textContent = typed.padEnd(4, "·");
      };
    }
    box.append(pad);
    box.hint = () => reveal(2200);
    return () => clearTimeout(hideT);
  },
  // Unterschreiben
  sign(box, p, done) {
    box.append($el("div", "tt", "✍️ Hier unterschreiben"));
    const cv = $el("canvas", "sign"); box.append(cv);
    const W = cv.width = 560, H = cv.height = 240, g = cv.getContext("2d");
    const paper = () => {
      g.fillStyle = "#fffdf6"; g.fillRect(0, 0, W, H);
      g.fillStyle = "#c9ced3"; for (let y = 26; y < H - 70; y += 16) g.fillRect(30, y, W * (0.4 + ((y * 7) % 5) / 10), 3);
      g.strokeStyle = "#9aa5ad"; g.lineWidth = 2; g.beginPath(); g.moveTo(30, H - 50); g.lineTo(W - 30, H - 50); g.stroke(); g.fillStyle = "#9aa5ad"; g.font = "bold 18px Arial"; g.fillText("✕", 30, H - 58);
    };
    paper();
    let len = 0, last = null;
    const pt = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
    cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); last = pt(e); });
    cv.addEventListener("pointermove", (e) => { if (!last) return; const q = pt(e); g.strokeStyle = "#1d3b8a"; g.lineWidth = 4; g.lineCap = "round"; g.beginPath(); g.moveTo(...last); g.lineTo(...q); g.stroke(); len += Math.hypot(q[0] - last[0], q[1] - last[1]); last = q; });
    cv.addEventListener("pointerup", () => { last = null; });
    const bt = $el("button", "big wide go", "Fertig"); box.append(bt);
    bt.onclick = () => { if (len > 420) setTimeout(done, 200); else { shake(cv); } };
    box.hint = () => blink(cv);
  },
  // Preis einstellen (Mast / Preisschild)
  price(box, p, done) {
    const target = p.car ? String(9 + ((Math.random() * 20) | 0)) + "990" : "1" + String(600 + ((Math.random() * 300) | 0));
    const show = p.car ? `${target.slice(0, -3)}.${target.slice(-3)} €` : `${target[0]},${target.slice(1)} €`;
    box.append($el("div", "tt", `${p.car ? "🏷️" : "⛽"} ${p.what}: ${show}`));
    const digits = target.split("").map(() => (Math.random() * 10) | 0);
    const row = $el("div", "rollers"); box.append(row);
    let marks = false;
    const render = () => {
      row.innerHTML = "";
      digits.forEach((d, i) => {
        if (!p.car && i === 1) row.append($el("span", "sep", ","));
        if (p.car && i === target.length - 3) row.append($el("span", "sep", "."));
        const c = $el("div", "roller" + (marks && String(d) !== target[i] ? " bad" : ""), `<button>▲</button><b>${d}</b><button>▼</button>`);
        c.children[0].onclick = () => { digits[i] = (digits[i] + 1) % 10; buzz(4); render(); };
        c.children[2].onclick = () => { digits[i] = (digits[i] + 9) % 10; buzz(4); render(); };
        row.append(c);
      });
    };
    render();
    const bt = $el("button", "big wide go", "Übernehmen"); box.append(bt);
    bt.onclick = () => { if (digits.join("") === target) setTimeout(done, 250); else shake(row); };
    box.hint = () => { marks = true; render(); };
  },
  // Radmuttern im Kreuz anziehen
  lug(box, p, done) {
    box.append($el("div", "tt", "🛞 Radmuttern über Kreuz anziehen"));
    box.append($el("div", "msg", "Fang irgendwo an – dann immer eine überspringen."));
    const wheel = $el("div", "wheel"); box.append(wheel);
    const bgIm = loadImg("bg_wheel", "jpg"); const setBg = () => { if (ready(bgIm)) wheel.classList.add("photo"); };
    bgIm.addEventListener("load", setBg, { once: true }); setBg();
    let seq = []; const nuts = [];
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + i * 2 * Math.PI / 5, b = $el("button", "nut", `<img src="${BASE}lugnut.webp" onerror="this.remove()">`);
      b.style.left = (50 + Math.cos(a) * 22) + "%"; b.style.top = (50 + Math.sin(a) * 22) + "%";
      wheel.append(b); nuts.push(b);
      b.onclick = () => {
        if (b.classList.contains("ok")) return;
        const prev = seq[seq.length - 1];
        if (prev === undefined || (i - prev + 5) % 5 === 2) { seq.push(i); b.classList.add("ok"); buzz(20); if (seq.length === 5) setTimeout(done, 400); }
        else { shake(wheel); seq = []; wheel.querySelectorAll(".nut").forEach(n => n.classList.remove("ok")); }
      };
    }
    box.hint = () => { const prev = seq[seq.length - 1]; blink(nuts[prev === undefined ? 0 : (prev + 2) % 5]); };
  },
  // Sicherungen (Licht reparieren)
  switches(box, p, done) {
    box.append($el("div", "tt", "⚡ Alle Sicherungen wieder rein"));
    const row = $el("div", "fuses"); box.append(row);
    const st = Array.from({ length: 6 }, () => Math.random() < 0.6);
    if (st.every(Boolean)) st[2] = false;
    const fs = [];
    st.forEach((on, i) => {
      const b = $el("button", "fuse" + (on ? " on" : ""), "<i></i><em></em>"); row.append(b); fs.push(b);
      b.onclick = () => { st[i] = !st[i]; b.classList.toggle("on", st[i]); buzz(10); if (st.every(Boolean)) setTimeout(done, 300); };
    });
    box.hint = () => blink(fs.filter((_, i) => !st[i]));
  },
};

function sparkle(el) {
  const r = el.getBoundingClientRect();
  for (let i = 0; i < 14; i++) { const s = $el("span", "spark", "✨"); s.style.left = (r.left + Math.random() * r.width) + "px"; s.style.top = (r.top + Math.random() * r.height) + "px"; s.style.animationDelay = (Math.random() * 0.25) + "s"; document.body.append(s); setTimeout(() => s.remove(), 1200); }
}

// Bestellung: bei falscher Antwort wird sie nochmal gezeigt
function runOrder(box, p, done) {
  let clean = null;
  const run = () => { const h = box.hint; box.innerHTML = ""; box.hint = h; clean && clean(); clean = orderOnce(box, p, done, run); };
  run();
  return () => clean && clean();
}
function orderOnce(box, p, done, retry) {
  const want = shuffle(p.items).slice(0, 3);
  box.append($el("div", "tt", `${p.icon} Merk dir die Bestellung!`));
  const show = $el("div", "bon big", want.join("<br>")); box.append(show);
  const to = setTimeout(() => {
    show.remove();
    const msg = $el("div", "msg", "Was wurde bestellt? (3 Sachen)"); box.append(msg);
    const grid = $el("div", "grid3"); box.append(grid);
    const sel = new Set();
    for (const it of shuffle(p.items)) { const bt = $el("button", "big", it); grid.append(bt); bt.onclick = () => { bt.classList.toggle("sel"); sel.has(it) ? sel.delete(it) : sel.add(it); buzz(5); }; }
    const ok = $el("button", "big wide go", "Bestätigen"); box.append(ok);
    ok.onclick = () => { if (sel.size === 3 && want.every(w => sel.has(w))) { msg.textContent = "Richtig ✔"; setTimeout(done, 350); } else { shake(grid); msg.textContent = "Falsch! Nochmal zuhören …"; setTimeout(retry, 900); } };
  }, 3200);
  return () => clearTimeout(to);
}

// CSS fuer alle Minispiele
export const TASK_CSS = `
.taskbox{display:flex;flex-direction:column;align-items:center;gap:10px;width:100%;max-width:560px;padding:0 12px 90px;box-sizing:border-box}
.taskbox .tt{font:400 24px "Lilita One",Nunito,system-ui,sans-serif;text-align:center;color:#fff;text-shadow:0 3px 0 rgba(0,0,0,.45);letter-spacing:.3px}
.taskbox .msg{font:700 14px Nunito,system-ui,sans-serif;color:#dbe4f2;text-align:center;min-height:18px;text-shadow:0 1px 2px #000}
.taskbox .val{font:900 26px Nunito,system-ui,sans-serif}
.taskbox .lcd{font:900 30px "Courier New",monospace;background:#0b0f18;color:#6aff7a;padding:6px 18px;border-radius:12px;border:3px solid #2b3445;box-shadow:inset 0 0 18px rgba(106,255,122,.15)}
.taskbox .card{background:rgba(10,14,26,.72);border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:10px 14px 10px 32px;backdrop-filter:blur(6px)}
.taskbox button.big{font:800 15px Nunito,system-ui,sans-serif;border:0;border-radius:16px;padding:12px 10px;background:linear-gradient(180deg,#3a4d78,#26344f);color:#fff;min-height:50px;touch-action:manipulation;box-shadow:0 4px 0 #141c2c,0 6px 14px rgba(0,0,0,.35);position:relative}
.taskbox button.big:active{transform:translateY(3px);box-shadow:0 1px 0 #141c2c}
.taskbox button.big.go{background:linear-gradient(180deg,#ffd84a,#f0a92a);color:#2a1a00;box-shadow:0 4px 0 #a86a10,0 6px 14px rgba(0,0,0,.35)}
.taskbox button.big.ok{background:linear-gradient(180deg,#3fb072,#2a7d50)}.taskbox button.big.sel{background:linear-gradient(180deg,#ffd84a,#e0a020);color:#2a1a00}
.taskbox button.wide{width:min(440px,100%)}
.taskbox .grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px;width:min(440px,100%)}
.taskbox .grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;width:min(480px,100%)}
.taskbox .grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;width:min(480px,100%)}
.taskbox .grid5{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;width:min(480px,100%)}
.taskbox .steps{margin:0;font:700 14px/1.6 Nunito,sans-serif;color:#dbe4f2}.taskbox .steps li.ok{color:#6aff7a;text-decoration:line-through}
.taskbox img.ico{width:56px;height:56px;object-fit:contain;filter:drop-shadow(0 4px 4px rgba(0,0,0,.4));pointer-events:none;user-select:none}
.taskbox img.ico.big{width:120px;height:120px}
.taskbox .emo{font-size:34px;line-height:1}
.taskbox .pick{display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 4px}.taskbox .pick img.ico{width:46px;height:46px}.taskbox .pick span{font-size:12px}
.taskbox .burgerRow{display:flex;gap:18px;align-items:flex-end}
.taskbox .bon{background:#fffdf3;color:#222;border-radius:4px;padding:10px 14px;font:700 13px/1.6 "Courier New",monospace;box-shadow:0 6px 14px rgba(0,0,0,.4);transform:rotate(-2deg);background-image:linear-gradient(#fffdf3 92%,#e8e2cc)}
.taskbox .bon.big{font-size:22px;padding:16px 26px;transform:rotate(-1deg)}
.taskbox .stack{display:flex;flex-direction:column;align-items:center;min-height:170px;justify-content:flex-end;min-width:120px}
.taskbox .layer{margin-top:-30px;animation:drop .25s cubic-bezier(.3,1.6,.5,1);position:relative}.taskbox .layer:last-child{margin-top:0}
.taskbox .layer img.ico{width:110px;height:56px;object-fit:contain}.taskbox .layer .emo{font-size:40px}
.taskbox .stack.done{animation:pop .4s}
@keyframes drop{from{transform:translateY(-50px);opacity:0}}
.taskbox .pot{width:200px;height:150px;border-radius:18px 18px 60px 60px;background:radial-gradient(ellipse at 50% 30%,rgba(255,220,120,.35),rgba(40,30,10,.6));display:flex;align-items:center;justify-content:center;border:5px solid #9aa3ac;box-shadow:inset 0 -14px 0 rgba(0,0,0,.25),0 10px 30px rgba(0,0,0,.5)}
.taskbox .pot img.food{width:150px;height:120px;object-fit:contain}.taskbox .pot .emo{font-size:64px}
.taskbox .pot.sizzle{animation:sizzle .12s infinite alternate}
@keyframes sizzle{to{transform:translate(1px,-1px)}}
.taskbox .tbar{position:relative;width:min(440px,100%);height:22px;border-radius:11px;background:#1b2338;overflow:hidden;border:2px solid rgba(255,255,255,.15)}
.taskbox .tbar .zone{position:absolute;top:0;bottom:0;background:linear-gradient(90deg,#f0b020,#ffd84a,#f0b020);transition:left .3s,width .3s}.taskbox .tbar .mark{position:absolute;top:-2px;bottom:-2px;width:5px;background:#fff;margin-left:-2px;box-shadow:0 0 8px #fff}
.taskbox .gauge{position:relative;width:110px;height:220px;border-radius:14px;background:#1b2338;border:4px solid #9aa3ac;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,.5)}
.taskbox .gauge.cupg{border-radius:10px 10px 28px 28px;background:#fdfdfd}
.taskbox .gauge .fill{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(#ffd23a,#e8862a)}
.taskbox .gauge.cupg .fill{background:linear-gradient(#5a2a14,#2a1206)}
.taskbox .gauge .glass{position:absolute;left:10%;top:4%;width:16%;bottom:4%;border-radius:8px;background:linear-gradient(90deg,rgba(255,255,255,.35),rgba(255,255,255,0));z-index:3}
.taskbox .gauge .band{position:absolute;left:0;right:0;background:rgba(106,255,122,.35);border-top:2px solid #6aff7a;border-bottom:2px solid #6aff7a;z-index:2}
.taskbox .hold.on{background:linear-gradient(180deg,#ffd84a,#e0a020);color:#2a1a00}
.taskbox .pumpdisp{display:flex;gap:16px;background:#0b0f18;border:4px solid #3a3f48;border-radius:12px;padding:12px 18px;font-family:"Courier New",monospace;color:#ff5a3a;box-shadow:inset 0 0 22px rgba(255,90,58,.2),0 10px 30px rgba(0,0,0,.5)}
.taskbox .pumpdisp small{display:block;color:#8a8f96;font:700 10px Arial;letter-spacing:1px}.taskbox .pumpdisp b{font-size:30px;text-shadow:0 0 10px rgba(255,90,58,.6)}.taskbox .pumpdisp .pr{font-size:18px;color:#ffb03a}
.taskbox canvas.wipe,.taskbox canvas.sign{width:min(480px,100%);border-radius:16px;touch-action:none;background:#fff;box-shadow:0 10px 30px rgba(0,0,0,.5);border:3px solid rgba(255,255,255,.2)}
.taskbox .range{width:min(440px,100%);height:44px;accent-color:#ffd23a}
.taskbox .coin{background:linear-gradient(180deg,#c9a24a,#8d6d22)}.taskbox .coin.note{background:linear-gradient(180deg,#5a9a6a,#2f6a44)}
.taskbox .coin{display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px 4px}.taskbox .coin img.money{width:52px;height:38px;object-fit:contain;filter:drop-shadow(0 2px 2px rgba(0,0,0,.4))}
.taskbox .tray{position:relative;width:min(440px,100%);height:92px;border-radius:14px;background:linear-gradient(#111,#1d1f24);border:3px solid #33373f;overflow:hidden;box-shadow:inset 0 6px 16px rgba(0,0,0,.7)}
.taskbox .tray .drop{position:absolute;width:62px;height:44px;animation:drop .2s}.taskbox .tray .drop img{width:100%;height:100%;object-fit:contain}
.taskbox .item{min-height:130px;display:flex;align-items:center;justify-content:center}.taskbox .item .emo{font-size:72px}
.taskbox .item.pop{animation:pop .3s}
@keyframes pop{0%{transform:scale(.6)}70%{transform:scale(1.12)}100%{transform:scale(1)}}
.taskbox .tire{display:inline-block;width:96px;height:96px;border-radius:50%;background:radial-gradient(circle,#9aa3ac 0 24%,#1a1c20 26%);border:12px solid #2b2e33;color:#fff;font:900 24px/72px Nunito,sans-serif;text-align:center;box-shadow:0 8px 20px rgba(0,0,0,.5)}
.taskbox .bin{color:#fff;text-shadow:0 1px 2px #000;background:linear-gradient(180deg,var(--c),color-mix(in srgb,var(--c),#000 35%))!important;display:flex;flex-direction:column;align-items:center;gap:4px;padding-top:10px}
.taskbox .bin i{display:block;width:60%;height:8px;border-radius:4px;background:rgba(0,0,0,.35)}
.taskbox .findgrid{background:rgba(10,14,26,.55);padding:10px;border-radius:16px}
.taskbox .cell{border:0;border-radius:12px;background:rgba(255,255,255,.08);aspect-ratio:1;display:flex;align-items:center;justify-content:center;padding:2px}
.taskbox .cell img.ico{width:100%;height:100%}.taskbox .cell .emo{font-size:28px}
.taskbox .cell.ok{background:rgba(63,176,114,.7);opacity:.5}
.taskbox .keytag{border:0;border-radius:8px 8px 14px 14px;background:linear-gradient(180deg,#efe1b0,#d4bd7a);color:#2a1a00;font:800 10px/1.2 "Courier New",monospace;padding:16px 2px 8px;position:relative;box-shadow:0 3px 0 #9c844a}
.taskbox .keytag .ring{position:absolute;top:4px;left:50%;width:10px;height:10px;margin-left:-5px;border-radius:50%;border:2px solid #777;background:#222}
.taskbox .keytag.ok{background:#6aff7a}
.taskbox .codedisp{font:900 46px "Courier New",monospace;letter-spacing:10px;background:#0b0f18;color:#6aff7a;padding:8px 20px;border-radius:12px;border:3px solid #2b3445;text-shadow:0 0 12px rgba(106,255,122,.6)}
.taskbox .keypad{display:grid;grid-template-columns:repeat(3,76px);gap:10px;background:rgba(40,44,52,.85);padding:12px;border-radius:18px}
.taskbox .keypad button.big{background:linear-gradient(180deg,#d9dde2,#9aa3ac);color:#1a1c20;box-shadow:0 4px 0 #5a616b}
.taskbox .rollers{display:flex;gap:6px;align-items:center;background:#0b0f18;padding:12px;border-radius:14px;border:3px solid #2b3445;box-shadow:0 10px 30px rgba(0,0,0,.5)}
.taskbox .roller{display:flex;flex-direction:column;align-items:center;gap:4px}.taskbox .roller b{font:900 36px "Courier New",monospace;color:#ffd23a;text-shadow:0 0 10px rgba(255,210,58,.5)}
.taskbox .roller.bad b{color:#ff5a4a;text-shadow:0 0 12px #ff3b30}
.taskbox .roller button{border:0;border-radius:8px;background:#2b3a5c;color:#fff;width:48px;height:38px;font-size:16px}
.taskbox .sep{font:900 36px monospace;color:#ffd23a}
.taskbox .wheel{position:relative;width:260px;height:260px;border-radius:50%;background:radial-gradient(circle,#c3cad1 0 22%,#7a8796 23% 60%,#1a1c20 61%);box-shadow:0 10px 30px rgba(0,0,0,.6)}
.taskbox .wheel.photo{background:url("${BASE}bg_wheel.jpg") center/cover;}
.taskbox .nut{position:absolute;width:52px;height:52px;margin:-26px;border-radius:50%;border:4px solid #333;background:#d9dde2;padding:0;overflow:hidden}
.taskbox .nut img{width:100%;height:100%;object-fit:cover}
.taskbox .nut.ok{border-color:#6aff7a;box-shadow:0 0 14px #6aff7a}
.taskbox .fuses{display:flex;gap:10px;background:linear-gradient(180deg,#5a5e66,#3a3e46);padding:16px;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.5)}
.taskbox .fuse{width:48px;height:120px;border-radius:10px;border:3px solid #222;background:#1b2338;position:relative}
.taskbox .fuse i{position:absolute;left:6px;right:6px;height:42px;border-radius:6px;background:linear-gradient(180deg,#ff6a5a,#c4302b);bottom:8px;transition:bottom .15s}
.taskbox .fuse em{position:absolute;left:50%;top:6px;width:8px;height:8px;margin-left:-4px;border-radius:50%;background:#400}
.taskbox .fuse.on i{bottom:62px;background:linear-gradient(180deg,#8aff9a,#3fb072)}
.taskbox .fuse.on em{background:#6aff7a;box-shadow:0 0 8px #6aff7a}
.blink{animation:blink .5s ease-in-out 6!important}
@keyframes blink{50%{box-shadow:0 0 0 4px #ffe14a,0 0 26px #ffe14a;filter:brightness(1.35)}}
.spark{position:fixed;font-size:22px;pointer-events:none;animation:spark 1s ease-out forwards;z-index:99}
@keyframes spark{from{transform:scale(.3);opacity:1}to{transform:scale(1.4) translateY(-30px);opacity:0}}
.shake{animation:shk .35s}
@keyframes shk{20%{transform:translateX(-8px)}40%{transform:translateX(8px)}60%{transform:translateX(-5px)}80%{transform:translateX(5px)}}
`;
