/* Connects Tempo's web code to the phone. Only does anything inside the Android and iOS apps. */
import { Capacitor, registerPlugin } from '@capacitor/core';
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
const quiet = p => Promise.resolve(p).catch(() => { });
let mirrorT = 0;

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
  /* Weekly reminders. Returns false if notifications are not allowed. */
  async remind(days, hour, ask) {
    const old = await LocalNotifications.getPending(); if (old.notifications.length) await LocalNotifications.cancel({ notifications: old.notifications.map(n => ({ id: n.id })) });
    if (!days) return true;
    let p = await LocalNotifications.checkPermissions(); if (p.display !== 'granted' && ask) p = await LocalNotifications.requestPermissions(); if (p.display !== 'granted') return false;
    await LocalNotifications.schedule({ notifications: days.map(d => ({ id: 100 + d, title: 'It’s a training day', body: 'Your workout is ready when you are.', schedule: { on: { weekday: d + 1, hour, minute: 0 }, allowWhileIdle: false } })) });
    return true;
  }
};
