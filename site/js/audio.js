// Standard-Sounds synthetisch per WebAudio; eigene Aufnahmen (Audio-Profil) ersetzen sie
const VOICE_PITCH = { tim: 128, sonja: 235, jannik: 118, franzi: 225, giovanni: 140, papa: 104, kinga: 232, aileen: 214 };
const VOWEL = { a: [800, 1250], e: [480, 1900], i: [300, 2300], o: [500, 880], u: [340, 780], ue: [300, 1600] };
const LINES = {
  start: [["o", 0.13, 1.0, 1.1], ["e", 0.2, 1.2, 1.3]],
  hit: [["a", 0.1, 1.35, 1.2], ["u", 0.17, 1.15, 0.8]],
  overtake: [["ue", 0.11, 1.0, 1.05], ["u", 0.22, 1.2, 1.45]],
  item: [["i", 0.1, 1.0, 1.05], ["a", 0.18, 1.2, 1.1]],
  win: [["a", 0.18, 1.0, 1.2], ["a", 0.18, 1.25, 1.4], ["e", 0.3, 1.5, 1.6]],
  lose: [["o", 0.55, 1.1, 0.72]],
  boost: [["u", 0.12, 1.0, 1.2], ["u", 0.3, 1.3, 1.7]],
  drift: [["i", 0.45, 1.1, 1.3]],
  gotitem: [["o", 0.16, 1.2, 1.0], ["i", 0.16, 1.15, 1.3]],
  flash: [["e", 0.2, 1.3, 1.25], ["a", 0.35, 1.2, 0.85]],
  splash: [["a", 0.12, 1.4, 1.4], ["a", 0.25, 1.3, 1.0]],
};

export class Audio {
  constructor() {
    this.ctx = null;
    this.buf = new Map();     // eigene Aufnahmen: id -> AudioBuffer
    this.engines = new Map();
    this.musicOn = true;
    this.vol = 0.8;
  }
  ensure() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return true; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = this.vol; this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain(); this.sfxBus.gain.value = 0.6; this.sfxBus.connect(this.master);
      this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = 0.22; this.musicBus.connect(this.master);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return true;
    } catch (e) { return false; }
  }
  t() { return this.ctx.currentTime; }

  tone(freq, dur, { type = "square", vol = 0.25, at = 0, slide = 0, bus } = {}) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, this.t() + at);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), this.t() + at + dur);
    g.gain.setValueAtTime(0.0001, this.t() + at);
    g.gain.exponentialRampToValueAtTime(vol, this.t() + at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, this.t() + at + dur);
    o.connect(g); g.connect(bus || this.sfxBus);
    o.start(this.t() + at); o.stop(this.t() + at + dur + 0.05);
  }
  noise(dur, { vol = 0.3, at = 0, f0 = 800, f1 = 800, q = 1, type = "bandpass" } = {}) {
    if (!this.ctx) return;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, this.t() + at); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), this.t() + at + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, this.t() + at); g.gain.exponentialRampToValueAtTime(0.0001, this.t() + at + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxBus);
    s.start(this.t() + at); s.stop(this.t() + at + dur + 0.05);
  }

  // ---------- eigene Aufnahmen
  async decode(blob) {
    this.ensure();
    const ab = await blob.arrayBuffer();
    const b = await this.ctx.decodeAudioData(ab.slice(0));
    return this.trim(b);
  }
  // Stille am Anfang/Ende abschneiden
  trim(b) {
    const ch = b.getChannelData(0), n = ch.length;
    let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(ch[i]));
    const th = Math.max(0.015, peak * 0.06);
    let a = 0, e = n - 1;
    while (a < n && Math.abs(ch[a]) < th) a++;
    while (e > a && Math.abs(ch[e]) < th) e--;
    const pad = Math.floor(b.sampleRate * 0.03);
    a = Math.max(0, a - pad); e = Math.min(n - 1, e + pad * 3);
    if (e - a < b.sampleRate * 0.05) return b;
    const out = this.ctx.createBuffer(b.numberOfChannels, e - a, b.sampleRate);
    for (let c = 0; c < b.numberOfChannels; c++) out.copyToChannel(b.getChannelData(c).subarray(a, e), c);
    // weich ein-/ausblenden
    const fade = Math.min(400, (e - a) >> 3);
    for (let c = 0; c < out.numberOfChannels; c++) { const d = out.getChannelData(c); for (let i = 0; i < fade; i++) { d[i] *= i / fade; d[d.length - 1 - i] *= i / fade; } }
    return out;
  }
  async loadProfile(clips) {
    const next = new Map();
    for (const [id, c] of clips) { try { next.set(id, await this.decode(c.blob)); } catch (e) { console.warn("Aufnahme kaputt", id, e); } }
    this.buf = next;
  }
  async setClip(id, blob) {
    if (!blob) { this.buf.delete(id); return; }
    this.buf.set(id, await this.decode(blob));
  }
  playBuf(b, { bus, rate = 1, gain = 1, loop = false } = {}) {
    if (!this.ensure()) return null;
    const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = loop; s.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = gain;
    s.connect(g); g.connect(bus || this.sfxBus); s.start();
    return { src: s, gain: g, stop: () => { try { s.stop(); } catch (e) {} g.disconnect(); } };
  }

  // ---------- Fahrerstimmen
  voice(driver, line) {
    if (!this.ensure()) return;
    const now = this.t();
    if (this.voiceBusy && this.voiceBusy[driver] > now) return;
    (this.voiceBusy ||= {})[driver] = now + 0.6;
    const b = this.buf.get(`voice.${driver}.${line}`);
    if (b) { this.playBuf(b, { gain: 1.4 }); return; }
    this.synthVoice(driver, line);
  }
  synthVoice(driver, line) {
    const f = VOICE_PITCH[driver] || 150;
    let at = 0;
    for (const [v, dur, p0, p1] of LINES[line] || LINES.item) {
      const o = this.ctx.createOscillator(); o.type = "sawtooth";
      o.frequency.setValueAtTime(f * p0, this.t() + at); o.frequency.linearRampToValueAtTime(f * p1, this.t() + at + dur);
      const vib = this.ctx.createOscillator(), vg = this.ctx.createGain(); vib.frequency.value = 6; vg.gain.value = f * 0.02; vib.connect(vg); vg.connect(o.frequency);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, this.t() + at); g.gain.exponentialRampToValueAtTime(0.5, this.t() + at + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, this.t() + at + dur);
      for (const ff of VOWEL[v]) { const bp = this.ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = ff; bp.Q.value = 6; o.connect(bp); bp.connect(g); }
      g.connect(this.sfxBus);
      o.start(this.t() + at); o.stop(this.t() + at + dur + 0.05); vib.start(this.t() + at); vib.stop(this.t() + at + dur + 0.05);
      at += dur * 0.92;
    }
  }

  // Vorhoeren im Audio-Profil-Menue
  preview(item) {
    if (!this.ensure()) return () => {};
    this.stopPreview();
    const b = this.buf.get(item.id);
    let stop = () => {};
    if (item.cat === "music") {
      if (b) { const h = this.playBuf(b, { bus: this.musicBus, loop: true, gain: 2.5 }); stop = () => h && h.stop(); }
      else { this.music(item.id.slice(6)); stop = () => this.stopMusic(); }
      const t = setTimeout(stop, 12000); const s0 = stop; stop = () => { clearTimeout(t); s0(); };
    } else if (item.line === "engine") {
      // Hochdrehen ueber 2,5 Sekunden
      const id = "__preview";
      let sp = 0; const iv = setInterval(() => { sp = Math.min(30, sp + 1.2); this.engine(id, sp, false, true, item.driver); }, 100);
      const end = () => { clearInterval(iv); this.engine(id, 0, false, false, item.driver); const e = this.engines.get(id); if (e) { e.stop && e.stop(); this.engines.delete(id); } };
      const t = setTimeout(end, 2600); stop = () => { clearTimeout(t); end(); };
    } else if (item.cat === "voice") { this.voiceBusy = {}; this.voice(item.driver, item.line); }
    else this.sfx(item.id.slice(4));
    this.stopPreview = () => { stop(); this.stopPreview = () => {}; };
    return this.stopPreview;
  }
  stopPreview() {}

  sfx(name) {
    if (!this.ensure()) return;
    const rec = this.buf.get("sfx." + name);
    if (rec) { this.playBuf(rec, { gain: name === "letsgo" ? 1.8 : 1.3 }); return; }
    if (name === "letsgo") {
      // Platzhalter, bis Sonja es einspricht
      try { const u = new SpeechSynthesisUtterance("Let's go!"); u.lang = "en-US"; u.rate = 1.15; u.pitch = 1.35; u.volume = 1; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
      return;
    }
    switch (name) {
      case "beep": this.tone(440, 0.25, { vol: 0.3 }); break;
      case "go": this.tone(880, 0.6, { vol: 0.3 }); this.tone(1320, 0.6, { vol: 0.15, type: "triangle" }); break;
      case "box": [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.08, { at: i * 0.05, vol: 0.15 })); break;
      case "got": this.tone(1046, 0.15, { type: "triangle", vol: 0.25 }); this.tone(1568, 0.2, { type: "triangle", vol: 0.2, at: 0.08 }); break;
      case "boost": this.noise(0.6, { f0: 300, f1: 3000, vol: 0.35, q: 2 }); this.tone(200, 0.5, { type: "sawtooth", slide: 3, vol: 0.12 }); break;
      case "spark": this.tone(1800, 0.05, { type: "square", vol: 0.08 }); break;
      case "hit": this.tone(160, 0.35, { type: "sawtooth", slide: 0.3, vol: 0.3 }); this.noise(0.3, { f0: 500, f1: 100, vol: 0.4 }); break;
      case "wall": this.noise(0.15, { f0: 300, f1: 80, vol: 0.4, type: "lowpass" }); break;
      case "crash": this.noise(0.45, { f0: 1800, f1: 90, vol: 0.7, type: "lowpass" }); this.tone(95, 0.3, { type: "sine", vol: 0.5, slide: 0.5 }); [1400, 1900, 2600].forEach((f, i) => this.tone(f, 0.12, { type: "square", vol: 0.06, at: 0.02 + i * 0.03, slide: 0.7 })); this.noise(0.25, { at: 0.05, f0: 5000, f1: 2500, vol: 0.18, type: "highpass" }); break;
      case "lastlap": [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.16, { at: i * 0.11, vol: 0.2 })); this.tone(1319, 0.35, { at: 0.48, vol: 0.16, type: "triangle" }); break;
      case "step": this.noise(0.05, { f0: 700 + Math.random() * 300, f1: 160, vol: 0.16, q: 1.2 }); this.tone(85 + Math.random() * 15, 0.05, { type: "sine", vol: 0.12, slide: 0.7 }); break;
      case "bump": this.tone(140, 0.12, { type: "sine", vol: 0.45, slide: 0.6 }); this.noise(0.1, { f0: 900, f1: 300, vol: 0.3, q: 1.5 }); this.tone(520, 0.05, { type: "triangle", vol: 0.12 }); break;
      case "land": this.tone(75, 0.22, { type: "sine", vol: 0.55, slide: 0.55 }); this.noise(0.2, { f0: 600, f1: 120, vol: 0.35, type: "lowpass" }); this.tone(260, 0.06, { type: "triangle", vol: 0.1, at: 0.03 }); break;
      case "throw": this.noise(0.25, { f0: 2000, f1: 600, vol: 0.2, q: 3 }); break;
      case "drop": this.tone(120, 0.15, { type: "triangle", vol: 0.3 }); break;
      case "pfand": this.tone(1568, 0.08, { type: "triangle", vol: 0.2 }); this.tone(2093, 0.15, { type: "triangle", vol: 0.2, at: 0.06 }); break;
      case "camera": case "flash": this.noise(0.05, { f0: 4000, f1: 4000, vol: 0.5, type: "highpass" }); this.noise(0.08, { at: 0.09, f0: 3000, f1: 3000, vol: 0.4, type: "highpass" }); this.tone(2400, 0.4, { at: 0.12, type: "sine", vol: 0.1, slide: 0.7 }); break;
      case "siren": for (let i = 0; i < 4; i++) { this.tone(660, 0.3, { at: i * 0.6, type: "triangle", vol: 0.14 }); this.tone(880, 0.3, { at: i * 0.6 + 0.3, type: "triangle", vol: 0.14 }); } break;
      case "kontrolle": this.noise(0.7, { f0: 900, f1: 60, vol: 0.6, type: "lowpass" }); this.tone(880, 0.25, { type: "triangle", vol: 0.2 }); this.tone(660, 0.25, { at: 0.25, type: "triangle", vol: 0.2 }); break;
      case "vape": this.noise(0.9, { f0: 1200, f1: 400, vol: 0.25, q: 0.7 }); break;
      case "blind": this.noise(0.5, { f0: 900, f1: 300, vol: 0.2 }); break;
      case "lighter": this.noise(0.04, { f0: 5000, f1: 5000, vol: 0.3, type: "highpass" }); this.noise(0.5, { at: 0.05, f0: 600, f1: 400, vol: 0.12 }); break;
      case "doener": [523, 659, 784, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.1, { at: i * 0.08, type: "square", vol: 0.12 })); break;
      case "splash": this.noise(0.8, { f0: 1500, f1: 200, vol: 0.5 }); break;
      case "trick": this.tone(600, 0.2, { slide: 2, vol: 0.15 }); break;
      case "finish": [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.18, { at: i * 0.14, vol: 0.2 })); break;
      case "select": this.tone(660, 0.07, { vol: 0.15 }); break;
      case "confirm": this.tone(660, 0.07, { vol: 0.15 }); this.tone(990, 0.1, { at: 0.06, vol: 0.15 }); break;
    }
  }

  engine(id, speed, boost, on, driver, foot) {
    if (!this.ctx) return;
    const rec = driver && this.buf.get(`voice.${driver}.engine`);
    if (foot && !rec) on = false; // zu Fuss: kein Motor (Schritte kommen extra), ausser es ist eine eigene Aufnahme da
    if (rec) {
      let e = this.engines.get(id);
      if (!e || !e.rec) {
        if (e) { try { e.o.stop(); e.o2.stop(); } catch (x) {} e.g.disconnect(); }
        const h = this.playBuf(rec, { loop: true, gain: 0 });
        e = { rec: true, h, g: h.gain, stop: () => h.stop() };
        this.engines.set(id, e);
      }
      const sp = Math.abs(speed), now = performance.now(), rate = 0.6 + sp / 28 + (boost ? 0.15 : 0), vol = on ? 0.55 : 0;
      if (now - (e.lastT || 0) < 50 && Math.abs(rate - (e.lastR || 0)) < 0.02 && vol === e.lastV) return;
      e.lastT = now; e.lastR = rate; e.lastV = vol;
      const t = this.t();
      e.h.src.playbackRate.cancelScheduledValues(t); e.h.src.playbackRate.setTargetAtTime(rate, t, 0.08);
      e.g.gain.cancelScheduledValues(t); e.g.gain.setTargetAtTime(vol, t, 0.1);
      return;
    }
    let e = this.engines.get(id);
    if (e && e.rec) { e.stop(); this.engines.delete(id); e = null; }
    if (!e) {
      const o = this.ctx.createOscillator(), o2 = this.ctx.createOscillator();
      const f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      o.type = "sawtooth"; o2.type = "square"; f.type = "lowpass"; f.frequency.value = 600; g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(this.sfxBus);
      o.start(); o2.start();
      e = { o, o2, f, g };
      this.engines.set(id, e);
    }
    const sp = Math.abs(speed);
    const gear = sp % 9;
    const fr = 45 + sp * 3.2 + gear * 4 + (boost ? 40 : 0), vol = on ? 0.045 : 0, now = performance.now();
    // nur bei spuerbarer Aenderung und hoechstens ~20x pro Sekunde (sonst sammeln sich tausende Automationen an)
    if (now - (e.lastT || 0) < 50 && Math.abs(fr - (e.lastF || 0)) < 3 && vol === e.lastV) return;
    e.lastT = now; e.lastF = fr; e.lastV = vol;
    const t = this.t();
    for (const [p, v, tc] of [[e.o.frequency, fr, 0.05], [e.o2.frequency, fr / 2, 0.05], [e.f.frequency, 400 + sp * 40, 0.05], [e.g.gain, vol, 0.08]]) { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tc); }
  }
  stopEngines() {
    for (const e of this.engines.values()) { if (e.rec) { e.stop(); continue; } try { e.o.stop(); e.o2.stop(); } catch (x) {} e.g.disconnect(); }
    this.engines.clear();
  }

  // Kleine Chiptune-Schleifen pro Strecke
  music(song) {
    this.stopMusic();
    if (!this.musicOn || !this.ensure()) return;
    const rec = this.buf.get("music." + song);
    if (rec) { this.musicRec = this.playBuf(rec, { bus: this.musicBus, loop: true, gain: 2.5 }); return; }
    const S = SONGS[song] || SONGS.schemmerhofen;
    const spb = 60 / S.bpm / 2; // Achtel
    let step = 0;
    let next = this.t() + 0.1;
    this.musicTimer = setInterval(() => {
      while (next < this.t() + 0.3) {
        const i = step % S.lead.length;
        const n = S.lead[i], b = S.bass[step % S.bass.length];
        if (n) this.tone(midi(n), spb * 0.9, { type: S.leadType || "square", vol: 0.12, at: next - this.t(), bus: this.musicBus });
        if (b) this.tone(midi(b), spb * 0.95, { type: "triangle", vol: 0.22, at: next - this.t(), bus: this.musicBus });
        if (step % 2 === 0) this.drum(next, step % 8 === 4);
        next += spb; step++;
      }
    }, 100);
  }
  drum(at, snare) {
    const t = at - this.t();
    if (snare) this.noiseMusic(0.08, t, 2000, 0.12); else this.tone(70, 0.1, { type: "sine", vol: 0.3, at: t, slide: 0.5, bus: this.musicBus });
  }
  noiseMusic(dur, at, f, vol) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const fl = this.ctx.createBiquadFilter(); fl.type = "highpass"; fl.frequency.value = f;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, this.t() + at); g.gain.exponentialRampToValueAtTime(0.0001, this.t() + at + dur);
    s.connect(fl); fl.connect(g); g.connect(this.musicBus); s.start(this.t() + at); s.stop(this.t() + at + dur);
  }
  stopMusic() { if (this.musicTimer) clearInterval(this.musicTimer); this.musicTimer = null; if (this.musicRec) { this.musicRec.stop(); this.musicRec = null; } }
}

function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

const SONGS = {
  // Dorf-Polka-artig
  schemmerhofen: { bpm: 150, leadType: "square",
    lead: [72, 0, 76, 0, 79, 0, 76, 0, 77, 0, 74, 0, 71, 0, 74, 0, 72, 0, 76, 0, 79, 81, 79, 76, 77, 76, 74, 71, 72, 0, 0, 0],
    bass: [48, 55, 48, 55, 50, 55, 43, 55, 48, 55, 48, 55, 43, 50, 48, 0] },
  // Drive-Thru-Funk
  mcd: { bpm: 112, leadType: "sawtooth",
    lead: [69, 0, 72, 69, 0, 74, 0, 72, 0, 69, 0, 67, 69, 0, 0, 0, 76, 0, 74, 72, 0, 74, 0, 72, 69, 0, 67, 0, 69, 0, 0, 0],
    bass: [45, 45, 0, 45, 48, 0, 50, 0, 45, 45, 0, 45, 43, 0, 40, 0] },
  // Sommer am See
  baggersee: { bpm: 128, leadType: "triangle",
    lead: [79, 0, 76, 0, 74, 76, 0, 79, 0, 81, 79, 0, 76, 0, 74, 0, 72, 0, 74, 76, 0, 74, 0, 72, 0, 69, 72, 0, 74, 0, 0, 0],
    bass: [48, 0, 55, 0, 53, 0, 52, 0, 50, 0, 55, 0, 48, 0, 43, 0] },
};
