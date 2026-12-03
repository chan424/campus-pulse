# Going live with Firebase (≈10 minutes)

Do this signed in as the Google account that should own the project (e.g. `dataongole@gmail.com`).

## 1. Create the project
1. Open https://console.firebase.google.com → **Add project** → name it `campus-pulse` → create.
2. **Build → Firestore Database → Create database** → *Production mode* → region **asia-south1 (Mumbai)**.
3. **Build → Authentication → Get started → Sign-in method → Google → Enable** → set the support email → Save.
4. **Authentication → Settings → Authorized domains → Add domain** → `chan424.github.io`.

## 2. Connect the dashboard
1. **Project settings (⚙) → General → Your apps → Web (`</>`)** → register "dashboard" (no hosting).
2. Copy the `firebaseConfig` object into [`dashboard/config.js`](../dashboard/config.js), replacing `null`.
3. Commit and push — the dashboard redeploys to https://chan424.github.io/campus-pulse/ in ~1 minute.

## 3. Connect the Android app
1. **Project settings → Your apps → Add app → Android**
   - Package name: `com.rguktong.campuspulse`
   - **SHA-1:** `AB:7C:22:7B:55:DE:4A:85:D6:C2:CC:0D:BC:78:43:D9:D3:02:63:30`
   - SHA-256 (add under the app afterwards): `B9:A9:4D:70:9C:09:31:82:58:4B:0A:B4:16:04:74:1B:5B:7F:E1:FE:74:11:0C:AC:0E:6E:5B:12:28:77:F5:A0`
2. Download `google-services.json` and either
   - commit it to `android/app/google-services.json`, **or**
   - paste its contents into a repo secret named `GOOGLE_SERVICES_JSON`
     (GitHub → Settings → Secrets and variables → Actions) and re-run the *Android APK* workflow.
3. The next release is marked **(live)**. Students install it from
   https://github.com/chan424/campus-pulse/releases/latest/download/CampusPulse.apk

## 4. Publish the security rules
Firebase console → **Firestore → Rules** → paste [`firebase/firestore.rules`](../firebase/firestore.rules) → **Publish**.
(Or with the CLI: `npm i -g firebase-tools && firebase login && firebase deploy --only firestore:rules --project <id>`.)

## 5. Set the campus location
Open the dashboard → **Geofence** → click the exact campus centre on the map (switch to *Satellite*
on the Overview map to see buildings), adjust the radius until the circle covers hostels and
academic blocks → **Save**. Phones pick it up on their next sync.

---

### Changing admins
Edit the email list in both `firebase/firestore.rules` (`isAdmin()`) and `dashboard/config.js`,
publish the rules, push.

### Student ID format
`[campus letters][2-digit year][3–5 digits]@rguktong.ac.in`, e.g. `o233434`, `r210123`, `s221456`,
`ro230789`. Batch = campus + year (`O23`, `RO23`). The pattern lives in `dashboard/data.js`,
`android/.../Models.kt` and the rules — keep them in sync if it changes.

### Cost
Free (Spark) plan covers 20k writes/day. Each student costs ~24 writes/day (one per hour when
still, more when moving), so ~800 active students fit in the free tier. For the full campus,
switch to the Blaze pay-as-you-go plan — about ₹40–60/day for 3,000 students.

### Signing key
`android/keystore/campuspulse.jks` (password `campuspulse`) is committed so every build has the
same SHA-1 registered above. For production, generate your own key, register its SHA-1 in Firebase,
store it as secrets and set `CP_KEYSTORE`, `CP_STORE_PASS`, `CP_KEY_ALIAS`, `CP_KEY_PASS` in the
workflow — anyone with the committed key could sign an APK that installs over this one.

### Privacy
Students give explicit consent at registration; location is visible only to the admin accounts;
signing out stops sharing; deleting a student removes their record and location. Tell students
this in the orientation notice.
