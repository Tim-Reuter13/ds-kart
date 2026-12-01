// 🧪 Test: Sprachchat nach Naehe. Handy-zu-Handy per WebRTC (PeerJS-Anrufe), Lautstaerke kommt vom Spiel:
// je naeher, desto lauter; Waende daempfen; Geister hoeren nur Geister; im Meeting hoeren alle Lebenden alle.
const ICE = { iceServers: [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  { urls: ["turn:eu-0.turn.peerjs.com:3478", "turn:us-0.turn.peerjs.com:3478"], username: "peerjs", credential: "peerjsp" },
] };

export function startVoice({ onId }) {
  const V = { id: null, calls: new Map(), byPlayer: new Map(), muted: false, ac: null, mic: null, peer: null, want: new Map() };
  const ac = V.ac = new (window.AudioContext || window.webkitAudioContext)();
  const resume = () => { if (ac.state !== "running") ac.resume(); };
  addEventListener("pointerdown", resume);
  navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false }).then((mic) => {
    V.mic = mic;
    const peer = V.peer = new Peer({ debug: 0, config: ICE });
    peer.on("open", (id) => { V.id = id; onId(id); });
    peer.on("call", (call) => { call.answer(mic); hook(call); });
    peer.on("disconnected", () => { try { peer.reconnect(); } catch (e) {} });
  }).catch((e) => { console.warn("Sprachchat: kein Mikrofon", e); });

  function hook(call) {
    V.calls.set(call.peer, call);
    call.on("stream", (stream) => {
      // Chrome braucht ein (stummes) Audio-Element, damit der Strom fliesst; die Lautstaerke regelt WebAudio
      const el = new Audio(); el.muted = true; el.srcObject = stream; el.play().catch(() => {});
      const src = ac.createMediaStreamSource(stream), gain = ac.createGain(); gain.gain.value = 0;
      src.connect(gain); gain.connect(ac.destination);
      call._v = { el, gain };
    });
    call.on("close", () => { V.calls.delete(call.peer); if (call._v) { try { call._v.gain.disconnect(); } catch (e) {} } });
    call.on("error", () => {});
  }
  // Liste aller Spieler mit Sprach-ID: wer die "groessere" ID hat, ruft an (sonst doppelte Verbindungen)
  V.peers = (list) => {
    V.byPlayer = new Map(list.map(([pid, vid]) => [pid, vid]));
    if (!V.peer || !V.id || !V.mic) { setTimeout(() => V.peers(list), 800); return; }
    for (const [, vid] of list) if (vid !== V.id && !V.calls.has(vid) && V.id > vid) hook(V.peer.call(vid, V.mic));
  };
  V.gains = (vg) => {
    for (const [pid, g] of Object.entries(vg)) {
      const vid = V.byPlayer.get(pid), call = vid && V.calls.get(vid);
      if (call && call._v) call._v.gain.gain.setTargetAtTime(V.muted ? 0 : g, ac.currentTime, 0.15);
    }
  };
  V.mute = (m) => { V.muted = m; if (V.mic) V.mic.getAudioTracks().forEach(t => t.enabled = !m); };
  V.tick = () => {};
  return V;
}
