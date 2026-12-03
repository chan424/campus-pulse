# Campus Pulse — RGUKT Ongole

Live student presence for RGUKT Ongole: an Android app students sign in to **once** with their
college Google account, and an admin dashboard showing a **location heat map**, **how many
students are on campus right now**, and the **boys / girls split**, with full student management.

| | Link |
|---|---|
| Admin dashboard | **https://chan424.github.io/campus-pulse/** |
| Android app (APK) | **https://github.com/chan424/campus-pulse/releases/latest/download/CampusPulse.apk** |
| Student app web demo | https://chan424.github.io/campus-pulse/student-app.html |

> Until Firebase is connected (10 minutes, see [docs/SETUP.md](docs/SETUP.md)) both run in **demo mode**:
> the dashboard shows 1,200 simulated students moving in real time, and the APK accepts any typed
> college email so you can walk through the whole flow.

## What it does

**Student app (Android, Kotlin + Jetpack Compose)**
- *Continue with Google* — only `@rguktong.ac.in` accounts whose ID looks like a student ID
  (`o233434`, `o21…`, `r20…`, `s22…`, `ro23…` …). Personal Gmail and staff accounts are rejected.
- First sign-in → one screen: name, gender (boy/girl), optional phone, location consent. ID, batch
  (`O23`, `R21`, `RO22`…) and campus are derived from the email automatically.
- After that it just works in the background: every 15 min it checks location and uploads only when
  the phone moved > 40 m, crossed the campus boundary, or an hour passed (≈ 1 write/hour for a
  student sitting in the hostel — cheap on battery and on Firebase).
- Setup checklist for *Allow all the time* location and unrestricted battery, so it survives OEM
  battery killers (Xiaomi, Realme, Vivo…).
- Blocked students see an "Account on hold" screen and stop sharing.

**Admin dashboard (web, GitHub Pages)** — only `ncs@rguktong.ac.in` and `dataongole@gmail.com`
- KPIs: on campus now, boys on campus, girls on campus, off campus, not reporting.
- Heat map (density / dots / both, map or satellite), campus-only or everywhere view, geofence ring.
- Gender split and per-batch presence bars (click a batch to filter everything).
- 24-hour presence trend and a live feed of students entering/leaving campus.
- Students table: search (press `/`), filter by gender/batch/status, sort, paginate, bulk
  block/unblock/delete, CSV export.
- Edit drawer: name, gender, batch, phone, admin notes, block, delete, last location on a mini-map.
- Geofence editor: click/drag the map to set the campus centre and radius, and the "not reporting"
  timeout. Dark mode.

**Security** — enforced server-side by [`firebase/firestore.rules`](firebase/firestore.rules):
students can only create their own record (with a valid student email) and afterwards update only
their location; only the two admin accounts can read anyone else's data.

## Repository layout

```
android/     Android app (Gradle, Kotlin, Compose, Firebase Auth + Firestore, WorkManager)
dashboard/   Admin dashboard — static site, no build step (Leaflet + Firebase JS SDK)
firebase/    Firestore security rules
.github/     CI: builds & releases the APK, deploys the dashboard to Pages
docs/        Setup guide
```

## Going live

See **[docs/SETUP.md](docs/SETUP.md)**: create a Firebase project, enable Google sign-in, paste the
web config into `dashboard/config.js`, drop `google-services.json` into `android/app/`, publish the
rules, push. CI rebuilds both.
