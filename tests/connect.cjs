/* Health Connect / Apple Health and Strava, with the phone side stubbed out. Run with the web app served on 4173. */
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); let bad = 0; const ok = (t, v) => { console.log((v ? 'PASS ' : 'FAIL ') + t); if (!v) bad++ };
  await p.addInitScript(() => {
    const day = 864e5, now = Date.now(), calls = window.calls = [];
    const no = () => Promise.resolve();
    window.TempoNative = { platform: 'android', ready: no, haptic: no, speak: null, awake: null, settings: no, onBack: no, onPause: no, exit: no, mirror() { }, restore: () => Promise.resolve(null), forget: no, share: no, remind: () => Promise.resolve(true),
      health: { name: 'Health Connect', status: () => Promise.resolve({ available: true, write: true }), connect: () => (calls.push('connect'), Promise.resolve({ available: true, write: true, read: true })), save: w => (calls.push(['save', w]), Promise.resolve()), recent: () => Promise.resolve([{ start: now - 3 * 36e5, end: now - 3 * 36e5 + 40 * 6e4, minutes: 40, type: 'running', source: 'Nike Run Club' }]), settings: no, steps: () => Promise.resolve(5123) },
      strava: { connect: (id, s) => (calls.push(['strava', id, s]), Promise.resolve('Vivek Singh')), disconnect: no, upload: w => (calls.push(['upload', w]), Promise.resolve(987)) } };
    localStorage.setItem('tempo-mobile-state-v1', JSON.stringify({ step: 9, name: 'Vivek', camAsked: true, trainDays: [0, 1, 2, 3, 4, 5, 6], activities: ['strength'], days: 7 }));
  });
  await p.goto('http://127.0.0.1:4173/'); await p.waitForFunction(() => window.tempo?.db?.length > 0);
  const S = f => p.evaluate(f), a = async (x, v) => { await p.click(`[data-a="${x}"]${v ? `[data-v="${v}"]` : ''}`); await p.waitForTimeout(350) };
  await a('go', 'profile'); ok('connected apps listed', /Connected apps/.test(await p.textContent('#screen')) && /Health Connect/.test(await p.textContent('#screen')));
  await a('health'); ok('health turns on', await S(() => tempo.state.health === true && calls.includes('connect')));
  ok('runs from other apps read', await S(() => tempo.state.outside.length === 1 && tempo.state.outside[0].source === 'Nike Run Club'));
  await a('strava'); ok('strava explains the keys', /Authorization Callback Domain/.test(await p.textContent('dialog')));
  await p.fill('#sid', '12345'); await p.fill('#ssec', 'x'.repeat(40)); await a('stravago');
  ok('strava connects', await S(() => tempo.state.strava?.name === 'Vivek Singh' && calls.some(x => x[0] === 'strava' && x[1] === '12345')));
  ok('keys not kept in Tempo data', await S(() => !JSON.stringify(tempo.state).includes('xxxxxxxxxx') && !localStorage.getItem('tempo-mobile-state-v1').includes('xxxxxxxxxx')));
  await a('go', 'home'); ok('steps on home', await S(() => [...document.querySelectorAll('.today [data-n]')].some(e => e.dataset.n === '5123')));
  ok('calories include the run', await S(() => +document.querySelector('.today .rt b span').dataset.n > 0));
  ok('week shows the run', await S(() => !!document.querySelector('.wk .away')));
  await S(() => { tempo.state.todayType = 'strength'; tempo.makePlan(); tempo.ui.view = 'plan'; tempo.render() }); await p.waitForTimeout(300);
  ok('plan goes easy on legs after a run', /easy on your legs/.test(await p.textContent('#screen')) && await S(() => /Upper body/.test(tempo.state.plan.title)));
  await S(() => { const w = { id: 'w1', dayKey: '2026-12-11', ts: Date.now() - 30 * 6e4, end: Date.now(), title: 'Full body strength', kind: 'strength', minutes: 30, items: [{ name: 'Squat', sets: [{ reps: 10 }, { reps: 10 }] }] }; tempo.state.workoutLog.push(w); return tempo.sendOut(w) });
  ok('workout saved to health', await S(() => calls.some(x => x[0] === 'save' && x[1].type === 'strength' && /Squat: 2 sets/.test(x[1].notes))));
  ok('workout uploaded to strava once', await S(() => calls.filter(x => x[0] === 'upload').length === 1 && tempo.state.workoutLog.at(-1).strava === 987));
  await S(() => tempo.sendOut(tempo.state.workoutLog.at(-1))); ok('no duplicates on resend', await S(() => calls.filter(x => x[0] === 'upload').length === 1));
  console.log('errors', errs); await b.close(); if (bad || errs.length) { console.log(bad + ' FAILED'); process.exit(1) } console.log('CONNECT PASS');
})().catch(e => { console.log(String(e).slice(0, 600)); process.exit(1) });
