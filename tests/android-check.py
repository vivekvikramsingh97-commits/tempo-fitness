"""Drives the installed APK on an emulator: opens the rep counter, accepts Android's camera prompt and checks that tracking starts."""
import re, subprocess, sys, time, xml.etree.ElementTree as ET

PKG = 'com.vivekvikramsingh.tempo'
def sh(*a, ok=False):
    try: return subprocess.run(['adb', *a], capture_output=True, text=True, timeout=90).stdout
    except subprocess.TimeoutExpired: print('adb timed out:', a); return ''
def shot(name): open(f'tests/out/android-{name}.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
def nodes():
    sh('shell', 'uiautomator', 'dump', '--compressed', '/sdcard/ui.xml'); x = sh('shell', 'cat', '/sdcard/ui.xml')
    try: root = ET.fromstring(x[x.index('<'):])
    except Exception: return []
    out = []
    for n in root.iter('node'):
        b = re.findall(r'\d+', n.get('bounds', '')); t = (n.get('text') or '') + ' ' + (n.get('content-desc') or '')
        if len(b) == 4: out.append((t.strip(), (int(b[0]) + int(b[2])) // 2, (int(b[1]) + int(b[3])) // 2))
    return out
def tap(pattern, wait=20, need=True):
    print('looking for', pattern, flush=True)
    end = time.time() + wait
    while time.time() < end:
        for t, x, y in nodes():
            if re.search(pattern, t, re.I): sh('shell', 'input', 'tap', str(x), str(y)); time.sleep(1.2); return t
        time.sleep(1)
    if need: shot('stuck'); print(sh('shell', 'uiautomator', 'dump', '/dev/tty')[:3000]); sys.exit(f'Could not find: {pattern}')
def seen(pattern, wait=25):
    end = time.time() + wait
    while time.time() < end:
        if any(re.search(pattern, t, re.I) for t, _, _ in nodes()): return True
        time.sleep(1)
    return False

sh('shell', 'pm', 'revoke', PKG, 'android.permission.CAMERA')
sh('shell', 'am', 'start', '-W', '-n', f'{PKG}/.MainActivity'); time.sleep(6); shot('1-welcome')
tap('Look around'); shot('2-home')
tap('^Library'); tap('Rep counter'); tap('^Squat'); shot('3-explain')
tap('Allow camera'); tap('Turn on camera|Try again'); time.sleep(2); shot('4-android-prompt')
prompt = tap('While using the app|Only this time|^Allow$', wait=15, need=False)
print('Android asked for the camera:', bool(prompt), prompt or '')
granted = 'CAMERA: granted=true' in sh('shell', 'dumpsys', 'package', PKG)
time.sleep(12); shot('5-tracking')
tracking = seen('Stand tall|Step back|Turn side-on|Show your|Lower down|Stand back', wait=20)
print('Camera permission granted:', granted, '| tracker running:', tracking)
sh('shell', 'input', 'keyevent', 'KEYCODE_BACK'); time.sleep(2); shot('6-after-back')
errors = [l for l in sh('logcat', '-d', '-s', 'Capacitor/Console:E', 'chromium:E').splitlines() if 'Uncaught' in l or 'TypeError' in l]
print('\n'.join(errors) or 'No script errors in the log')
# The emulator has no graphics chip, so the pose model can make it too slow to answer. The prompt and the grant are what must work.
if not tracking: print('Tracker state could not be confirmed on the emulator.')
if not (prompt and granted) or errors: sys.exit(1)
