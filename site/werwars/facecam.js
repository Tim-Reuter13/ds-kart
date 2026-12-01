// 🧪 Test: Facecam – Frontkamera, Gesicht oval ausschneiden und ein paar Mal pro Sekunde an die anderen schicken.
// Mit Gesichtserkennung (MediaPipe, wird bei Bedarf aus dem Netz geladen), sonst Ausschnitt aus der Bildmitte.
const W = 72, H = 90;

export async function startFacecam(sendFn) {
  const st = { last: null, on: true, stop() { this.on = false; try { stream.getTracks().forEach(t => t.stop()); } catch (e) {} } };
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 480 }, height: { ideal: 640 } }, audio: false }); }
  catch (e) { console.warn("Facecam: keine Kamera", e); return st; }
  const video = document.createElement("video"); video.playsInline = true; video.muted = true; video.srcObject = stream;
  await video.play().catch(() => {});
  // Gesichtserkennung (optional)
  let det = null;
  try {
    const vis = await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs");
    const files = await vis.FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
    det = await vis.FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite" }, runningMode: "VIDEO", minDetectionConfidence: 0.5 });
  } catch (e) { console.warn("Facecam: ohne Gesichtserkennung", e); }
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  let box = null; // geglaetteter Gesichtsausschnitt in Videopixeln
  const loop = () => {
    if (!st.on) return;
    const vw = video.videoWidth, vh = video.videoHeight;
    if (vw && vh) {
      let want = null;
      if (det) { try { const r = det.detectForVideo(video, performance.now()); const d = r.detections && r.detections[0]; if (d) { const b = d.boundingBox; const cx = b.originX + b.width / 2, cy = b.originY + b.height * 0.45, s = Math.max(b.width, b.height) * 1.55; want = { x: cx - s * 0.4, y: cy - s * 0.5, w: s * 0.8, h: s }; } } catch (e) {} }
      if (!want) { const s = Math.min(vw, vh) * 0.62; want = { x: vw / 2 - s * 0.4, y: vh * 0.42 - s * 0.5, w: s * 0.8, h: s }; }
      box = box ? { x: box.x + (want.x - box.x) * 0.35, y: box.y + (want.y - box.y) * 0.35, w: box.w + (want.w - box.w) * 0.35, h: box.h + (want.h - box.h) * 0.35 } : want;
      g.save(); g.clearRect(0, 0, W, H);
      g.beginPath(); g.ellipse(W / 2, H / 2, W / 2, H / 2, 0, 0, 7); g.clip();
      g.translate(W, 0); g.scale(-1, 1); // spiegeln wie ein Selfie
      g.drawImage(video, box.x, box.y, box.w, box.h, 0, 0, W, H);
      g.restore();
      const url = cv.toDataURL("image/webp", 0.62);
      const im = new Image(); im.src = url; st.last = im;
      sendFn(url);
    }
    setTimeout(loop, 230); // ~4 Bilder/s reichen fuer den Filter-Effekt
  };
  loop();
  return st;
}
