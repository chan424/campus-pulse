// Data layer. Two interchangeable backends with the same surface:
//   Firebase (live)  — Firestore + Google sign-in
//   Demo             — 1,200 simulated students moving around in real time
import { firebaseConfig, ADMIN_EMAILS, DEFAULT_CAMPUS, STUDENT_DOMAIN } from "./config.js";

export const STUDENT_RE = new RegExp(`^([a-z]{1,3})(\\d{2})(\\d{3,5})@${STUDENT_DOMAIN.replace(/\./g, "\\.")}$`);

/** o233434@rguktong.ac.in → { id:"O233434", campus:"O", year:"23", batch:"O23" } */
export function parseStudentEmail(email) {
  const m = STUDENT_RE.exec((email || "").trim().toLowerCase());
  if (!m) return null;
  const campus = m[1].toUpperCase();
  return { id: (m[1] + m[2] + m[3]).toUpperCase(), campus, year: m[2], batch: campus + m[2] };
}

export function distanceM(aLat, aLng, bLat, bLng) {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (bLat - aLat) * r, dLng = (bLng - aLng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function statusOf(s, cfg, now = Date.now()) {
  if (s.status === "blocked") return "blocked";
  if (!s.lastSeen || s.lat == null) return "offline";
  if (now - s.lastSeen > cfg.staleMinutes * 60000) return "offline";
  return distanceM(s.lat, s.lng, cfg.lat, cfg.lng) <= cfg.radius ? "in" : "out";
}

export const isDemo = !firebaseConfig || new URLSearchParams(location.search).has("demo");

export async function createBackend() {
  return isDemo ? demoBackend() : firebaseBackend();
}

const hourKey = (t) => { const d = new Date(t); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}${String(d.getHours()).padStart(2, "0")}`; };

// ───────────────────────────── Firebase ─────────────────────────────
async function firebaseBackend() {
  const V = "10.12.2", base = `https://www.gstatic.com/firebasejs/${V}`;
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`${base}/firebase-app.js`), import(`${base}/firebase-auth.js`), import(`${base}/firebase-firestore.js`),
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);
  const ms = (v) => (v && v.toMillis ? v.toMillis() : typeof v === "number" ? v : null);
  const toStudent = (d) => {
    const x = d.data();
    return {
      id: d.id, email: x.email, studentId: x.studentId, name: x.name || "", gender: x.gender || "",
      batch: x.batch || "", campusCode: x.campusCode || "", phone: x.phone || "", status: x.status || "active",
      notes: x.notes || "", createdAt: ms(x.createdAt), lastSeen: ms(x.lastSeen),
      lat: x.lastLocation?.lat ?? null, lng: x.lastLocation?.lng ?? null, acc: x.lastLocation?.acc ?? null,
      appVersion: x.appVersion || "", device: x.device || "",
    };
  };
  let lastStatWrite = 0;
  return {
    mode: "live",
    onAuth(cb) {
      return A.onAuthStateChanged(auth, (u) => {
        if (!u) return cb(null);
        const email = (u.email || "").toLowerCase();
        if (!ADMIN_EMAILS.includes(email)) { A.signOut(auth); return cb(null, `${email} is not an admin account.`); }
        cb({ email, name: u.displayName || email, photo: u.photoURL });
      });
    },
    async signIn() {
      const p = new A.GoogleAuthProvider();
      p.setCustomParameters({ prompt: "select_account" });
      await A.signInWithPopup(auth, p);
    },
    signOut: () => A.signOut(auth),
    subscribeStudents(cb, onErr) {
      return F.onSnapshot(F.collection(db, "users"), (snap) => cb(snap.docs.map(toStudent)), onErr);
    },
    subscribeConfig(cb) {
      return F.onSnapshot(F.doc(db, "config", "campus"), (d) => cb({ ...DEFAULT_CAMPUS, ...(d.exists() ? d.data() : {}) }));
    },
    subscribeTrend(cb) {
      const q = F.query(F.collection(db, "stats"), F.where("ts", ">=", Date.now() - 24 * 3600e3), F.orderBy("ts"));
      return F.onSnapshot(q, (snap) => cb(snap.docs.map((d) => d.data())));
    },
    async recordStats(s) {
      if (Date.now() - lastStatWrite < 5 * 60e3) return;
      lastStatWrite = Date.now();
      const ts = new Date(); ts.setMinutes(0, 0, 0);
      await F.setDoc(F.doc(db, "stats", hourKey(ts)), { ts: ts.getTime(), ...s }, { merge: true });
    },
    updateStudent: (id, patch) => F.updateDoc(F.doc(db, "users", id), { ...patch, updatedAt: F.serverTimestamp() }),
    deleteStudent: (id) => F.deleteDoc(F.doc(db, "users", id)),
    saveConfig: (c) => F.setDoc(F.doc(db, "config", "campus"), c, { merge: true }),
  };
}

// ───────────────────────────── Demo ─────────────────────────────
function demoBackend() {
  let seed = 42;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const M = ["Sai Kiran", "Venkatesh", "Ravi Teja", "Mahesh", "Naveen", "Charan", "Pavan Kalyan", "Srinivas", "Harsha", "Vamsi", "Rakesh", "Manoj", "Karthik", "Ajay", "Suresh", "Gopi", "Teja", "Praveen", "Nikhil", "Chaitanya", "Anil", "Bhanu Prakash", "Durga Prasad", "Jaswanth", "Lokesh"];
  const W = ["Lakshmi", "Sravani", "Divya", "Anusha", "Keerthi", "Bhavya", "Harika", "Sowmya", "Pravallika", "Navya", "Swathi", "Deepika", "Mounika", "Tejaswini", "Sai Priya", "Ramya", "Sirisha", "Manasa", "Jyothi", "Hema", "Likitha", "Gayathri", "Sneha", "Vaishnavi", "Kavya"];
  const S = ["Reddy", "Naidu", "Chowdary", "Rao", "Yadav", "Varma", "Sharma", "Goud", "Kumar", "Babu", "Shaik", "Patnaik", "Raju", "Murthy", "Prasad"];
  const cfg = { ...DEFAULT_CAMPUS };
  // Hot-spots inside the campus: hostels (boys/girls), academic blocks, mess, ground
  const spots = {
    boysHostel: [-0.0028, -0.0022, 0.00055], girlsHostel: [0.0029, -0.0018, 0.0005],
    academic: [0.0004, 0.0021, 0.0007], mess: [-0.0006, -0.0003, 0.0004], library: [0.0016, 0.0009, 0.0003], ground: [-0.0024, 0.0026, 0.0006],
  };
  const town = [[15.5036, 80.0447, 0.006], [15.5108, 80.0565, 0.004], [15.4972, 80.0392, 0.004]];
  const homes = [[16.5062, 80.648], [17.6868, 83.2185], [16.3067, 80.4365], [14.4426, 79.9865], [15.8281, 78.0373], [17.385, 78.4867], [16.9891, 82.2475], [15.1394, 79.8728]];
  function place(s) {
    const r = rnd(); s.acc = Math.round(8 + rnd() * 30);
    if (r < 0.78) { // on campus
      const sp = rnd() < 0.55 ? spots[s.gender === "Female" ? "girlsHostel" : "boysHostel"] : pick(Object.values(spots));
      s.lat = cfg.lat + sp[0] + gauss() * sp[2]; s.lng = cfg.lng + sp[1] + gauss() * sp[2];
    } else if (r < 0.92) { const t = pick(town); s.lat = t[0] + gauss() * t[2]; s.lng = t[1] + gauss() * t[2]; }
    else { const h = pick(homes); s.lat = h[0] + gauss() * 0.02; s.lng = h[1] + gauss() * 0.02; }
  }
  const now = Date.now();
  const batches = [["O", "20"], ["O", "21"], ["O", "22"], ["O", "23"], ["O", "24"], ["R", "20"], ["R", "21"], ["R", "22"], ["R", "23"], ["S", "21"], ["S", "22"], ["S", "23"], ["RO", "20"], ["RO", "21"], ["RO", "22"], ["RO", "23"]];
  const students = [];
  for (let i = 0; i < 1200; i++) {
    const [c, y] = batches[Math.floor(Math.pow(rnd(), 1.4) * batches.length)];
    const gender = rnd() < 0.53 ? "Male" : "Female";
    const num = String(1000 + Math.floor(rnd() * 8999));
    const sid = `${c}${y}${num}`;
    const s = {
      id: "demo_" + i, email: `${sid.toLowerCase()}@${STUDENT_DOMAIN}`, studentId: sid,
      name: `${pick(gender === "Male" ? M : W)} ${pick(S)}`, gender, batch: c + y, campusCode: c,
      phone: rnd() < 0.7 ? `9${Math.floor(100000000 + rnd() * 899999999)}` : "", status: rnd() < 0.012 ? "blocked" : "active",
      notes: "", createdAt: now - rnd() * 90 * 864e5, lastSeen: now - (rnd() < 0.06 ? 3 + rnd() * 48 : rnd() * 0.75) * 3600e3,
      appVersion: "1.0.0", device: pick(["Redmi Note 12", "Samsung M14", "Realme Narzo 60", "Vivo T2", "OnePlus Nord CE3", "Poco M6", "iQOO Z7"]),
    };
    place(s); students.push(s);
  }
  const subs = { students: new Set(), config: new Set() };
  const emit = () => { const snap = students.map((s) => ({ ...s })); subs.students.forEach((f) => f(snap)); };
  setInterval(() => { // ~2% of phones report each tick; a few cross the boundary
    for (let k = 0; k < 24; k++) {
      const s = pick(students); if (s.status === "blocked") continue;
      if (rnd() < 0.25) place(s); else { s.lat += gauss() * 0.00015; s.lng += gauss() * 0.00015; }
      s.lastSeen = Date.now();
    }
    emit();
  }, 3000);
  // Synthetic 24h presence curve (lower in the evening as day-scholars/outings leave)
  const trend = [];
  for (let h = 23; h >= 0; h--) {
    const t = new Date(); t.setMinutes(0, 0, 0); t.setHours(t.getHours() - h);
    const hr = t.getHours();
    const f = 0.76 + 0.12 * Math.cos(((hr - 3) / 24) * 2 * Math.PI) - (hr >= 17 && hr <= 20 ? 0.07 : 0) + (rnd() - 0.5) * 0.02;
    const inC = Math.round(1180 * f), boys = Math.round(inC * 0.53);
    trend.push({ ts: t.getTime(), inCampus: inC, boys, girls: inC - boys, total: 1200 });
  }
  let user = null; const authSubs = new Set();
  return {
    mode: "demo",
    onAuth(cb) { authSubs.add(cb); cb(user); return () => authSubs.delete(cb); },
    async signIn() { user = { email: ADMIN_EMAILS[0], name: "NCS Admin (demo)", photo: null }; authSubs.forEach((f) => f(user)); },
    async signOut() { user = null; authSubs.forEach((f) => f(null)); },
    subscribeStudents(cb) { subs.students.add(cb); setTimeout(emit, 300); return () => subs.students.delete(cb); },
    subscribeConfig(cb) { subs.config.add(cb); cb({ ...cfg }); return () => subs.config.delete(cb); },
    subscribeTrend(cb) { cb(trend); return () => {}; },
    async recordStats(s) { const last = trend[trend.length - 1]; Object.assign(last, s); },
    async updateStudent(id, patch) { Object.assign(students.find((s) => s.id === id), patch); emit(); },
    async deleteStudent(id) { students.splice(students.findIndex((s) => s.id === id), 1); emit(); },
    async saveConfig(c) { Object.assign(cfg, c); subs.config.forEach((f) => f({ ...cfg })); emit(); },
  };
}
