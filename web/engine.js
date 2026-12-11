/* Tempo engine: filtering, planning and statistics. No DOM, so it can be tested on its own. */
(function (root, factory) { const m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.TempoEngine = m; })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
const LIMITS = { impact: 'Jumping / high impact', 'deep-knee': 'Deep knee bends', overhead: 'Overhead lifting', 'loaded-bend': 'Loaded bending', twisting: 'Twisting', running: 'Running' };
const EQUIPMENT = { bodyweight: 'Bodyweight', dumbbells: 'Dumbbells', bench: 'Bench', kettlebells: 'Kettlebells', barbell: 'Barbell', bands: 'Resistance bands', ball: 'Exercise or medicine ball', 'pullup-bar': 'Pull-up bar', 'foam-roll': 'Foam roller', gym: 'Full gym' };

/* Activities the catalogue lacks: it has no plain outdoor walk or run/walk intervals. */
const EXTRA = [
  { id: 'tempo-walk', name: 'Brisk walk', level: 'beginner', category: 'cardio', equipment: null, mechanic: null, force: null, primaryMuscles: ['quadriceps'], secondaryMuscles: ['calves', 'glutes', 'hamstrings'], images: [], instructions: ['Walk tall with relaxed shoulders and an easy arm swing.', 'Pick a pace that raises your heart rate without leaving you breathless.', 'Slow down for the last minute or two.'], own: true },
  { id: 'tempo-march', name: 'March in place', level: 'beginner', category: 'cardio', equipment: null, mechanic: null, force: null, primaryMuscles: ['quadriceps'], secondaryMuscles: ['calves', 'abdominals'], images: [], instructions: ['Stand tall with your feet hip-width apart.', 'Lift one knee to a comfortable height, lower it, then switch sides.', 'Swing your arms and keep a steady rhythm. One foot stays on the floor at all times.'], own: true },
  { id: 'tempo-intervals', name: 'Run / walk intervals', level: 'beginner', category: 'cardio', equipment: null, mechanic: null, force: null, primaryMuscles: ['quadriceps'], secondaryMuscles: ['calves', 'glutes', 'hamstrings'], images: [], instructions: ['Start by walking for a few minutes.', 'Run gently when the timer says run. You should still be able to speak.', 'Walk when the timer says walk. Walk longer whenever you need to.'], own: true },
  { id: 'tempo-run', name: 'Easy run', level: 'intermediate', category: 'cardio', equipment: null, mechanic: null, force: null, primaryMuscles: ['quadriceps'], secondaryMuscles: ['calves', 'glutes', 'hamstrings'], images: [], instructions: ['Begin slower than feels necessary.', 'Hold an easy, conversational pace.', 'Walk for a minute at any point if you need it.'], own: true }
];

const nameRules = {
  impact: /jump|\bhops?\b|burpee|skip|plyo|\bbound|sprint|leap|rocket|butt kick|carioca|\brun|\bjog|skat|rope jumping|jacks?\b(?!knife)|box .*(toss|throw)|quick step|start technique|acceleration|claw series|double kettlebell (jerk|snatch)|clean|snatch|\bjerk/,
  'deep-knee': /squat|lunge|step-?\s?ups?\b|leg press|thruster|clean|snatch|\bjerk|wall sit|pistol|hack|jump|plie|frog|stairmaster|step mill|prowler|sled|yoke|tire|atlas|get-?up|sumo/,
  overhead: /overhead|shoulder press|military|arnold|push press|\bjerk|snatch|thruster|clean and press|clean & press|handstand|get-?up|windmill|behind the neck|bradford|cuban|log lift|pullover|two-arm kettlebell press|standing .*press|seated .*(dumbbell|barbell|cable|kettlebell).* press|press sit-up|anti-gravity|upright row|wall ball|see-saw|pulldown|pull-?ups?\b|chin-?ups?\b|side to side chins|hanging/,
  'loaded-bend': /deadlift|good ?morning|bent[- ]over|bent knee|clean|snatch|swing|hyperextension|stiff[- ]leg|pull through|rack pull|atlas|tire|t-bar|romanian|farmer|stone|sumo|two-arm row|keg|one-arm .*row|barbell rear delt row|yoke|toe touch/,
  twisting: /twist|rotat|russian|windmill|wood ?chop|cross-body crunch|oblique|side bend|landmine|get-?up|judo|air bike|bicycle|elbow to knee|crossover|cross over|across|scissor|iron cross|side jackknife|pallof|around the world/,
  running: /\brun|\bjog|sprint|treadmill|start technique|acceleration|claw series|fast skipping/
};
const textRules = {
  impact: /\bjump|\bhop(ping)?\b|\bleap|explode (up|off)|leave the ground|as high as (you can|possible) (in|into)/,
  'deep-knee': /\bsquat|\blunge|deep knee|thighs? (is|are) parallel|upper legs? .{0,30}parallel/,
  overhead: /overhead|(above|over) (your|the) head|arms (are )?(fully )?extended (straight )?up/,
  'loaded-bend': /bend(ing)? (slightly )?(forward )?(at|from) (the|your) (waist|hips?)|bend(ing)? over|bend(ing)? forward|torso .{0,40}parallel to the (floor|ground)|bent over/,
  twisting: /\btwist|rotat(e|ing) (your |the )?(torso|upper body|trunk|waist|body|hips)|turn (your )?(torso|upper body|waist)/,
  running: /\bsprint|\bjogging\b|\brunning\b/
};
function tagsFor(ex) {
  const name = ex.name.toLowerCase(), steps = (ex.instructions || []).join(' ').toLowerCase(), out = [];
  for (const key of Object.keys(LIMITS)) if (nameRules[key].test(name) || textRules[key].test(steps)) out.push(key);
  const add = k => { if (!out.includes(k)) out.push(k) };
  if (ex.category === 'plyometrics') add('impact');
  if (['olympic weightlifting', 'strongman'].includes(ex.category)) ['deep-knee', 'loaded-bend', 'impact'].forEach(add);
  if (ex.primaryMuscles.includes('shoulders') && /press|push-up/.test(name)) add('overhead');
  if (ex.id === 'tempo-intervals' || ex.id === 'tempo-run') { add('running'); add('impact') }
  if (['tempo-walk', 'tempo-march'].includes(ex.id)) return [];
  if (ex.name === 'Walking, Treadmill') return [];
  return out;
}
/* What you need to own. Every entry must be available. */
function kitFor(ex) {
  const n = ex.name.toLowerCase(), t = (ex.instructions || []).join(' ').toLowerCase(), need = new Set();
  const map = { 'body only': null, dumbbell: 'dumbbells', barbell: 'barbell', kettlebells: 'kettlebells', bands: 'bands', 'medicine ball': 'ball', 'exercise ball': 'ball', 'foam roll': 'foam-roll' };
  const eq = ex.equipment;
  if (eq && !(eq in map)) need.add('gym'); else if (eq && map[eq]) need.add(map[eq]);
  if (/pull-?ups?\b|chin-?up|chin\/|hanging|muscle up|body-up/.test(n)) need.add('pullup-bar');
  if (/inverted row|^dips|parallel bar|hyperextensions \(back|smith|machine|cable|decline (crunch|oblique|reverse)/.test(n)) need.add('gym');
  if (/exercise ball|medicine ball/.test(n)) need.add('ball');
  if (/\bbox\b/.test(n) || (eq === 'barbell' && /\brack\b/.test(t))) need.add('gym');
  if (/bench(?! dips)|incline (?!push)|decline (?!push)|preacher/.test(n) || (eq && eq !== 'body only' && /\bbench\b/.test(t))) need.add('bench');
  if (need.has('gym')) return ['gym'];
  return [...need];
}
const NEVER_AUTO = /guillotine|behind the neck|neck exercise|lying face (up|down) plate|with chains|with bands|partner|janda|bottoms up|spell caster|isometric|vertical swing|prone manual|butt-ups|looking at ceiling|linear |claw series|wipers|wind sprints|iron cross|board press|gorilla|chain /i;
const STAPLES = new Set(['Pushups', 'Incline Push-Up', 'Push-Up Wide', 'Bodyweight Squat', 'Bodyweight Walking Lunge', 'Split Squats', 'Butt Lift (Bridge)', 'Single Leg Glute Bridge', 'Plank', 'Dead Bug', 'Crunches', 'Reverse Crunch', 'Side Bridge', 'Bench Dips', 'Mountain Climbers', 'Glute Kickback', 'Superman', 'Pelvic Tilt Into Bridge', 'Dumbbell Bench Press', 'Dumbbell Squat', 'Dumbbell Lunges', 'One-Arm Dumbbell Row', 'Bent Over Two-Dumbbell Row', 'Standing Dumbbell Press', 'Seated Dumbbell Press', 'Side Lateral Raise', 'Dumbbell Bicep Curl', 'Hammer Curls', 'Stiff-Legged Dumbbell Deadlift', 'Goblet Squat', 'One-Arm Kettlebell Row', 'One-Arm Kettlebell Swings', 'Band Pull Apart', 'Squats - With Bands', 'Shoulder Press - With Bands', 'Leg Press', 'Seated Cable Rows', 'Wide-Grip Lat Pulldown', 'Machine Bench Press', 'Leg Extensions', 'Lying Leg Curls', 'Seated Leg Curl', 'Barbell Squat', 'Barbell Deadlift', 'Romanian Deadlift', 'Bent Over Barbell Row', 'Barbell Bench Press - Medium Grip', 'Barbell Shoulder Press', 'Pullups', 'Chin-Up', 'Triceps Pushdown', 'Face Pull', 'Standing Calf Raises', 'Standing Dumbbell Calf Raise', 'Standing Dumbbell Triceps Extension', 'Tricep Dumbbell Kickback', 'Hyperextensions With No Hyperextension Bench', 'Reverse Flyes']);

function prepare(db) {
  return db.concat(EXTRA).map(ex => Object.assign({}, ex, { tags: tagsFor(ex), kit: kitFor(ex), timed: ex.category === 'stretching' || ex.category === 'cardio' || (ex.force === 'static' && ex.category === 'strength') || /plank|side bridge/i.test(ex.name) && !/push/i.test(ex.name), track: trackerFor(ex) }));
}
/* Plain words in a clinician note switch on the matching limit. Shown to the person, never silent. */
function limitsFromNote(note) {
  const t = String(note || '').toLowerCase(), out = [];
  if (/jump|impact|plyo|hopp/.test(t)) out.push('impact');
  if (/squat|lunge|kneel|knee bend|deep knee|bend.{0,12}knee/.test(t)) out.push('deep-knee');
  if (/overhead|above (my |the |your )?(head|shoulder)/.test(t)) out.push('overhead');
  if (/deadlift|bend(ing)? (over|forward|down|at)|heavy lift|lift(ing)? (from|off) the (floor|ground)|loaded bend/.test(t)) out.push('loaded-bend');
  if (/twist|rotat/.test(t)) out.push('twisting');
  if (/\brun|\bjog|sprint/.test(t)) out.push('running');
  return out;
}
const activeLimits = s => [...new Set([...(s.restrictions || []).filter(x => x !== 'none'), ...limitsFromNote(s.clinicianNotes)])];
const PAIN = {
  knee: { m: ['quadriceps', 'hamstrings', 'calves'], t: ['deep-knee', 'impact', 'running'] },
  back: { m: ['lower back', 'middle back', 'lats', 'traps', 'abdominals'], t: ['loaded-bend', 'twisting', 'impact', 'running'] },
  shoulder: { m: ['shoulders', 'chest', 'triceps', 'lats', 'traps'], t: ['overhead'] },
  hip: { m: ['glutes', 'abductors', 'adductors', 'quadriceps', 'hamstrings'], t: ['deep-knee', 'loaded-bend', 'impact', 'running'] },
  neck: { m: ['neck', 'traps', 'shoulders'], t: ['overhead'] },
  wrist: { m: ['forearms', 'chest', 'triceps', 'biceps'], t: ['overhead'] },
  ankle: { m: ['calves'], t: ['impact', 'running', 'deep-knee'] },
  other: { m: [], t: ['impact'] }
};
const RED = ['chest', 'breathless', 'dizzy'];
function readiness(s) {
  const d = s.daily || ['none'];
  if (d.some(x => RED.includes(x))) return { level: 'stop' };
  if (d.includes('fever')) return { level: 'rest' };
  if (d.some(x => ['pain', 'sore', 'cold'].includes(x)) || ['Low', 'A little low'].includes(s.energy)) return { level: 'light' };
  return { level: ['Great'].includes(s.energy) ? 'strong' : 'normal' };
}
/* Why an exercise is off today; null means it is fine. */
function blockedBy(ex, s) {
  const hit = activeLimits(s).find(k => ex.tags.includes(k));
  if (hit) return 'Matches your limit: ' + LIMITS[hit];
  if ((s.daily || []).includes('pain')) for (const a of (s.painAreas || [])) { const r = PAIN[a]; if (r && !['tempo-walk', 'tempo-march'].includes(ex.id) && (r.t.some(k => ex.tags.includes(k)) || r.m.some(m => ex.primaryMuscles.includes(m)))) return 'Works an area you marked as painful today' }
  return null;
}
function hasKit(ex, s) {
  const own = new Set(s.equipment && s.equipment.length ? s.equipment : ['bodyweight']);
  return own.has('gym') || ex.kit.every(k => own.has(k));
}
function levelOk(ex, s) {
  if (s.experience === 'experienced') return true;
  return ex.level === 'beginner';
}
function suggestible(ex, s) {
  if (blockedBy(ex, s) || !hasKit(ex, s) || !levelOk(ex, s)) return false;
  if ((s.hidden || []).includes(ex.id) || NEVER_AUTO.test(ex.name) || /partner/i.test((ex.instructions || []).join(' '))) return false;
  if (['olympic weightlifting', 'strongman', 'powerlifting'].includes(ex.category)) return s.experience === 'experienced' && (s.goal || []).includes('strength') && ex.level !== 'expert';
  if (ex.level === 'expert') return false;
  if (readiness(s).level === 'light' && (ex.tags.includes('impact') || ex.level !== 'beginner')) return false;
  return true;
}
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
function rng(seed) { let a = seed; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const dayKey = (d = new Date()) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) };

const SLOTS = { quads: ['quadriceps'], hinge: ['hamstrings', 'glutes', 'lower back'], glutes: ['glutes', 'abductors', 'adductors'], chest: ['chest'], back: ['lats', 'middle back'], shoulders: ['shoulders'], biceps: ['biceps'], triceps: ['triceps'], arms: ['biceps', 'triceps'], core: ['abdominals'], calves: ['calves'] };
const FOCUS = {
  'Full body': [['quads', 'chest', 'back', 'hinge', 'core', 'shoulders', 'arms', 'calves'], ['hinge', 'shoulders', 'quads', 'back', 'core', 'chest', 'arms', 'glutes']],
  'Upper body': [['chest', 'back', 'shoulders', 'biceps', 'triceps', 'core', 'back', 'chest']],
  'Lower body + core': [['quads', 'hinge', 'core', 'glutes', 'calves', 'quads', 'core', 'hinge']]
};
function dose(ex, s, over = {}) {
  const r = readiness(s).level, light = r === 'light', exp = s.experience === 'experienced', goals = s.goal || [];
  if (ex.category === 'cardio') { const secs = over.secs || (light ? 300 : 600); return { id: ex.id, kind: 'time', sets: 1, secs, rest: 0 } }
  if (ex.category === 'stretching') return { id: ex.id, kind: 'hold', sets: over.sets || (light ? 1 : 2), secs: light ? 20 : 30, rest: 10 };
  if (ex.timed) return { id: ex.id, kind: 'hold', sets: light ? 1 : exp ? 3 : 2, secs: light ? 15 : exp ? 45 : 25, rest: 45 };
  let sets, reps, rest;
  if (goals.includes('strength')) [sets, reps, rest] = exp ? [4, 6, 120] : [3, 8, 90];
  else if (goals.includes('fitness')) [sets, reps, rest] = exp ? [3, 12, 60] : [2, 12, 60];
  else [sets, reps, rest] = exp ? [3, 10, 75] : [2, 10, 60];
  if (['abdominals', 'calves'].includes(ex.primaryMuscles[0])) { reps = 12; rest = Math.min(rest, 60) }
  const last = [...(s.workoutLog || [])].reverse().find(x => x.effort);
  if (last && last.effort === 'hard') sets--; else if (last && last.effort === 'easy' && !light) sets++;
  if (r === 'strong' && exp) sets++;
  /* Chosen at each level-up: every step adds a rep, every third step adds a set. Never applied on light days. */
  const ch = light ? Math.min(0, s.challenge || 0) : (s.challenge || 0); reps = Math.max(4, reps + ch); if (ch >= 3) sets += Math.floor(ch / 3);
  if (light) { sets--; reps = Math.max(5, Math.round(reps * .7)); rest = Math.max(rest, 75) }
  return { id: ex.id, kind: 'reps', sets: Math.max(1, Math.min(5, sets)), reps, rest };
}
const itemSeconds = it => it.sets * ((it.kind === 'reps' ? it.reps * 4 : it.secs) + it.rest) + 25;
const planMinutes = items => Math.max(1, Math.round(items.reduce((a, x) => a + itemSeconds(x), 0) / 60));
function pick(pool, score) { let best = null, top = -1e9; for (const ex of pool) { const v = score(ex); if (v > top) { top = v; best = ex } } return best }
function scorer(s, rand, avoid = []) {
  const recent = new Map(); (s.workoutLog || []).slice(-6).reverse().forEach((w, i) => (w.items || []).forEach(x => { if (!recent.has(x.id)) recent.set(x.id, i) }));
  const own = s.equipment || [];
  return ex => (STAPLES.has(ex.name) ? 3 : 0) + (ex.mechanic === 'compound' ? 1 : 0) + ((s.favorites || []).includes(ex.id) ? 2.5 : 0) + (ex.kit.length && !ex.kit.includes('gym') ? 2 : 0) + (own.includes('gym') && ex.kit.includes('gym') ? 2 : 0) - (recent.has(ex.id) ? Math.max(.8, 4 - recent.get(ex.id)) : 0) - (ex.images && ex.images.length ? 0 : 2) - (avoid.includes(ex.id) ? 4 : 0) + (s.camera !== false && ex.track ? 1 : 0) + rand() * 3;
}
const guided = s => (s.workoutLog || []).filter(x => x.kind !== 'quick');
function nextType(s) {
  if (s.todayType && s.todayType !== 'auto') return s.todayType;
  let a = (s.activities || []).filter(x => ['strength', 'running', 'mobility'].includes(x));
  if (!a.length) a = (s.goal || []).includes('running') ? ['running', 'strength'] : ['strength'];
  else if ((s.goal || []).includes('running') && !a.includes('running')) a = [...a, 'running'];
  else if ((s.goal || []).includes('strength') && !a.includes('strength')) a = [...a, 'strength'];
  return a[guided(s).length % a.length];
}
function intervals(s, secs) {
  const [run, walk] = s.experience === 'returning' ? [120, 90] : [60, 120], seg = [['Warm-up walk', 180]]; let left = secs - 300;
  while (left >= run + walk) { seg.push(['Run', run], ['Walk', walk]); left -= run + walk }
  seg.push(['Cool-down walk', 120 + Math.max(0, left)]); return seg.map(([label, secs]) => ({ label, secs }));
}
function buildPlan(s, db, opt = {}) {
  const ready = readiness(s), key = opt.day || dayKey(), type = nextType(s);
  if (ready.level === 'stop' || ready.level === 'rest') return { blocked: ready.level, items: [], type };
  const rand = rng(hash(key + '|' + (opt.shuffle || 0) + '|' + type + '|' + guided(s).length)), score = scorer(s, rand, opt.avoid);
  const light = ready.level === 'light', budget = parseInt(s.duration || '20', 10) * 60;
  const pool = db.filter(ex => suggestible(ex, s)), used = new Set(), items = [], byName = n => pool.find(x => x.name === n && !used.has(x.id));
  const add = (ex, section, over) => { if (!ex) return false; used.add(ex.id); items.push(Object.assign(dose(ex, s, over), { section }, over)); return true };
  const total = () => items.reduce((a, x) => a + itemSeconds(x), 0);
  const stretch = (muscles, section, over) => add(pick(pool.filter(x => x.category === 'stretching' && !x.kit.includes('foam-roll') && !used.has(x.id) && !(section === 'Cool-down' && x.tags.includes('impact')) && !(section === 'Cool-down' && /squat|raise|inchworm|superman|greatest|windmill|glute-ham|locust|circles|toe touch|chest stretch$/i.test(x.name)) && (!muscles || x.primaryMuscles.some(m => muscles.includes(m)))), score), section, over);
  let title;
  if (type === 'running') {
    const main = Math.max(360, budget - (budget > 900 ? 240 : 150)), canRun = x => pool.some(p => p.id === x);
    const gym = (s.equipment || []).includes('gym') ? pool.filter(x => x.category === 'cardio' && !x.own && !/prowler|skating|bicycling$|trail|burpee|jack|boxing/i.test(x.name)) : [];
    if (gym.length && rand() < .5) { const ex = pick(gym, score); title = 'Cardio: ' + ex.name; add(ex, 'Main', { secs: main }) }
    else if (!light && s.experience === 'experienced' && canRun('tempo-run')) { title = 'Easy run'; add(pool.find(x => x.id === 'tempo-run'), 'Main', { secs: main }) }
    else if (!light && canRun('tempo-intervals')) { title = 'Run / walk intervals'; add(pool.find(x => x.id === 'tempo-intervals'), 'Main', { secs: main, segments: intervals(s, main) }) }
    else { const indoor = (s.location || []).length === 1 && s.location[0] === 'home'; const ex = pool.find(x => x.id === (indoor ? 'tempo-march' : 'tempo-walk')); title = ex.name; add(ex, 'Main', { secs: light ? Math.round(main * .7) : main }) }
    for (const m of [['calves'], ['hamstrings'], ['quadriceps'], ['glutes']]) if (total() < budget - 30) stretch(m, 'Cool-down', { sets: 1 });
  } else if (type === 'mobility') {
    title = 'Mobility and recovery'; const order = [['lower back', 'middle back'], ['hamstrings'], ['shoulders', 'chest'], ['quadriceps', 'glutes'], ['calves'], ['abductors', 'adductors'], ['neck', 'traps', 'lats'], ['abdominals', 'triceps', 'biceps', 'forearms']];
    const roll = pool.filter(x => x.kit.includes('foam-roll')); if (roll.length) { add(pick(roll, score), 'Foam roll'); items[items.length - 1].sets = 1 }
    let i = 0, miss = 0; while (total() < (light ? .7 : .92) * budget && miss < order.length) { if (stretch(order[i++ % order.length], 'Mobility')) miss = 0; else miss++ }
  } else {
    const n = guided(s).filter(x => x.kind === 'strength' || !x.kind).length, days = s.days || 3;
    const focus = opt.focus || (days >= 4 ? ['Upper body', 'Lower body + core', 'Full body'][n % 3] : 'Full body'), orders = FOCUS[focus], order = orders[n % orders.length];
    title = focus + ' strength';
    if (budget >= 1200) { const warm = ['tempo-march', ...(light ? [] : ['Jumping_Jacks'])].map(id => pool.find(x => x.id === id)).filter(Boolean); add(warm[Math.floor(rand() * warm.length)], 'Warm-up', { secs: budget >= 1800 ? 180 : 120 }); if (budget >= 1800) { const a = byName('Arm Circles') || byName('Shoulder Circles'); if (a) add(a, 'Warm-up', { sets: 1 }) } }
    const cool = budget >= 1800 ? 2 : 1, reserve = cool * 65, cap = (light ? .72 : 1) * budget; let i = 0, miss = 0;
    const main = pool.filter(x => ['strength', 'powerlifting', 'olympic weightlifting'].includes(x.category));
    const strong = (s.goal || []).includes('strength'), want = (budget <= 900 ? 3 : budget <= 1200 ? 4 : budget <= 1800 ? 5 : budget <= 2700 ? 7 : 8) - (strong && budget > 900 ? 1 : 0) - (light ? 1 : 0);
    const maxRest = budget <= 1200 ? 60 : budget <= 1800 ? 90 : 120, room = (cap - reserve - total()) / want, full = [];
    const addNext = () => { while (miss < order.length) { const slot = order[i++ % order.length], ex = pick(main.filter(x => !used.has(x.id) && x.primaryMuscles.some(m => SLOTS[slot].includes(m))), score); if (!ex) { miss++; continue } miss = 0; const it = dose(ex, s); it.rest = Math.min(it.rest, maxRest); const plannedSets = it.sets; while (it.sets > 1 && itemSeconds(it) > room + 10) it.sets--; used.add(ex.id); items.push(Object.assign(it, { section: 'Main' })); full.push([it, plannedSets]); return it } return null };
    for (let k = 0; k < want; k++) if (!addNext()) break;
    for (let grew = true; grew;) { grew = false; for (const [it, max] of full) if (it.sets < max && total() + reserve + (itemSeconds(it) - 25) / it.sets <= cap + 30) { it.sets++; grew = true } }
    while (items.length < 14 && total() + reserve + 150 < cap) { const it = addNext(); if (!it) break; if (total() + reserve > cap + 60) { used.delete(it.id); items.pop(); break } }
    const worked = items.filter(x => x.section === 'Main').map(x => db.find(e => e.id === x.id).primaryMuscles[0]);
    for (let c = 0; c < cool; c++) stretch(worked.slice(c), 'Cool-down', { sets: 1 }) || stretch(null, 'Cool-down', { sets: 1 });
  }
  /* Few safe exercises left (many limits or sore areas): top up with easy walking instead of a tiny session. */
  if (type !== 'running' && total() < .6 * budget * (light ? .75 : 1)) { const ex = pool.find(x => x.id === 'tempo-walk' && !used.has(x.id)); if (ex) { const it = Object.assign(dose(ex, s, { secs: Math.min(1200, Math.max(180, Math.round((.7 * budget - total()) / 60) * 60)) }), { section: 'Easy cardio' }), at = items.findIndex(x => x.section === 'Cool-down'); items.splice(at < 0 ? items.length : at, 0, it) } }
  return { title, type, light, items, minutes: planMinutes(items), matched: pool.length, day: key, shuffle: opt.shuffle || 0 };
}
/* Alternatives for one exercise: same muscles first, all limits still applied. */
function alternatives(id, s, db, exclude = [], n = 8) {
  const cur = db.find(x => x.id === id); if (!cur) return [];
  const rand = rng(hash(id + dayKey())), score = scorer(s, rand), grp = c => c === 'cardio' ? 'c' : c === 'stretching' ? 's' : 'm';
  return db.filter(x => x.id !== id && !exclude.includes(x.id) && suggestible(x, s) && grp(x.category) === grp(cur.category) && (grp(cur.category) === 'c' || x.primaryMuscles.some(m => cur.primaryMuscles.includes(m)))).map(x => [score(x), x]).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
}
/* Exercises the camera can follow. Order matters: first match wins. */
const TRACK = [
  ['plank', /^plank$|^side bridge$/], ['jack', /^jumping jacks$/],
  ['pushup', /push-?\s?ups?\b/, /handstand|plyo|single-arm|side plank|suspended|clock/],
  ['pullup', /pull-?ups?\b|chin-?up/, /scapular|gorilla|kneeling|band|rocky|one arm|muscle/],
  ['lunge', /lunge|split squat/, /stretch|jump|sprint|cable|crossover|get-up/],
  ['squat', /squat/, /jump|jerk|stretch|lying|clean|snatch|sissy|machine|thruster|one leg|single|pistol|kneeling|frog|get-up|\bsit squats/],
  ['hinge', /deadlift|good morning/, /one-leg|single|one-arm|side|seated|deficit|axle|car /],
  ['bridge', /bridge|barbell hip thrust/, /side|single|plyo|glute bridge with|leg|london/],
  ['situp', /sit-?ups?\b/, /3\/4|jackknife|janda|frog|press sit|decline|otis|weighted|suspended/],
  ['lateral', /lateral raise|side laterals?\b/, /front|lying|bent|cable|one-arm|incline|rear|seated bent|internal/],
  ['press', /shoulder press|military press|dumbbell press$|arnold|kettlebell press|overhead press/, /bench|incline|decline|close-grip|floor|smith|machine|leverage|cable|lying|tate|seesaw|push|one-arm|seated/],
  ['curl', /curl/, /leg|wrist|hamstring|finger|crunch|lying|preacher|incline|prone|cable|machine|spider|drag|zottman|high|reverse plate|flexor|overhead|seated leg|floor|ball/],
  ['row', /bent over .*row|one-arm (dumbbell|kettlebell) row|two-arm kettlebell row/, /low-pulley|bar row$|long bar|smith/],
  ['extend', /triceps? extension|tricep dumbbell kickback|triceps pushdown/, /lying|decline|incline|floor|cable|machine|low|speed/],
  ['bench', /bench press|chest press|floor press/, /smith|machine|leverage|cable|one arm|one-arm|leg-over|extended|pallof|alternating|reverse triceps/],
  ['dip', /^bench dips$|dips - /],
  ['kick', /^glute kickback$/],
  ['legraise', /lying leg raise|^leg raise/, /side/],
  ['lateral', /^front (dumbbell|two-dumbbell) raise$/]
];
function trackerFor(ex) {
  const n = ex.name.toLowerCase(); if (['stretching', 'olympic weightlifting', 'plyometrics', 'strongman'].includes(ex.category)) return null;
  for (const [id, yes, no] of TRACK) if (yes.test(n) && !(no && no.test(n))) return { id, alternate: /alternat/.test(n) };
  return null;
}
/* ---- levels ----
   A level is worth 100 points, built from the weekly routine the person set. No deadline, one workout a day counts, and recovery earns points too. */
const LEVELS = [['Largo', 'slow and steady'], ['Adagio', 'finding ease'], ['Andante', 'walking pace'], ['Moderato', 'settled in'], ['Allegretto', 'picking up'], ['Allegro', 'quick and bright'], ['Vivace', 'full of life'], ['Presto', 'really moving'], ['Prestissimo', 'flat out'], ['Virtuoso', 'you set the tempo']];
const levelName = n => LEVELS[Math.min(n, LEVELS.length) - 1][0], levelGloss = n => LEVELS[Math.min(n, LEVELS.length) - 1][1];
/* Colours for the tracker drawn over your body. A small reward at some levels. */
const SKINS = [['Red', 1, '#ff3b4e'], ['Ice', 2, '#8fe3ff'], ['Coral', 3, '#ff9f80'], ['Violet', 5, '#cdb0ff'], ['Gold', 8, '#ffd45e']];
/* One optional challenge a week, worth 15 bonus beats. None of them reward training on more days. */
function weekly(s, now = new Date()) {
  const m = monday(now), key = dayKey(m), from = m.getTime(), all = s.workoutLog || [], at = x => x.ts || fromKey(x.dayKey).getTime(), rows = all.filter(x => at(x) >= from), old = new Set(all.filter(x => at(x) < from).flatMap(x => (x.items || []).map(i => i.id)));
  const list = [{ id: 'felt', text: 'Tell Tempo how 2 workouts felt', n: rows.filter(x => x.effort).length, of: 2 }, { id: 'stretch', text: 'Stretch for 10 minutes', n: rows.filter(x => x.kind === 'mobility').reduce((a, x) => a + (x.minutes || 0), 0), of: 10 }, { id: 'new', text: 'Try 3 exercises you’ve never logged', n: new Set(rows.flatMap(x => (x.items || []).map(i => i.id)).filter(i => !old.has(i))).size, of: 3 }, { id: 'full', text: 'Finish 2 workouts, every set', n: rows.filter(x => x.full).length, of: 2 }];
  if (s.camera !== false) list.push({ id: 'cam', text: 'Count 40 reps on camera', n: rows.flatMap(x => (x.items || []).flatMap(i => i.sets)).filter(x => x.cam).reduce((a, x) => a + (x.reps || 0), 0), of: 40 });
  const c = list[Math.floor((from + 2592e5) / 6048e5) % list.length]; c.n = Math.min(c.n, c.of); return Object.assign(c, { key, pts: 15, done: c.n >= c.of });
}
function levelStatus(s) {
  const g = s.game || { level: 1, from: 0 }, rows = guided(s).filter(x => (x.ts || fromKey(x.dayKey).getTime() + 432e5) >= g.from), days = new Set(rows.map(x => x.dayKey)).size, want = Math.max(1, Math.min(6, g.days || s.days || 3)), fullWant = Math.max(1, Math.ceil(want / 2));
  const goals = [{ id: 'days', text: `Train on ${want} ${want === 1 ? 'day' : 'different days'}`, n: days, of: want, pts: 50 }, { id: 'full', text: `Finish ${fullWant} ${fullWant === 1 ? 'workout' : 'workouts'}, every set`, n: rows.filter(x => x.full).length, of: fullWant, pts: 30 }, { id: 'recover', text: 'Make time for one stretch', n: rows.filter(x => x.kind === 'mobility').length, of: 1, pts: 20 }];
  for (const x of goals) { x.n = Math.min(x.n, x.of); x.got = Math.round(x.pts * x.n / x.of) }
  const bonus = g.bonus || 0, score = Math.min(100, goals.reduce((a, x) => a + x.got, 0) + bonus); return { level: g.level, name: levelName(g.level), gloss: levelGloss(g.level), score, bonus, goals, ready: score >= 100 };
}
/* ---- statistics ---- */
const monday = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x };
function weeks(log, n = 8, now = new Date()) { const out = [], m = monday(now); for (let i = n - 1; i >= 0; i--) { const a = new Date(m); a.setDate(a.getDate() - 7 * i); const keys = Array.from({ length: 7 }, (_, d) => { const x = new Date(a); x.setDate(x.getDate() + d); return dayKey(x) }), rows = log.filter(x => keys.includes(x.dayKey)); out.push({ start: a, keys, minutes: rows.reduce((t, x) => t + (x.minutes || 0), 0), sessions: rows.length, days: new Set(rows.map(x => x.dayKey)).size }) } return out }
/* Weeks in a row that met the weekly target. The current week only ever helps. */
function weekStreak(log, target, now = new Date()) { const w = weeks(log, 104, now).reverse(); let n = w[0].days >= target ? 1 : 0; for (let i = 1; i < w.length && w[i].days >= target; i++) n++; return n }
function dayStreak(log, now = new Date()) { const days = new Set(log.map(x => x.dayKey)), d = new Date(now.getFullYear(), now.getMonth(), now.getDate()); if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1); let n = 0; while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1) } return n }
function history(log, id) { return log.filter(w => (w.items || []).some(x => x.id === id)).map(w => ({ dayKey: w.dayKey, sets: w.items.filter(x => x.id === id).flatMap(x => x.sets) })) }
function bests(log) { const out = {}; for (const w of log) for (const it of w.items || []) for (const st of it.sets) { const b = out[it.id] || (out[it.id] = { id: it.id, name: it.name, weight: 0, atReps: 0, reps: 0, secs: 0, n: 0, last: '' }); b.n++; b.last = w.dayKey; if ((st.weight || 0) > b.weight || ((st.weight || 0) === b.weight && b.weight && (st.reps || 0) > b.atReps)) { b.weight = st.weight || 0; b.atReps = st.reps || 0 } b.reps = Math.max(b.reps, st.reps || 0); b.secs = Math.max(b.secs, st.secs || 0) } return Object.values(out) }
function muscleSets(log, db, days = 28, now = new Date()) { const from = new Date(now); from.setDate(from.getDate() - days + 1); const lo = dayKey(from), map = new Map(db.map(x => [x.id, x])), out = {}; for (const w of log) if (w.dayKey >= lo) for (const it of w.items || []) { const ex = map.get(it.id); if (ex && ex.category !== 'stretching' && ex.category !== 'cardio') for (const m of ex.primaryMuscles) out[m] = (out[m] || 0) + it.sets.length } return Object.entries(out).sort((a, b) => b[1] - a[1]) }
/* Rough energy use. MET values from the 2024 Adult Compendium of Physical Activities:
   resistance training with mixed effort ≈ 5, run/walk intervals ≈ 7, stretching ≈ 2.3, brisk walking ≈ 4.
   kcal ≈ MET × body weight in kg × hours. Good for a ballpark only; real burn varies a lot from person to person. */
const MET = { strength: 5, running: 7, mobility: 2.3, quick: 4.5, walking: 4, hiking: 6, cycling: 6.8, swimming: 7, workout: 5 };
function kcal(minutes, kind, kg) { return Math.round((MET[kind] || 5) * (kg || 70) * (minutes || 0) / 60) }
/* Last result and a small nudge once every planned rep was done with a weight. */
function lastTime(log, id, item) { const h = history(log, id); if (!h.length) return null; const sets = h[h.length - 1].sets, w = Math.max(...sets.map(x => x.weight || 0)); return { sets, weight: w, ready: !!(w && item && item.kind === 'reps' && sets.length >= item.sets && sets.every(x => (x.reps || 0) >= item.reps)) } }
return { levelStatus, levelName, levelGloss, weekly, SKINS, LIMITS, EQUIPMENT, EXTRA, prepare, tagsFor, kitFor, limitsFromNote, activeLimits, readiness, blockedBy, hasKit, suggestible, buildPlan, alternatives, dose, itemSeconds, planMinutes, intervals, nextType, dayKey, fromKey, weeks, weekStreak, dayStreak, history, bests, muscleSets, lastTime, guided, monday, kcal, MET };
});
