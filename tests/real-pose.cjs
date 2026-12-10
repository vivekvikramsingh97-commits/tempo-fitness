/* Runs Google's real pose model on photos of real people (each exercise's start and end position),
   then plays those poses to Tempo's rep counter at phone speed: 15 frames a second, 6 reps. */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../www/'), OUT = path.join(__dirname, 'out/'); fs.mkdirSync(WWW + '_real', { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
const RAW = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';
const SET = [['squat', 'Bodyweight_Squat'], ['squat', 'Dumbbell_Squat'], ['squat', 'Goblet_Squat'], ['lunge', 'Dumbbell_Lunges'], ['lunge', 'Split_Squat_with_Dumbbells'], ['pushup', 'Pushups'], ['pushup', 'Incline_Push-Up'], ['curl', 'Dumbbell_Bicep_Curl'], ['curl', 'Hammer_Curls'], ['press', 'Standing_Dumbbell_Press'], ['press', 'Dumbbell_Shoulder_Press'], ['lateral', 'Side_Lateral_Raise'], ['lateral', 'Front_Dumbbell_Raise'], ['hinge', 'Stiff-Legged_Dumbbell_Deadlift'], ['hinge', 'Romanian_Deadlift'], ['bridge', 'Butt_Lift_Bridge'], ['situp', 'Sit-Up'], ['pullup', 'Pullups'], ['pullup', 'Chin-Up'], ['row', 'Bent_Over_Two-Dumbbell_Row'], ['row', 'One-Arm_Dumbbell_Row'], ['extend', 'Tricep_Dumbbell_Kickback'], ['extend', 'Standing_Dumbbell_Triceps_Extension'], ['bench', 'Dumbbell_Bench_Press'], ['dip', 'Bench_Dips'], ['kick', 'Glute_Kickback'], ['legraise', 'Flat_Bench_Lying_Leg_Raise'], ['jack', 'Jumping_Jacks'], ['plank', 'Plank']];
(async () => {
  const db = JSON.parse(fs.readFileSync(WWW + 'exercises.json')), jobs = [];
  for (const [rule, id] of SET) { const ex = db.find(x => x.id === id); if (!ex) continue; const files = []; for (const k of [0, 1]) { const f = `_real/${id}-${k}.jpg`; if (!fs.existsSync(WWW + f)) { const r = await fetch(RAW + ex.images[k]); if (!r.ok) { console.log(`skipped ${id}: photo ${k} returned ${r.status}`); break } fs.writeFileSync(WWW + f, Buffer.from(await r.arrayBuffer())) } files.push(f) } if (files.length === 2 && files.every(f => fs.existsSync(WWW + f))) jobs.push({ rule, id, files, alternate: /alternat/i.test(ex.name) }) }
  const b = await chromium.launch(), p = await b.newPage(); await p.goto(process.env.TEMPO_URL || 'http://127.0.0.1:4174/');
  const rows = await p.evaluate(async jobs => {
    const T = TempoTracker, { FilesetResolver, PoseLandmarker } = await import('./pose/vision_bundle.js'), fs = await FilesetResolver.forVisionTasks('./pose/wasm');
    const lm = await PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: './pose/pose_landmarker_lite.task', delegate: 'CPU' }, runningMode: 'IMAGE', numPoses: 1 });
    const load = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src });
    const out = [];
    for (const j of jobs) {
      const imgs = await Promise.all(j.files.map(load)); if (imgs.includes(null)) { out.push({ ...j, broken: true }); continue } const poses = imgs.map(i => lm.detect(i).landmarks?.[0] || null), w = imgs[0].naturalWidth, h = imgs[0].naturalHeight, R = T.RULES[j.rule];
      const val = p => { if (!p) return null; const q = p.map(a => ({ x: a.x * w, y: a.y * h, visibility: a.visibility })); const v = R.get(q); return v === null ? null : Math.round(v * 100) / 100 };
      const gate = p => { if (!p || !R.gate) return true; return R.gate(p.map(a => ({ x: a.x * w, y: a.y * h, visibility: a.visibility }))) };
      const c = new T.Counter(j.rule, { alternate: j.alternate }); let t = 0;
      /* 6 reps: hold each position for 0.8 s, with small jitter like a real camera. */
      for (let r = 0; r < 6; r++) for (const k of [0, 1]) for (let f = 0; f < 12; f++) { t += 66; const p = poses[k] && poses[k].map(a => ({ ...a, x: a.x + (Math.random() - .5) * .004, y: a.y + (Math.random() - .5) * .004 })); c.update(p, w, h, t) }
      const sc = p => p && p.map(a => ({ x: a.x * w, y: a.y * h, visibility: a.visibility })), ang = (a, b, c) => { const x = a.x - b.x, y = a.y - b.y, u = c.x - b.x, v = c.y - b.y; return Math.round(Math.acos(Math.max(-1, Math.min(1, (x * u + y * v) / (Math.hypot(x, y) * Math.hypot(u, v))))) * 180 / Math.PI) };
      const extra = poses.map(p => { p = sc(p); if (!p) return null; const torso = Math.hypot(p[11].x - p[23].x, p[11].y - p[23].y) || 1; return { kneeL: ang(p[23], p[25], p[27]), kneeR: ang(p[24], p[26], p[28]), hipL: ang(p[11], p[23], p[25]), hipR: ang(p[12], p[24], p[26]), elbL: ang(p[11], p[13], p[15]), elbR: ang(p[12], p[14], p[16]), drop: Math.round(((p[27].y + p[28].y) / 2 - (p[23].y + p[24].y) / 2) / torso * 100) / 100, lean: Math.round(Math.atan2(Math.abs(p[11].y - p[23].y), Math.abs(p[11].x - p[23].x)) * 180 / Math.PI), vis: [13, 14, 15, 16, 25, 26, 27, 28].map(i => Math.round(p[i].visibility * 100) / 100).join(',') } });
      out.push({ ...j, extra, found: poses.map(Boolean), start: val(poses[0]), end: val(poses[1]), gate: poses.map(gate), reps: c.reps, held: Math.round(c.held / 1000), from: R.from, to: R.to });
    }
    return out;
  }, jobs);
  await b.close();
  const line = r => r.broken ? `${r.id.padEnd(36)} ${r.rule.padEnd(9)} photo would not load` : `${r.id.padEnd(36)} ${r.rule.padEnd(9)} ${r.rule === 'plank' ? `held ${r.held}s of about 4.5`.padEnd(15) : `${r.reps} of 6 reps`.padEnd(15)} photos: ${r.start} -> ${r.end} (counts ${r.from} -> ${r.to})${r.found.includes(false) ? ' NO BODY FOUND' : ''}${r.gate.includes(false) ? ' gate off ' + r.gate : ''}`;
  const more = rows.filter(r => !r.broken).map(r => `${r.id}\n   start ${JSON.stringify(r.extra[0])}\n   end   ${JSON.stringify(r.extra[1])}`).join('\n');
  console.log(more + '\n');
  const text = rows.map(line).join('\n'), ok = rows.filter(r => !r.broken && (r.rule === 'plank' ? r.held >= 4 : r.reps >= 5)).length;
  console.log(text + `\n\n${ok} of ${rows.length} exercises counted correctly from real photos.`);
  /* Some catalogue photos are taken from an angle the camera can't judge, so a few misses are expected. Fail on a clear drop. */
  if (ok < rows.length - 4) { console.error('Fewer exercises counted than expected'); process.exitCode = 1 } fs.writeFileSync(OUT + 'real-pose.txt', text); fs.writeFileSync(OUT + 'real-pose.json', JSON.stringify(rows, null, 1));
})().catch(e => { console.error(e); process.exit(1) });
