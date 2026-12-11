/* Tempo tracker: turns MediaPipe pose landmarks into rep counts. The counting rules are Tempo's own. */
(function (root, factory) { const m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.TempoTracker = m; })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
/* How sure the model must be that a joint is in view. Some rules accept less, for hands above the head. */
let VIS = .45;
const deg = 180 / Math.PI, seen = p => p && Number(p.visibility ?? 1) > VIS;
const angle = (a, b, c) => { const x = a.x - b.x, y = a.y - b.y, u = c.x - b.x, v = c.y - b.y, m = Math.hypot(x, y) * Math.hypot(u, v); return m ? Math.acos(Math.max(-1, Math.min(1, (x * u + y * v) / m))) * deg : null };
const L = { sh: 11, el: 13, wr: 15, hip: 23, kn: 25, an: 27 }, R = { sh: 12, el: 14, wr: 16, hip: 24, kn: 26, an: 28 };
const joint = (p, s, a, b, c) => seen(p[s[a]]) && seen(p[s[b]]) && seen(p[s[c]]) ? angle(p[s[a]], p[s[b]], p[s[c]]) : null;
const both = (p, a, b, c) => [joint(p, L, a, b, c), joint(p, R, a, b, c)];
const mean = v => { v = v.filter(x => x !== null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null };
const least = v => { v = v.filter(x => x !== null); return v.length ? Math.min(...v) : null };
/* Lean of the shoulder-hip line: 0 = lying flat, 90 = upright. */
const lean = p => { for (const s of [L, R]) if (seen(p[s.sh]) && seen(p[s.hip])) { const a = p[s.sh], b = p[s.hip]; return Math.atan2(Math.abs(a.y - b.y), Math.abs(a.x - b.x)) * deg } return null };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/* from: value at the starting position. to: value at the far end. A rep is from -> to -> back to from. */
const RULES = {
  squat: { how: 'Sit your hips back and down, then stand up tall.', name: 'Squat', view: 'Side-on or facing the camera', ready: 'Stand tall to begin', go: 'Lower down', back: 'Stand back up', from: 150, to: 122, get: p => least(both(p, 'hip', 'kn', 'an')), gate: p => lean(p) === null || lean(p) > 35 },
  lunge: { how: 'Step out, lower your back knee, then push back up.', name: 'Lunge or split squat', view: 'Side-on', ready: 'Stand tall to begin', go: 'Lower into the lunge', back: 'Push back up', from: 140, to: 105, get: p => mean(both(p, 'hip', 'kn', 'an')), gate: p => lean(p) === null || lean(p) > 50 },
  pushup: { how: 'Lower your chest with a straight body, then push up.', name: 'Push-up', view: 'Side-on, phone low to the ground', ready: 'Start with your arms straight', go: 'Lower your chest', back: 'Push up', from: 150, to: 100, get: p => mean(both(p, 'sh', 'el', 'wr')), gate: p => lean(p) !== null && lean(p) < 50 },
  curl: { how: 'Keep your elbows by your sides and curl up slowly.', name: 'Biceps curl', view: 'Facing the camera or slightly side-on', ready: 'Start with your arms down', go: 'Curl up', back: 'Lower slowly', from: 140, to: 70, arms: true, joint: ['sh', 'el', 'wr'], get: p => mean(both(p, 'sh', 'el', 'wr')), gate: p => lean(p) === null || lean(p) > 50 },
  press: { how: 'Press from your shoulders to straight arms overhead.', name: 'Shoulder press', view: 'Facing the camera', ready: 'Hands at shoulder height', go: 'Press up', back: 'Lower to your shoulders', from: 100, to: 150, arms: true, joint: ['sh', 'el', 'wr'], get: p => mean(both(p, 'sh', 'el', 'wr')), farOk: p => [L, R].some(s => seen(p[s.wr]) && seen(p[s.sh]) && p[s.wr].y < p[s.sh].y), gate: p => lean(p) === null || lean(p) > 50 },
  lateral: { how: 'Lift your arms to shoulder height, then lower slowly.', name: 'Lateral raise', view: 'Facing the camera', ready: 'Start with your arms at your sides', go: 'Raise to shoulder height', back: 'Lower slowly', from: 35, to: 72, get: p => mean(both(p, 'hip', 'sh', 'el')), gate: p => lean(p) === null || lean(p) > 50 },
  hinge: { how: 'Push your hips back with a flat back, then stand tall.', name: 'Deadlift or good morning', view: 'Side-on', ready: 'Stand tall to begin', go: 'Hinge at your hips', back: 'Stand tall', from: 158, to: 118, get: p => mean(both(p, 'sh', 'hip', 'kn')) },
  bridge: { how: 'Press through your heels and lift your hips.', name: 'Glute bridge', view: 'Side-on, phone low to the ground', ready: 'Start with your hips down', go: 'Lift your hips', back: 'Lower your hips', from: 150, to: 158, get: p => mean(both(p, 'sh', 'hip', 'kn')), gate: p => lean(p) !== null && lean(p) < 50 },
  situp: { how: 'Curl up until you’re sitting, then lower slowly.', name: 'Sit-up', view: 'Side-on, phone low to the ground', ready: 'Lie back to begin', go: 'Sit up', back: 'Lower back down', from: 108, to: 75, get: p => mean(both(p, 'sh', 'hip', 'kn')), startOk: p => lean(p) !== null && lean(p) < 35 },
  pullup: { how: 'Pull your chin towards the bar, then lower fully.', name: 'Pull-up', view: 'Facing the camera, bar in frame', ready: 'Hang with your arms straight', vis: .2, go: 'Pull up', back: 'Lower down', from: 140, to: 85, get: p => mean(both(p, 'sh', 'el', 'wr')), /* Arms overhead at the bottom tells a pull-up apart from a curl; at the top the hands are only by the face. */ startOk: p => [L, R].some(s => seen(p[s.wr]) && seen(p[s.sh]) && p[s.wr].y < p[s.sh].y) },
  jack: { how: 'Jump your feet out as your arms go up, then back in.', name: 'Jumping jack', view: 'Facing the camera', ready: 'Feet together, arms down', go: 'Jump out', back: 'Jump in', from: .25, to: .75, smooth: 2, get: p => { if (![11, 12, 15, 16, 27, 28].every(i => seen(p[i]))) return null; const w = Math.max(1, dist(p[11], p[12])), feet = Math.max(0, Math.min(1, (Math.abs(p[27].x - p[28].x) / w - .7) / 1)), up = ((p[15].y < p[11].y) + (p[16].y < p[12].y)) / 2; return Math.min(feet, up) + .0 * up } },
  row: { how: 'Lean forward with a flat back and pull your elbows up.', name: 'Bent-over row', view: 'Side-on', ready: 'Lean forward, arms hanging down', go: 'Pull up', back: 'Lower slowly', from: 145, to: 105, get: p => least(both(p, 'sh', 'el', 'wr')), gate: p => lean(p) !== null && lean(p) < 62 },
  extend: { how: 'Keep your upper arms still and straighten your elbows.', name: 'Triceps extension', view: 'Side-on', ready: 'Start with your elbows bent', vis: .2, go: 'Straighten your arms', back: 'Bend your elbows slowly', from: 100, to: 140, get: p => least(both(p, 'sh', 'el', 'wr')) },
  bench: { how: 'Lower to your chest with control, then press up.', name: 'Bench or floor press', view: 'Side-on, level with the bench', ready: 'Start with your arms straight', go: 'Lower slowly', back: 'Press up', from: 148, to: 105, get: p => mean(both(p, 'sh', 'el', 'wr')), gate: p => lean(p) !== null && lean(p) < 45 },
  dip: { how: 'Bend your elbows to lower, then push back up.', name: 'Bench dip', view: 'Side-on', ready: 'Start with your arms straight', go: 'Lower down', back: 'Push up', from: 140, to: 108, get: p => mean(both(p, 'sh', 'el', 'wr')), gate: p => lean(p) === null || lean(p) > 50 },
  kick: { how: 'On all fours, push one heel up and back.', name: 'Glute kickback', view: 'Side-on, phone low to the ground', ready: 'Start on all fours', go: 'Push your heel back', back: 'Bring your knee in', from: 145, to: 165, get: p => { const v = both(p, 'sh', 'hip', 'kn').filter(x => x !== null); return v.length ? Math.max(...v) : null }, gate: p => lean(p) !== null && lean(p) < 45 },
  legraise: { how: 'Keep your back down and lift your legs.', name: 'Leg raise', view: 'Side-on, phone low to the ground', ready: 'Lie flat with your legs down', go: 'Lift your legs', back: 'Lower slowly', from: 150, to: 115, get: p => mean(both(p, 'sh', 'hip', 'kn')), gate: p => lean(p) !== null && lean(p) < 35 },
  presence: { how: '', name: 'Timed move', view: 'Whole body in view', hold: true, hidden: true, ready: 'Step into view to start the timer', on: 'Keep going', get: p => [11, 12, 23, 24].filter(i => seen(p[i])).length >= 2 && [13, 14, 25, 26].some(i => seen(p[i])) ? 180 : null, gate: () => true },
  plank: { how: 'Hold a straight line from your shoulders to your heels.', name: 'Plank hold', view: 'Side-on, phone low to the ground', hold: true, ready: 'Get into your plank', on: 'Holding. Keep breathing', get: p => mean([L, R].map(s => joint(p, s, 'sh', 'hip', 'an'))), gate: p => lean(p) !== null && lean(p) < 35 }
};
class Counter {
  constructor(id, opt = {}) { this.id = id; this.rule = RULES[id]; this.reps = 0; this.held = 0; this.last = null; this.good = 0; this.cue = this.rule.ready; this.lanes = (opt.alternate && this.rule.arms ? [L, R] : [null]).map(side => ({ side, buf: [], phase: 'wait', at: -1e9 })) }
  /* points: normalised landmarks. w/h: real video size, so angles are true on portrait and landscape video. Returns true when something was counted. */
  update(points, w, h, now) {
    VIS = this.rule.vis || .45;
    const gap = this.last === null ? 0 : Math.min(250, now - this.last); this.last = now;
    const r = this.rule, p = points && points.length ? points.map(q => ({ x: q.x * w, y: q.y * h, visibility: q.visibility })) : null;
    if (!p) { this.cue = 'Step back until your body is in frame'; return false }
    if (r.hold) { const v = r.get(p), ok = v !== null && v > 150 && r.gate(p); if (v === null) this.cue = this.id === 'presence' ? r.ready : 'Show your shoulders, hips and ankles'; else if (ok) { this.good = now; const a = Math.floor(this.held / 1000); this.held += gap; this.cue = r.on; return Math.floor(this.held / 1000) !== a } else this.cue = r.gate(p) ? 'Straighten your body to continue' : r.ready; return false }
    let hit = false, any = false;
    for (const lane of this.lanes) {
      const v = lane.side ? joint(p, lane.side, ...r.joint) : r.get(p); if (v === null) continue; any = true;
      if (r.gate && !r.gate(p)) { lane.phase = 'wait'; lane.buf = []; this.cue = r.ready; continue }
      this.good = now; lane.buf.push(v); if (lane.buf.length > (r.smooth || 3)) lane.buf.shift();
      const m = lane.buf.reduce((a, b) => a + b, 0) / lane.buf.length, down = r.from > r.to, atStart = (down ? m >= r.from : m <= r.from) && (!r.startOk || r.startOk(p)), atEnd = (down ? m <= r.to : m >= r.to) && (!r.farOk || r.farOk(p));
      if (lane.phase === 'wait') { if (atStart) { lane.phase = 'start'; this.cue = r.go } else if (this.lanes.length === 1) this.cue = r.ready }
      else if (lane.phase === 'start' && atEnd) { lane.phase = 'end'; this.cue = r.back }
      else if (lane.phase === 'end' && atStart) { lane.phase = 'start'; if (now - lane.at > 450) { lane.at = now; this.reps++; hit = true } this.cue = r.go }
    }
    if (!any) this.cue = r.view.startsWith('Side') ? 'Turn side-on and step back' : 'Step back until your body is in frame';
    return hit;
  }
}
const EDGES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [28, 30], [30, 32]];
const PKG = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0', MODEL = 'https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite/resolve/main/pose_landmarker_lite.task';
/* Full field of view: the sensor's own aspect ratio, about 1280 px on the long side, and the lowest zoom. */
async function widest(stream) {
  const t = stream.getVideoTracks()[0]; if (!t?.getCapabilities) return;
  try {
    const c = t.getCapabilities(), want = {};
    if (c.width?.max && c.height?.max) { const k = Math.min(1, 1280 / Math.max(c.width.max, c.height.max)); want.width = { ideal: Math.round(c.width.max * k) }; want.height = { ideal: Math.round(c.height.max * k) } }
    if (c.resizeMode?.includes?.('none')) want.resizeMode = 'none';
    if (c.zoom?.min != null) want.advanced = [{ zoom: c.zoom.min }];
    if (Object.keys(want).length) await t.applyConstraints(want);
  } catch { try { const c = t.getCapabilities(); if (c.zoom?.min != null) await t.applyConstraints({ advanced: [{ zoom: c.zoom.min }] }) } catch { } }
}
/* One camera for the whole workout. off() releases the camera but keeps the pose model ready. */
class Camera {
  constructor({ video, canvas, onFrame, onError }) { Object.assign(this, { video, canvas, onFrame, onError }); this.on = false; this.run = 0 }
  async start(facing = 'user') {
    const run = ++this.run; this.halt();
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('insecure'), { name: 'Insecure' });
    /* Ask for the camera with no size: asking for a tall 720×1280 picture made phones crop the middle of the
       sensor, which looked zoomed in. widest() then raises the resolution at the sensor's own shape. */
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing } });
    await widest(stream);
    if (run !== this.run) { stream.getTracks().forEach(t => t.stop()); return false }
    this.stream = stream; this.video.srcObject = stream; await this.video.play(); this.onVideo?.();
    if (!this.task) {
      /* The phone apps carry the tracker inside; the website downloads it. */
      const own = typeof window !== 'undefined' && window.TEMPO_POSE ? new URL(window.TEMPO_POSE, document.baseURI).href : null;
      const { FilesetResolver, PoseLandmarker } = await import(own ? own + 'vision_bundle.js' : PKG + '/+esm'), files = await FilesetResolver.forVisionTasks(own ? own + 'wasm' : PKG + '/wasm');
      const o = { baseOptions: { modelAssetPath: own ? own + 'pose_landmarker_lite.task' : MODEL, delegate: 'GPU' }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .5 };
      let task; try { task = await PoseLandmarker.createFromOptions(files, o) } catch { o.baseOptions.delegate = 'CPU'; task = await PoseLandmarker.createFromOptions(files, o) }
      if (this.task || this.gone) { try { task.close() } catch { } } else this.task = task;
    }
    if (run !== this.run) return false;
    this.on = true; this.time = -1; this.loop(run); return true;
  }
  loop(run) {
    if (!this.on || run !== this.run) return; const v = this.video;
    if (v.readyState >= 2 && v.currentTime !== this.time) { this.time = v.currentTime; try { const now = performance.now(), pts = this.task.detectForVideo(v, now).landmarks?.[0]; drawPose(this.canvas, pts, v.videoWidth, v.videoHeight); this.onFrame(pts, v.videoWidth, v.videoHeight, now) } catch (e) { this.onError?.(e) } }
    requestAnimationFrame(() => this.loop(run));
  }
  halt() { this.on = false; this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; if (this.video) this.video.srcObject = null; this.canvas?.getContext('2d').clearRect(0, 0, this.canvas.width, this.canvas.height) }
  off() { this.run++; this.halt() }
  destroy() { this.gone = true; this.off(); try { this.task?.close() } catch { } this.task = null }
}
function drawPose(c, p, w, h) {
  if (!w) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h } const g = c.getContext('2d'); g.clearRect(0, 0, w, h); if (!p) return;
  g.strokeStyle = drawPose.color || '#ff3b4e'; g.lineWidth = Math.max(3, w * .009); g.lineCap = 'round';
  for (const [a, b] of EDGES) if (seen(p[a]) && seen(p[b])) { g.beginPath(); g.moveTo(p[a].x * w, p[a].y * h); g.lineTo(p[b].x * w, p[b].y * h); g.stroke() }
  g.fillStyle = '#f1ffd4'; p.forEach((q, i) => { if (i > 10 && seen(q)) { g.beginPath(); g.arc(q.x * w, q.y * h, Math.max(4, w * .011), 0, 7); g.fill() } });
}
return { RULES, Counter, Camera, drawPose, PKG, MODEL };
});
