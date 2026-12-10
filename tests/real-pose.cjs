/* Runs the real MediaPipe tracker, on photos of real people, through Tempo's real camera code.
   Each exercise's start and end photos become a short video that stands in for the camera. */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const O = path.join(__dirname, 'out/real/'); fs.mkdirSync(O, { recursive: true });
const RAW = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';
const SET = [['squat', 'Bodyweight_Squat'], ['squat', 'Dumbbell_Squat'], ['lunge', 'Dumbbell_Lunges'], ['lunge', 'Split_Squat_with_Dumbbells'], ['pushup', 'Pushups'], ['pushup', 'Incline_Push-Up'], ['curl', 'Dumbbell_Bicep_Curl'], ['curl', 'Hammer_Curls'], ['press', 'Standing_Dumbbell_Press'], ['press', 'Dumbbell_Shoulder_Press'], ['lateral', 'Side_Lateral_Raise'], ['hinge', 'Stiff-Legged_Dumbbell_Deadlift'], ['bridge', 'Butt_Lift_Bridge'], ['situp', 'Sit-Up'], ['pullup', 'Pullups'], ['row', 'Bent_Over_Two-Dumbbell_Row'], ['extend', 'Tricep_Dumbbell_Kickback'], ['bench', 'Dumbbell_Bench_Press'], ['dip', 'Bench_Dips'], ['kick', 'Glute_Kickback'], ['legraise', 'Flat_Bench_Lying_Leg_Raise'], ['plank', 'Plank']];
const BASE = process.env.TEMPO_URL || 'http://127.0.0.1:4174/';
(async () => {
  const db = JSON.parse(fs.readFileSync(path.join(__dirname, '../web/exercises.json'))), rows = [];
  for (const [rule, id] of SET) {
    const ex = db.find(x => x.id === id); if (!ex) { rows.push([id, rule, 'not in library']); continue }
    const f = []; for (const k of [0, 1]) { const r = await fetch(RAW + ex.images[k]); const p = `${O}${id}-${k}.jpg`; fs.writeFileSync(p, Buffer.from(await r.arrayBuffer())); f.push(p) }
    const v = `${O}${id}.mjpeg`; execFileSync('ffmpeg', ['-v', 'error', '-y', '-loop', '1', '-t', '1.2', '-i', f[0], '-loop', '1', '-t', '1.2', '-i', f[1], '-filter_complex', '[0]scale=640:426,setsar=1,fps=15[a];[1]scale=640:426,setsar=1,fps=15[b];[a][b]concat=n=2', '-pix_fmt', 'yuvj420p', '-q:v', '3', v]);
    const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + v] });
    const c = await b.newContext({ permissions: ['camera'] }), p = await c.newPage(); await p.goto(BASE);
    const out = await p.evaluate(async rule => {
      const T = TempoTracker, video = document.createElement('video'), canvas = document.createElement('canvas'); video.muted = true; document.body.append(video, canvas);
      const other = rule === 'plank' ? ['plank'] : [rule], counter = new T.Counter(rule), vals = []; let frames = 0, found = 0, t0 = 0;
      const seen = []; const cam = new T.Camera({ video, canvas, onFrame: (pts, w, h, now) => { frames++; if (pts) { found++; const q = pts.map(a => ({ x: a.x * w, y: a.y * h, visibility: a.visibility })); const v = T.RULES[rule].get(q); if (v !== null) seen.push(Math.round(v)) } counter.update(pts, w, h, now) } });
      try { await cam.start('user') } catch (e) { return { error: e.name + ': ' + e.message } }
      t0 = performance.now(); await new Promise(r => setTimeout(r, 15000)); const secs = (performance.now() - t0) / 1000; cam.destroy();
      return { reps: counter.reps, held: Math.round(counter.held / 1000), expect: Math.floor(secs / 2.4), frames, found, lo: Math.min(...seen), hi: Math.max(...seen), from: T.RULES[rule].from, to: T.RULES[rule].to };
    }, rule); await b.close();
    rows.push([id, rule, out.error || (rule === 'plank' ? `held ${out.held}s of 15` : `${out.reps} of about ${out.expect} reps`), out.error ? '' : `body found in ${out.found}/${out.frames} frames, measured ${out.lo} to ${out.hi}, needs ${out.from} and ${out.to}`]); console.log(rows.at(-1).join(' | '));
    if (out.error) { console.error('The tracker did not start'); process.exit(1) }
  }
  fs.writeFileSync(O + 'report.txt', rows.map(r => r.join(' | ')).join('\n'));
})().catch(e => { console.error(e); process.exit(1) });
