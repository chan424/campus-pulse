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
   - **SHA-1** and **SHA-256**: use the two fingerprints that `scripts/new-signing-key.ps1` prints.
     Make the key first; see [Signing key](#signing-key).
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
Android only installs an update if it is signed with the same key as the app already on the phone.
Whoever holds the key can publish updates to it, so the key is private and is not in this repository.

**Make it once**, on your own Windows computer (needs Java):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\new-signing-key.ps1
```

The script creates the key in `campus-pulse-signing` in your user folder, then copies two values
to the clipboard, one at a time. If it stops halfway, run it again and it carries on with the same key. Add each as a secret under
[Settings → Secrets and variables → Actions](https://github.com/chan424/campus-pulse/settings/secrets/actions):

| Secret | What it is |
| --- | --- |
| `CP_KEYSTORE_BASE64` | The key file, as text |
| `CP_STORE_PASS` | Its password |

If you have [GitHub CLI](https://cli.github.com), you can skip the pasting. Run this after the first script;
it signs you in and saves both secrets for you:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\save-signing-secrets.ps1
```

Then run **Actions → Android APK → Run workflow**. Until both secrets exist, the workflow only checks
that the app builds and publishes nothing.

**Keep a backup** of the key file and password somewhere safe and offline. If you lose them you cannot
update the app; every student has to uninstall and reinstall it.

**The old key.** Release 1.0.1 was signed with a key that was public in this repository
(SHA-256 starting `B9:A9:4D:70`). Treat it as unsafe for good: it is still in the git history. The workflow refuses to
publish with it. Anyone with 1.0.1 must uninstall it before installing a newer version. If you
ever registered that fingerprint in Firebase, remove it there.

### Privacy
Students give explicit consent at registration; location is visible only to the admin accounts;
signing out stops sharing; deleting a student removes their record and location. Tell students
this in the orientation notice.
