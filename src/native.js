/* Connects Tempo's web code to the phone. Only does anything inside the Android and iOS apps. */
import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { App } from '@capacitor/app';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Preferences } from '@capacitor/preferences';
import { Share } from '@capacitor/share';
import { SplashScreen } from '@capacitor/splash-screen';

const KEY = 'tempo-state', android = Capacitor.getPlatform() === 'android';
/* Android's web view has no speech or wake lock, so MainActivity provides them. */
const Device = registerPlugin('TempoDevice');
/* Health Connect on Android, Apple Health on iPhone. Both written in this repo: android/…/TempoHealthPlugin.kt and ios/App/App/CapacitorView.swift. */
const Health = registerPlugin('TempoHealth');
const quiet = p => Promise.resolve(p).catch(() => { });
let mirrorT = 0;

/* ---------- Strava ----------
   Strava gives each developer app its own Client ID and secret, so you paste yours in once.
   They and the login tokens stay in this phone's app storage, never in backups or the web view's storage. */
const SKEY = 'tempo-strava', REDIRECT = 'com.vivekvikramsingh.tempo://localhost/strava';
const BASES = ['https://www.strava.com/api/v3', 'https://api-v3.strava.com'];
const stravaGet = () => Preferences.get({ key: SKEY }).then(r => r.value ? JSON.parse(r.value) : null, () => null);
const stravaSet = v => v ? Preferences.set({ key: SKEY, value: JSON.stringify(v) }) : Preferences.remove({ key: SKEY });
async function http(method, url, data, token) {
  const r = await CapacitorHttp.request({ method, url, data, headers: Object.assign({ 'Content-Type': 'application/json', Accept: 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}) });
  if (r.status >= 400) { const m = r.data?.message || r.data?.errors?.[0]?.code || 'error ' + r.status; const e = new Error('Strava said: ' + m); e.status = r.status; throw e }
  return r.data;
}
const tokenCall = (s, extra) => http('POST', 'https://www.strava.com/oauth/token', Object.assign({ client_id: s.id, client_secret: s.secret }, extra));
async function fresh() {
  const s = await stravaGet(); if (!s?.access) throw new Error('Strava isn’t connected.');
  if (s.expires * 1000 > Date.now() + 120000) return s;
  const t = await tokenCall(s, { grant_type: 'refresh_token', refresh_token: s.refresh });
  Object.assign(s, { access: t.access_token, refresh: t.refresh_token, expires: t.expires_at }); await stravaSet(s); return s;
}
/* Strava is moving its API to a new address in January 2027, so try both. */
async function api(method, path, data) {
  const s = await fresh(); let last;
  for (const b of BASES) { try { return await http(method, b + path, data, s.access) } catch (e) { last = e; if (e.status && e.status !== 404 && e.status !== 410) throw e } }
  throw last;
}
let waiting = null;
function listenForLogin() {
  App.addListener('appUrlOpen', ({ url }) => {
    if (!url || !url.startsWith(REDIRECT) || !waiting) return;
    const q = new URL(url.replace(/^[^:]+:\/\//, 'https://')).searchParams, w = waiting; waiting = null; quiet(Browser.close());
    if (q.get('state') !== w.state) w.no(new Error('That login didn’t match. Try again.'));
    else if (q.get('error') || !q.get('code')) w.no(new Error('Strava wasn’t connected.'));
    else if (!/activity:write/.test(q.get('scope') || '')) w.no(new Error('Tempo needs permission to upload activities. Tick that box on Strava’s page.'));
    else w.ok(q.get('code'));
  });
  /* On Android the login tab can report closing just before the redirect arrives, so wait a moment. */
  Browser.addListener('browserFinished', () => setTimeout(() => { if (waiting) { const w = waiting; waiting = null; w.no(new Error('Strava login was closed.')) } }, 1500));
}
const SPORT = { strength: 'WeightTraining', running: 'Run', mobility: 'Yoga' };
const localISO = ms => { const d = new Date(ms); return new Date(ms - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19) };

if (Capacitor.isNativePlatform()) window.TempoNative = {
  platform: Capacitor.getPlatform(),
  ready: () => quiet(SplashScreen.hide({ fadeOutDuration: 250 })),
  haptic: strong => quiet(Haptics.impact({ style: strong ? ImpactStyle.Medium : ImpactStyle.Light })),
  speak: android ? text => quiet(text ? Device.speak({ text }) : Device.hush()) : null,
  awake: android ? on => quiet(Device.awake({ on })) : null,
  /* Opens Tempo's page in the phone's settings, where a refused permission can be turned back on. */
  settings: () => { if (android) quiet(Device.settings()); else window.location.href = 'app-settings:' },
  onBack: fn => quiet(App.addListener('backButton', fn)),
  /* Only when Tempo really goes to the background, not while a permission prompt is showing. */
  onPause: fn => quiet(android ? App.addListener('appStateChange', s => { if (!s.isActive) fn() }) : App.addListener('pause', fn)),
  exit: () => quiet(App.minimizeApp()),
  /* A second copy of your data outside the web view, in case the system clears web storage. */
  mirror: json => { clearTimeout(mirrorT); mirrorT = setTimeout(() => quiet(Preferences.set({ key: KEY, value: json })), 600) },
  restore: () => Preferences.get({ key: KEY }).then(r => r.value, () => null),
  forget: () => { clearTimeout(mirrorT); return quiet(Preferences.remove({ key: KEY })) },
  async share(name, text) { const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 }); try { await Share.share({ title: name, files: [uri] }) } catch (e) { if (!/cancel/i.test(e?.message || '')) throw e } },
  health: {
    name: android ? 'Health Connect' : 'Apple Health',
    /* { available, write, read, needsUpdate } */
    status: () => Health.status(),
    connect: () => Health.connect(),
    save: w => Health.saveWorkout(w),
    recent: days => Health.recentWorkouts({ days }).then(r => r.workouts || []),
    /* Steps so far today, or null if the phone won't say. */
    steps: () => Health.today().then(r => r.steps ?? null, () => null),
    settings: () => quiet(Health.openSettings())
  },
  strava: {
    redirect: REDIRECT,
    async connect(id, secret) {
      id = String(id).trim(); secret = String(secret).trim(); if (!/^\d+$/.test(id) || secret.length < 20) throw new Error('Check the Client ID (a number) and the Client Secret.');
      const state = Math.random().toString(36).slice(2);
      const code = await new Promise((ok, no) => { waiting = { ok, no, state }; Browser.open({ url: `https://www.strava.com/oauth/mobile/authorize?client_id=${id}&redirect_uri=${encodeURIComponent(REDIRECT)}&response_type=code&approval_prompt=auto&scope=activity:write,read&state=${state}`, presentationStyle: 'popover' }).catch(no) });
      const t = await tokenCall({ id, secret }, { code, grant_type: 'authorization_code' });
      await stravaSet({ id, secret, access: t.access_token, refresh: t.refresh_token, expires: t.expires_at });
      return [t.athlete?.firstname, t.athlete?.lastname].filter(Boolean).join(' ');
    },
    async disconnect() { const s = await stravaGet(); if (s?.access) { try { await http('POST', 'https://www.strava.com/oauth/deauthorize', { access_token: s.access }) } catch { } } await stravaSet(null) },
    /* Adds a finished workout to Strava as a manual activity. Returns its Strava id. */
    async upload(w) {
      const a = await api('POST', '/activities', { name: w.title, sport_type: SPORT[w.type] || 'Workout', start_date_local: localISO(w.start), elapsed_time: Math.max(60, Math.round((w.end - w.start) / 1000)), description: w.notes + '\n\nRecorded with Tempo' });
      return a.id;
    }
  },
  /* Weekly reminders. Returns false if notifications are not allowed. */
  async remind(days, hour, ask) {
    const old = await LocalNotifications.getPending(); if (old.notifications.length) await LocalNotifications.cancel({ notifications: old.notifications.map(n => ({ id: n.id })) });
    if (!days) return true;
    let p = await LocalNotifications.checkPermissions(); if (p.display !== 'granted' && ask) p = await LocalNotifications.requestPermissions(); if (p.display !== 'granted') return false;
    await LocalNotifications.schedule({ notifications: days.map(d => ({ id: 100 + d, title: 'It’s a training day', body: 'Your workout is ready when you are.', schedule: { on: { weekday: d + 1, hour, minute: 0 }, allowWhileIdle: false } })) });
    return true;
  }
};
if (Capacitor.isNativePlatform()) listenForLogin();
