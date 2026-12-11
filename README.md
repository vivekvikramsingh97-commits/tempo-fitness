# Tempo

A fitness app that builds each day's workout around how you feel, counts your reps with the phone camera, and turns training into a game of beats and tempo levels.

It runs in three places from the same code in `web/`:

| | How to get it |
|---|---|
| **Android** | `Tempo.apk` from the latest build (see below). Install it on your phone. |
| **iPhone** | `Tempo-unsigned.ipa`. It must be signed with your Apple ID first (see below). |
| **Web** | Any https host, or `npm start` for a local copy. |

## Get the apps

Every push to `main` runs **Build apps** under the Actions tab. When it finishes, open the run and download:

- **Tempo-android:** `Tempo.apk` to install, and `Tempo.aab` for Google Play.
- **Tempo-ios:** `Tempo-unsigned.ipa` for iPhone, and `Tempo-simulator.app.zip` for the Xcode simulator.
- **test-screens, android-screens and ios-screens:** screenshots and reports from the automated checks.

Each successful build of `main` also updates the **Releases** page with the version in `package.json`. That's the easiest place to download the APK on your phone.

### Android

1. Download `Tempo.apk` on the phone and open it.
2. Allow your browser or Files app to install apps when Android asks.
3. Tempo asks for the camera the first time you use it, after explaining why. It asks for notifications only if you turn on reminders.

The APK is signed with a **test key** kept in this repo (`android/app/tempo-test.keystore`, password `android`), so new builds install over old ones. Before publishing to Google Play, make your own private upload key and keep it out of the repo.

### iPhone

Apple only installs apps that are signed. The workflow can't sign without your Apple account, so it builds an unsigned app. To put Tempo on your iPhone:

1. On a Mac with Xcode: `npm ci && npm run ios`.
2. In Xcode, select the **App** target, open **Signing & Capabilities**, and choose your Apple ID as the team.
3. Plug in your iPhone, select it, and press Run.

With a free Apple ID the app works for 7 days before it needs reinstalling. A paid Apple Developer account (US$99 a year) removes that limit and allows TestFlight and the App Store.

## Permissions

| | Android | iPhone | When it's asked |
|---|---|---|---|
| Camera | `CAMERA` | `NSCameraUsageDescription` | The first time a workout or the rep counter needs it, after Tempo explains why |
| Notifications | `POST_NOTIFICATIONS` | System prompt | Only when you turn on training day reminders |
| Workouts and steps in Health Connect / Apple Health | `health.READ_EXERCISE`, `health.WRITE_EXERCISE`, `health.READ_STEPS` | HealthKit workouts (`NSHealthShareUsageDescription`, `NSHealthUpdateUsageDescription`) | Only when you turn it on under You → Connected apps |

If someone refuses, Tempo keeps working with manual counting and offers a button that opens the phone's settings. Video never leaves the phone.

## Today on the home screen

Three rings: energy used (a rough estimate: MET × body weight × time, with MET values from the 2024 Adult Compendium of Physical Activities), active minutes (Tempo plus workouts from other apps), and steps from Health Connect or Apple Health (this week's minutes against the 150-minute guideline when steps aren't connected). Tap them to see how they're worked out. Each workout summary shows its energy too, compared with everyday food.

## Connected apps

Under **You → Connected apps**:

- **Health Connect (Android) / Apple Health (iPhone).** Each finished workout is saved as an exercise session. Tempo also reads sessions other apps saved in the last two weeks, so runs from **Nike Run Club**, Strava or a watch show in your week, and after a run of 20+ minutes the next strength workout leans on your upper body. Tempo also reads today's step count for the home screen. Only workouts and steps are requested. Code: `TempoHealthPlugin.kt` and `ios/App/App/CapacitorView.swift`. Health Connect needs the Health Connect app (built into Android 14+). Publishing on Google Play needs a Health Connect declaration in the Play Console. On iPhone, the app must be signed with a team that can use the HealthKit capability.
- **Strava.** Each finished workout is added as a Strava activity. Strava gives every developer app its own keys, so you create one at [strava.com/settings/api](https://www.strava.com/settings/api), set the *Authorization Callback Domain* to `localhost`, and paste the Client ID and Secret into Tempo once. Keys and tokens stay in the phone's app storage and never go into backups. Strava currently requires a subscription for API use, and a new API app covers 1 athlete (10 after a self-service upgrade).
- **Nike Run Club** has no public API. It writes runs to Health Connect and Apple Health, which is how Tempo sees them.

## What the phone apps add

- The pose tracker and model ship inside the app, so the camera works offline.
- Spoken counts and keep-screen-on on Android, through a small native plugin (`TempoDevicePlugin.java`).
- Training day reminders as phone notifications.
- Backups shared through the phone's share sheet.
- The back button and gesture step back inside the app.
- A second copy of your data in native storage, in case the system clears web storage.

## Develop

Requires Node 24.

```
npm ci
npm start            # web version at http://localhost:4173
npm test             # workout engine and rep-counting rules
npm run android      # build, sync and open Android Studio
npm run ios          # build, sync and open Xcode
```

`npm run build` copies `web/` into `www/`, adds the native bridge (`src/native.js`), bundles MediaPipe from npm and downloads the pose model, checking its SHA-256.

## The daily flow

1. **Home:** level score, your days (opens to a month), badges, and one button that changes for training days, rest days and after you've trained.
2. **How are you feeling?** then **Anything different today?** and today's focus.
3. **Building your workout**, then the exercise list. + and − change reps or time.
4. **Workout:** the camera opens, shows the rep count, and logs each set by itself 2.5 seconds after the target. If it can't see you for 9 seconds, or sees you but counts nothing for 30, it offers manual tracking, which turns the camera off.

## Levels

Each level is worth 100 beats: training on your planned number of days (50), finishing every set in half of them (30) and one stretch session (20). There is no deadline, and only one workout a day counts towards training days. A weekly challenge can add 15 bonus beats. Levels are named after musical tempo markings, and some unlock a new colour for the camera tracker. At 100 beats the app asks whether to make workouts tougher. Each step adds a rep per set, and every third step adds a set. Light days never get harder. The rules are in `levelStatus` and `dose` in `engine.js`.

## Motion

Motion shows what changed: bars rise to your score, numbers count up, the screen edge pulses on each rep and a tick lands when a set is logged. It switches off with the phone's "reduce motion" setting, or under You, Animations.

## How a workout is chosen

1. Chest pain, unusual breathlessness, dizziness, fever or feeling unwell stops training for the day.
2. Exercises are removed if they match a movement limit, a painful area, missing equipment or too high a level.
3. Goals set the reps, sets and rest. Training days choose between full-body sessions and an upper/lower split. Minutes set how much fits.
4. Recently used exercises are pushed down the list so sessions change. Your last "too easy" or "too hard" adds or removes a set.

Movement limits match words in exercise names and instructions. They are not medical rules and can miss exercises. Doses are general starting points.

## Camera counting

Squat, lunge, push-up, curl, shoulder press, lateral raise, deadlift, glute bridge, sit-up, pull-up, jumping jack, bent-over row, triceps extension, bench press, bench dip, glute kickback, leg raise and plank hold. Stretches and other holds use a timer that runs while you're in view. Thresholds are in `RULES` in `tracker.js`. They were tested on simulated movement, so check them on real people and adjust them there.

The tracker downloads Google MediaPipe from jsDelivr and the pose model from Hugging Face the first time. Video stays on the device.

## Sources and licences

- Free Exercise DB (Unlicense): https://github.com/yuhonas/free-exercise-db
- MediaPipe Tasks Vision 1.3.0: https://github.com/google-ai-edge/mediapipe
- Pose Landmarker Lite (Apache 2.0): https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite
- Healthdirect Australia: https://www.healthdirect.gov.au/healthy-living/physical-activity/cardiovascular-exercise
- Mayo Clinic: https://www.mayoclinic.org/healthy-lifestyle/fitness/expert-answers/exercise/faq-20058494
- gluestack-ui (MIT), for component shapes, spacing and states, rebuilt here in plain CSS: https://github.com/gluestack/gluestack-ui
- Lucide icons (ISC): https://lucide.dev
- Australian Physiotherapy Association (background only): https://australian.physio/inmotion/exercise-programs-made-easy
