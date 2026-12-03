// ─────────────────────────────────────────────────────────────────────────────
//  Campus Pulse — dashboard configuration
//
//  1. Create a Firebase project (see docs/SETUP.md).
//  2. Paste the Web app config object below in place of `null`.
//  3. Commit + push. GitHub Pages redeploys automatically.
//
//  While firebaseConfig is null the dashboard runs in DEMO mode with simulated
//  students so you can explore every feature. Add ?demo=1 to any URL to force
//  demo mode even after Firebase is configured.
// ─────────────────────────────────────────────────────────────────────────────

export const firebaseConfig = null;
/* Example:
export const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "campus-pulse-xxxx.firebaseapp.com",
  projectId: "campus-pulse-xxxx",
  storageBucket: "campus-pulse-xxxx.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef",
};
*/

// Only these Google accounts can open the dashboard. Keep in sync with
// firebase/firestore.rules (the rules are what actually enforce it).
export const ADMIN_EMAILS = ["ncs@rguktong.ac.in", "dataongole@gmail.com"];

export const STUDENT_DOMAIN = "rguktong.ac.in";

// Default geofence until an admin saves one in Settings. Click on the map in
// Settings to move the centre to the exact campus location.
export const DEFAULT_CAMPUS = {
  name: "RGUKT Ongole",
  lat: 15.5057,
  lng: 80.0499,
  radius: 650, // metres
  staleMinutes: 90, // a phone not heard from in this long is "offline"
};
