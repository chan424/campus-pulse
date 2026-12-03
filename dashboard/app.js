import { createBackend, statusOf, isDemo } from "./data.js";
import { ADMIN_EMAILS, DEFAULT_CAMPUS } from "./config.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => Number(n || 0).toLocaleString("en-IN");
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const initials = (n) => (n || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
const hue = (s) => { let h = 0; for (const c of s || "") h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const avatarStyle = (s) => `background:hsl(${hue(s.studentId || s.email)} 55% 48%)`;
function ago(t) {
  if (!t) return "never";
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 45) return "just now"; if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`; return `${Math.round(s / 86400)} d ago`;
}
const STATUS = { in: "On campus", out: "Off campus", offline: "Not reporting", blocked: "Blocked" };

const state = {
  students: [], cfg: { ...DEFAULT_CAMPUS }, trend: [], prev: new Map(), feed: [],
  ov: { gender: "all", batch: "", scope: "campus", layer: "heat" },
  tbl: { q: "", gender: "", batch: "", status: "", sort: "lastSeen", asc: false, page: 0, sel: new Set() },
  editing: null, firstFit: true,
};
let api;

// ───────────── theme
const theme = localStorage.getItem("cp-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
document.documentElement.dataset.theme = theme;
$("#theme").onclick = () => {
  const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = t; localStorage.setItem("cp-theme", t); setTiles();
};

// ───────────── toasts / confirm
function toast(msg, err) { const el = document.createElement("div"); el.className = "toast" + (err ? " err" : ""); el.textContent = msg; $("#toasts").append(el); setTimeout(() => el.remove(), 3200); }
function confirmBox(title, body, yes = "Confirm") {
  const d = $("#confirm"); $("#c-title").textContent = title; $("#c-body").textContent = body; $("#c-yes").textContent = yes;
  d.showModal(); return new Promise((res) => d.addEventListener("close", () => res(d.returnValue === "yes"), { once: true }));
}
const guard = (p, ok) => p.then(() => ok && toast(ok)).catch((e) => { console.error(e); toast(e.message || "Something went wrong", true); });

// ───────────── boot / auth
(async function boot() {
  api = await createBackend();
  $("#demo-note").hidden = !isDemo;
  const pill = $("#mode-pill"); pill.className = "mode-pill " + api.mode; pill.textContent = api.mode === "demo" ? "Demo data" : "● Live";
  $("#signin").onclick = () => { $("#login-error").textContent = ""; api.signIn().catch((e) => ($("#login-error").textContent = e.message)); };
  $("#signout").onclick = () => api.signOut();
  let unsubs = [];
  api.onAuth((user, err) => {
    const boot = $("#boot"); if (boot) { boot.style.opacity = 0; setTimeout(() => boot.remove(), 300); }
    unsubs.forEach((u) => u && u()); unsubs = [];
    if (!user) { $("#app").hidden = true; $("#login").hidden = false; if (err) $("#login-error").textContent = err; return; }
    $("#login").hidden = true; $("#app").hidden = false;
    $("#me-name").textContent = user.name; $("#me-email").textContent = user.email;
    const av = $("#me-avatar"); av.textContent = user.photo ? "" : initials(user.name); if (user.photo) av.style.backgroundImage = `url(${user.photo})`;
    unsubs.push(
      api.subscribeConfig((c) => { state.cfg = c; fillFenceForm(); scheduleRender(); }),
      api.subscribeStudents((list) => { ingest(list); scheduleRender(); }, (e) => toast("Can't read students: " + e.message, true)),
      api.subscribeTrend((t) => { state.trend = t; scheduleRender(); }),
    );
    route();
  });
})();

// ───────────── data ingest
function ingest(list) {
  const now = Date.now(), first = state.prev.size === 0;
  for (const s of list) {
    s.state = statusOf(s, state.cfg, now);
    const was = state.prev.get(s.id);
    if (!first && was && was !== s.state && (s.state === "in" || s.state === "out") && (was === "in" || was === "out"))
      state.feed.unshift({ s, to: s.state, t: now });
    state.prev.set(s.id, s.state);
  }
  state.feed = state.feed.slice(0, 40);
  state.students = list;
  if (state.editing) { const s = list.find((x) => x.id === state.editing.id); if (s) state.editing = s; }
}

let raf = 0;
function scheduleRender() {
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0; const now = Date.now();
    state.students.forEach((s) => (s.state = statusOf(s, state.cfg, now)));
    renderNavCounts(); renderBatchOptions();
    if (view === "overview") renderOverview();
    if (view === "students") renderTable();
    if (view === "settings") renderFence();
    recordStats();
  });
}
setInterval(scheduleRender, 30000); // keep "x min ago" & staleness fresh

function recordStats() {
  const inC = state.students.filter((s) => s.state === "in");
  if (!state.students.length) return;
  const boys = inC.filter((s) => s.gender === "Male").length;
  api.recordStats({ inCampus: inC.length, boys, girls: inC.length - boys, total: state.students.length }).catch(() => {});
}

// ───────────── routing
let view = "overview";
function route() {
  view = (location.hash || "#overview").slice(1);
  if (!["overview", "students", "settings"].includes(view)) view = "overview";
  $$(".view").forEach((v) => v.classList.toggle("on", v.dataset.view === view));
  $$(".sidebar nav a").forEach((a) => a.classList.toggle("on", a.dataset.view === view));
  if (view === "overview") { ensureMap(); setTimeout(() => map.invalidateSize(), 50); }
  if (view === "settings") { ensureFenceMap(); setTimeout(() => fenceMap.invalidateSize(), 50); }
  scheduleRender();
}
addEventListener("hashchange", route);

function renderNavCounts() { $("#nav-count").textContent = fmt(state.students.length); }
let batchSig = "";
function renderBatchOptions() {
  const b = [...new Set(state.students.map((s) => s.batch).filter(Boolean))].sort();
  const sig = b.join(); if (sig === batchSig) return; batchSig = sig;
  for (const sel of [$("#ov-batch"), $("#f-batch")]) {
    const v = sel.value; sel.innerHTML = `<option value="">All batches</option>` + b.map((x) => `<option>${esc(x)}</option>`).join(""); sel.value = v;
  }
}

// ───────────── OVERVIEW
function segment(id, key, obj) {
  $(id).addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    $$("button", $(id)).forEach((x) => x.classList.toggle("on", x === b)); obj[key] = b.dataset.v;
    if (key === "scope") fitMap(); scheduleRender();
  });
}
segment("#ov-gender", "gender", state.ov); segment("#map-scope", "scope", state.ov); segment("#map-layer", "layer", state.ov);
$("#ov-batch").onchange = (e) => { state.ov.batch = e.target.value; scheduleRender(); };

let map, tiles, heat, dots, fence, renderer;
let basemap = localStorage.getItem("cp-basemap") || "street";
const SAT = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const OSM = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
function tileUrl() { return basemap === "satellite" ? SAT : OSM; }
function setTiles() {
  document.documentElement.dataset.basemap = basemap;
  for (const t of [tiles, fenceTiles, dTiles]) t && t.setUrl(tileUrl());
}
const attribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · Imagery &copy; Esri';
$("#basemap").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  basemap = b.dataset.v; localStorage.setItem("cp-basemap", basemap);
  $$("button", $("#basemap")).forEach((x) => x.classList.toggle("on", x === b)); setTiles();
});
$$("button", $("#basemap")).forEach((x) => x.classList.toggle("on", x.dataset.v === basemap));
document.documentElement.dataset.basemap = basemap;
function ensureMap() {
  if (map) return;
  map = L.map("map", { zoomControl: true, preferCanvas: true }).setView([state.cfg.lat, state.cfg.lng], 16);
  tiles = L.tileLayer(tileUrl(), { attribution, maxZoom: 19 }).addTo(map);
  renderer = L.canvas({ padding: 0.3 });
  heat = L.heatLayer([], { radius: 18, blur: 16, maxZoom: 17, max: 1, minOpacity: 0.3, gradient: { 0.2: "#3b82f6", 0.4: "#22d3ee", 0.6: "#a3e635", 0.8: "#facc15", 1: "#ef4444" } });
  dots = L.layerGroup();
  fence = L.circle([state.cfg.lat, state.cfg.lng], { radius: state.cfg.radius, color: "#4f46e5", weight: 2, dashArray: "6 6", fillOpacity: 0.04 }).addTo(map);
}
function fitMap() {
  if (!map) return;
  if (state.ov.scope === "campus") map.fitBounds(fence.getBounds(), { padding: [20, 20] });
  else {
    const pts = ovFiltered().filter((s) => s.lat != null).map((s) => [s.lat, s.lng]);
    if (pts.length) map.fitBounds(L.latLngBounds(pts), { padding: [30, 30] });
  }
}
function ovFiltered() {
  const { gender, batch } = state.ov;
  return state.students.filter((s) => (gender === "all" || s.gender === gender) && (!batch || s.batch === batch) && s.status !== "blocked");
}

function renderOverview() {
  const all = ovFiltered(), cfg = state.cfg;
  const inC = all.filter((s) => s.state === "in"), out = all.filter((s) => s.state === "out"), off = all.filter((s) => s.state === "offline");
  const boys = inC.filter((s) => s.gender === "Male").length, girls = inC.filter((s) => s.gender === "Female").length;
  const regB = all.filter((s) => s.gender === "Male").length, regG = all.filter((s) => s.gender === "Female").length;
  $("#k-in").textContent = fmt(inC.length);
  $("#k-in-sub").textContent = `${pct(inC.length, all.length)}% of ${fmt(all.length)} registered`;
  $("#k-in-bar").style.width = pct(inC.length, all.length) + "%";
  $("#k-boys").textContent = fmt(boys); $("#k-boys-sub").textContent = `of ${fmt(regB)} boys registered`;
  $("#k-girls").textContent = fmt(girls); $("#k-girls-sub").textContent = `of ${fmt(regG)} girls registered`;
  $("#k-out").textContent = fmt(out.length);
  $("#k-off").textContent = fmt(off.length); $("#k-off-sub").textContent = `no update in ${cfg.staleMinutes} min`;
  $("#updated").textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  drawMap(all);

  // gender
  $("#gender-chart").innerHTML = `<div class="gender">
    <div class="gbar"><i class="b" style="width:${pct(boys, boys + girls)}%"></i><i class="g" style="width:${pct(girls, boys + girls)}%"></i></div>
    <div class="gstats"><div><span class="pct">${pct(boys, boys + girls)}%</span><b style="color:var(--boys)">${fmt(boys)}</b><small>Boys · ${pct(boys, regB)}% present</small></div>
    <div><span class="pct">${pct(girls, boys + girls)}%</span><b style="color:var(--girls)">${fmt(girls)}</b><small>Girls · ${pct(girls, regG)}% present</small></div></div></div>`;

  // batch (ignores the batch filter so the list stays complete)
  const byB = new Map();
  for (const s of state.students) {
    if (s.status === "blocked" || (state.ov.gender !== "all" && s.gender !== state.ov.gender)) continue;
    const r = byB.get(s.batch) || { reg: 0, in: 0 }; r.reg++; if (s.state === "in") r.in++; byB.set(s.batch, r);
  }
  const maxReg = Math.max(1, ...[...byB.values()].map((r) => r.reg));
  $("#batch-chart").innerHTML = [...byB.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([b, r]) =>
    `<div class="brow" data-batch="${esc(b)}" title="Filter to ${esc(b)}"><b>${esc(b)}</b><div class="btrack"><i class="reg" style="width:${(r.reg / maxReg) * 100}%"></i><i class="inn" style="width:${(r.in / maxReg) * 100}%"></i></div><small>${fmt(r.in)} / ${fmt(r.reg)}</small></div>`).join("") || `<div class="empty">No students yet</div>`;

  renderTrend(inC.length, boys, girls);
  renderFeed();
}
function drawMap(all) {
  ensureMap();
  map.invalidateSize();
  if (!map.getSize().x) return; // container not laid out yet (hidden view)
  const cfg = state.cfg;
  fence.setLatLng([cfg.lat, cfg.lng]).setRadius(cfg.radius);
  const live = all.filter((s) => s.lat != null && s.state !== "offline");
  const pts = (state.ov.scope === "campus" ? live.filter((s) => s.state === "in") : live);
  const L_ = state.ov.layer;
  heat.setLatLngs(pts.map((s) => [s.lat, s.lng, 0.22]));
  if (L_ !== "dots") heat.addTo(map); else heat.remove();
  dots.clearLayers();
  if (L_ !== "heat") {
    for (const s of pts) {
      L.circleMarker([s.lat, s.lng], { renderer, radius: 4, weight: 1, color: "#fff", fillOpacity: 0.9, fillColor: s.gender === "Female" ? "#e0408a" : "#2f6bff" })
        .bindPopup(`<b>${esc(s.name)}</b><br><span style="font-family:var(--mono)">${esc(s.studentId)}</span> · ${esc(s.batch)}<br>${ago(s.lastSeen)}<br><a href="#" data-open="${s.id}">Open record →</a>`)
        .addTo(dots);
    }
    dots.addTo(map);
  } else dots.remove();
  if (state.firstFit) { state.firstFit = false; fitMap(); }

}
$("#batch-chart").addEventListener("click", (e) => {
  const r = e.target.closest(".brow"); if (!r) return;
  state.ov.batch = state.ov.batch === r.dataset.batch ? "" : r.dataset.batch; $("#ov-batch").value = state.ov.batch; scheduleRender();
});
document.addEventListener("click", (e) => { const a = e.target.closest("[data-open]"); if (a) { e.preventDefault(); openDrawer(a.dataset.open); } });

function renderTrend(nowIn, nowB, nowG) {
  const filtered = state.ov.gender !== "all" || state.ov.batch;
  const pts = state.trend.slice(-24).map((p) => ({ ...p }));
  if (!filtered) pts.push({ ts: Date.now(), inCampus: nowIn, boys: nowB, girls: nowG });
  $("#trend-note").textContent = api.mode === "live" ? "snapshots recorded while a dashboard is open" : "simulated";
  if (filtered || pts.length < 2) { $("#trend").innerHTML = `<div class="empty">${filtered ? "Trend shows the whole campus — clear the gender/batch filter." : "Collecting data… the trend fills in hour by hour."}</div>`; return; }
  const W = 720, H = 210, P = { l: 40, r: 10, t: 12, b: 24 };
  const t0 = pts[0].ts, t1 = pts[pts.length - 1].ts, max = Math.max(...pts.map((p) => p.inCampus)) * 1.12 || 1;
  const x = (t) => P.l + ((t - t0) / (t1 - t0 || 1)) * (W - P.l - P.r), y = (v) => H - P.b - (v / max) * (H - P.t - P.b);
  const line = (k) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.ts).toFixed(1)},${y(p[k]).toFixed(1)}`).join("");
  const area = line("inCampus") + `L${x(t1)},${H - P.b}L${x(t0)},${H - P.b}Z`;
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => { const v = Math.round(max * f); return `<line class="t-grid" x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}"/><text class="t-axis" x="${P.l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`; }).join("");
  const ticks = pts.filter((_, i) => i % 4 === 0).map((p) => `<text class="t-axis" x="${x(p.ts)}" y="${H - 6}" text-anchor="middle">${new Date(p.ts).toLocaleTimeString([], { hour: "numeric" })}</text>`).join("");
  const hits = pts.map((p) => `<circle cx="${x(p.ts)}" cy="${y(p.inCampus)}" r="9" fill="transparent"><title>${new Date(p.ts).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}\nOn campus: ${p.inCampus}\nBoys: ${p.boys} · Girls: ${p.girls}</title></circle>`).join("");
  const last = pts[pts.length - 1];
  $("#trend").innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
    <defs><linearGradient id="ga" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#4f46e5" stop-opacity=".28"/><stop offset="1" stop-color="#4f46e5" stop-opacity="0"/></linearGradient></defs>
    ${grid}${ticks}<path d="${area}" fill="url(#ga)"/><path d="${line("inCampus")}" fill="none" stroke="#4f46e5" stroke-width="2.4"/>
    <path d="${line("boys")}" fill="none" stroke="var(--boys)" stroke-width="1.6" stroke-dasharray="4 4"/><path d="${line("girls")}" fill="none" stroke="var(--girls)" stroke-width="1.6" stroke-dasharray="4 4"/>
    <circle cx="${x(last.ts)}" cy="${y(last.inCampus)}" r="4.5" fill="#4f46e5" stroke="var(--panel)" stroke-width="2"/>${hits}</svg>
    <div class="legend"><span><i class="lg" style="background:#4f46e5"></i>Total on campus</span><span><i class="lg b"></i>Boys</span><span><i class="lg g"></i>Girls</span></div>`;
}

function renderFeed() {
  $("#feed").innerHTML = state.feed.length ? state.feed.slice(0, 25).map((f) =>
    `<li data-open="${f.s.id}"><span class="ic ${f.to}">${f.to === "in" ? "↘" : "↗"}</span><span><b>${esc(f.s.name)}</b> <span class="muted small">${f.to === "in" ? "entered" : "left"} campus · ${esc(f.s.batch)}</span></span><time>${ago(f.t)}</time></li>`).join("")
    : `<li class="empty">Waiting for students to cross the geofence…</li>`;
}

// ───────────── STUDENTS
const tbl = state.tbl;
$("#q").oninput = (e) => { tbl.q = e.target.value.trim().toLowerCase(); tbl.page = 0; scheduleRender(); };
for (const k of ["gender", "batch", "status"]) $("#f-" + k).onchange = (e) => { tbl[k] = e.target.value; tbl.page = 0; scheduleRender(); };
addEventListener("keydown", (e) => {
  if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); location.hash = "#students"; $("#q").focus(); }
  if (e.key === "Escape") closeDrawer();
});
$$("th[data-sort]").forEach((th) => th.onclick = () => {
  const k = th.dataset.sort; tbl.asc = tbl.sort === k ? !tbl.asc : k !== "lastSeen"; tbl.sort = k; scheduleRender();
});
$("#prev").onclick = () => { tbl.page = Math.max(0, tbl.page - 1); scheduleRender(); };
$("#next").onclick = () => { tbl.page++; scheduleRender(); };

function tableRows() {
  const { q, gender, batch, status, sort, asc } = tbl;
  const order = { in: 0, out: 1, offline: 2, blocked: 3 };
  return state.students.filter((s) => (!gender || s.gender === gender) && (!batch || s.batch === batch) && (!status || s.state === status) &&
    (!q || `${s.name} ${s.studentId} ${s.email} ${s.phone}`.toLowerCase().includes(q)))
    .sort((a, b) => {
      let va = a[sort], vb = b[sort];
      if (sort === "state") { va = order[va]; vb = order[vb]; }
      if (sort === "lastSeen") { va = va || 0; vb = vb || 0; }
      const r = typeof va === "number" ? va - vb : String(va || "").localeCompare(String(vb || ""));
      return asc ? r : -r;
    });
}
const PAGE = 50;
function renderTable() {
  const rows = tableRows(), pages = Math.max(1, Math.ceil(rows.length / PAGE));
  tbl.page = Math.min(tbl.page, pages - 1);
  const slice = rows.slice(tbl.page * PAGE, tbl.page * PAGE + PAGE);
  const c = { in: 0, out: 0, offline: 0, blocked: 0 }; state.students.forEach((s) => c[s.state]++);
  $("#st-summary").textContent = `${fmt(state.students.length)} registered · ${fmt(c.in)} on campus · ${fmt(c.out)} off campus · ${fmt(c.offline)} not reporting · ${fmt(c.blocked)} blocked`;
  $$("th[data-sort]").forEach((th) => { th.classList.toggle("sorted", th.dataset.sort === tbl.sort); th.classList.toggle("asc", tbl.asc); });
  $("#rows").innerHTML = slice.map((s) => `<tr data-id="${s.id}" class="${tbl.sel.has(s.id) ? "sel" : ""}">
    <td><input type="checkbox" data-cb ${tbl.sel.has(s.id) ? "checked" : ""} aria-label="Select ${esc(s.name)}"/></td>
    <td><div class="who"><div class="avatar" style="${avatarStyle(s)}">${esc(initials(s.name))}</div><div><b>${esc(s.name)}</b><small>${esc(s.email)}</small></div></div></td>
    <td class="mono">${esc(s.studentId)}</td><td class="mono">${esc(s.batch)}</td>
    <td><span class="g-tag ${esc(s.gender)}">${s.gender === "Male" ? "Boy" : s.gender === "Female" ? "Girl" : "—"}</span></td>
    <td><span class="pill ${s.state}">${STATUS[s.state]}</span></td><td class="muted">${ago(s.lastSeen)}</td>
    <td><button class="btn ghost sm row-act">Edit</button></td></tr>`).join("") || `<tr><td colspan="8" class="empty">No students match these filters.</td></tr>`;
  $("#page-info").textContent = rows.length ? `${tbl.page * PAGE + 1}–${Math.min(rows.length, (tbl.page + 1) * PAGE)} of ${fmt(rows.length)}` : "";
  $("#prev").disabled = tbl.page === 0; $("#next").disabled = tbl.page >= pages - 1;
  $("#all-cb").checked = slice.length > 0 && slice.every((s) => tbl.sel.has(s.id));
  $("#bulk").hidden = !tbl.sel.size; $("#bulk-n").textContent = `${tbl.sel.size} selected`;
}
$("#rows").addEventListener("click", (e) => {
  const tr = e.target.closest("tr[data-id]"); if (!tr) return;
  if (e.target.matches("[data-cb]")) { e.target.checked ? tbl.sel.add(tr.dataset.id) : tbl.sel.delete(tr.dataset.id); scheduleRender(); return; }
  openDrawer(tr.dataset.id);
});
$("#all-cb").onchange = (e) => {
  const ids = tableRows().slice(tbl.page * PAGE, tbl.page * PAGE + PAGE).map((s) => s.id);
  ids.forEach((id) => (e.target.checked ? tbl.sel.add(id) : tbl.sel.delete(id))); scheduleRender();
};
$("#bulk").addEventListener("click", async (e) => {
  const act = e.target.dataset.bulk; if (!act) return;
  const ids = [...tbl.sel], n = ids.length;
  if (act === "delete" && !(await confirmBox(`Delete ${n} students?`, "Their records and last known location are removed permanently. They can register again by signing in.", "Delete"))) return;
  if (act === "block" && !(await confirmBox(`Block ${n} students?`, "Blocked students stop sharing location and are shown a 'contact admin' screen in the app.", "Block"))) return;
  await guard(Promise.all(ids.map((id) => act === "delete" ? api.deleteStudent(id) : api.updateStudent(id, { status: act === "block" ? "blocked" : "active" }))),
    `${n} student${n > 1 ? "s" : ""} ${act === "delete" ? "deleted" : act + "ed"}`);
  tbl.sel.clear(); scheduleRender();
});
$("#export").onclick = () => {
  const rows = tableRows(), cols = ["studentId", "name", "email", "gender", "batch", "phone", "state", "lastSeen", "lat", "lng", "notes"];
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [cols.join(","), ...rows.map((s) => cols.map((c) => q(c === "lastSeen" ? (s.lastSeen ? new Date(s.lastSeen).toISOString() : "") : c === "state" ? STATUS[s.state] : s[c])).join(","))].join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = `students-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); toast(`Exported ${fmt(rows.length)} rows`);
};

// ───────────── drawer (edit)
let dMap, dTiles, dMarker, dFence;
function openDrawer(id) {
  const s = state.students.find((x) => x.id === id); if (!s) return;
  state.editing = s; const f = $("#edit-form");
  f.name.value = s.name; f.gender.value = s.gender || "Male"; f.batch.value = s.batch; f.phone.value = s.phone; f.notes.value = s.notes || "";
  $("#d-title").textContent = s.name; $("#d-email").textContent = s.email;
  const av = $("#d-avatar"); av.textContent = initials(s.name); av.setAttribute("style", avatarStyle(s));
  $("#d-status").innerHTML = `<span class="pill ${s.state}">${STATUS[s.state]}</span><span>last update ${ago(s.lastSeen)}${s.acc ? ` · ±${Math.round(s.acc)} m` : ""}</span>`;
  $("#d-block").textContent = s.status === "blocked" ? "Unblock" : "Block";
  $("#d-meta").innerHTML = [["Student ID", s.studentId], ["Campus", s.campusCode], ["Registered", s.createdAt ? new Date(s.createdAt).toLocaleDateString() : "—"],
    ["Device", s.device || "—"], ["App", s.appVersion || "—"], ["Coordinates", s.lat != null ? `${s.lat.toFixed(5)}, ${s.lng.toFixed(5)}` : "—"]]
    .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("");
  $("#scrim").hidden = false; $("#drawer").classList.add("open"); $("#drawer").setAttribute("aria-hidden", "false");
  if (!dMap) {
    dMap = L.map("d-map", { zoomControl: false, attributionControl: false });
    dTiles = L.tileLayer(tileUrl(), { maxZoom: 19 }).addTo(dMap);
    dFence = L.circle([0, 0], { radius: 1, color: "#4f46e5", weight: 1.5, dashArray: "5 5", fillOpacity: 0.04 }).addTo(dMap);
    dMarker = L.circleMarker([0, 0], { radius: 8, weight: 3, color: "#fff", fillOpacity: 1 }).addTo(dMap);
  }
  dFence.setLatLng([state.cfg.lat, state.cfg.lng]).setRadius(state.cfg.radius);
  setTimeout(() => {
    dMap.invalidateSize();
    if (s.lat != null) { dMarker.setLatLng([s.lat, s.lng]).setStyle({ fillColor: s.gender === "Female" ? "#e0408a" : "#2f6bff", opacity: 1, fillOpacity: 1 }); dMap.setView([s.lat, s.lng], 16); }
    else { dMarker.setStyle({ opacity: 0, fillOpacity: 0 }); dMap.fitBounds(dFence.getBounds()); }
  }, 280);
}
function closeDrawer() { state.editing = null; $("#scrim").hidden = true; $("#drawer").classList.remove("open"); $("#drawer").setAttribute("aria-hidden", "true"); }
$("#scrim").onclick = closeDrawer; $("[data-close]").onclick = closeDrawer;
$("#edit-form").onsubmit = (e) => {
  e.preventDefault(); const f = e.target, s = state.editing; if (!s) return;
  const patch = { name: f.name.value.trim(), gender: f.gender.value, batch: f.batch.value.trim().toUpperCase(), phone: f.phone.value.trim(), notes: f.notes.value.trim() };
  guard(api.updateStudent(s.id, patch), "Saved").then(closeDrawer);
};
$("#d-block").onclick = async () => {
  const s = state.editing; if (!s) return; const block = s.status !== "blocked";
  if (block && !(await confirmBox(`Block ${s.name}?`, "They stop sharing location and see a 'contact admin' screen in the app.", "Block"))) return;
  guard(api.updateStudent(s.id, { status: block ? "blocked" : "active" }), block ? "Student blocked" : "Student unblocked").then(closeDrawer);
};
$("#d-delete").onclick = async () => {
  const s = state.editing; if (!s) return;
  if (!(await confirmBox(`Delete ${s.name}?`, `${s.studentId}'s record is removed permanently. They can register again by signing in.`, "Delete"))) return;
  guard(api.deleteStudent(s.id), "Student deleted").then(closeDrawer);
};

// ───────────── SETTINGS / geofence
let fenceMap, fenceTiles, fenceCircle, fenceDot, draft = null;
function ensureFenceMap() {
  if (fenceMap) return;
  fenceMap = L.map("fence-map").setView([state.cfg.lat, state.cfg.lng], 15);
  fenceTiles = L.tileLayer(tileUrl(), { attribution, maxZoom: 19 }).addTo(fenceMap);
  fenceCircle = L.circle([state.cfg.lat, state.cfg.lng], { radius: state.cfg.radius, color: "#4f46e5", weight: 2, fillOpacity: 0.08 }).addTo(fenceMap);
  fenceDot = L.marker([state.cfg.lat, state.cfg.lng], { draggable: true }).addTo(fenceMap);
  const move = (ll) => { draft = { ...(draft || readForm()), lat: +ll.lat.toFixed(6), lng: +ll.lng.toFixed(6) }; writeForm(draft); renderFence(); };
  fenceMap.on("click", (e) => move(e.latlng)); fenceDot.on("drag", (e) => move(e.target.getLatLng()));
  fenceMap.fitBounds(fenceCircle.getBounds(), { padding: [40, 40] });
}
const ff = () => $("#fence-form");
function readForm() { const f = ff(); return { name: f.name.value, lat: +f.lat.value, lng: +f.lng.value, radius: +f.radius.value, staleMinutes: +f.staleMinutes.value }; }
function writeForm(c) { const f = ff(); f.name.value = c.name; f.lat.value = c.lat; f.lng.value = c.lng; f.radius.value = c.radius; f.staleMinutes.value = c.staleMinutes; $("#r-out").textContent = `${c.radius} m`; }
function fillFenceForm() { if (!draft) writeForm(state.cfg); }
function renderFence() {
  const c = draft || state.cfg; if (!fenceMap) return;
  fenceCircle.setLatLng([c.lat, c.lng]).setRadius(c.radius); fenceDot.setLatLng([c.lat, c.lng]);
  const inside = state.students.filter((s) => s.lat != null && s.state !== "offline" && s.state !== "blocked" && L.latLng(s.lat, s.lng).distanceTo([c.lat, c.lng]) <= c.radius).length;
  $("#r-out").textContent = `${c.radius} m · ${fmt(inside)} inside now`;
}
ff().addEventListener("input", () => { draft = readForm(); renderFence(); });
ff().onsubmit = (e) => { e.preventDefault(); const c = readForm(); guard(api.saveConfig(c), "Geofence saved").then(() => { draft = null; fitMap(); }); };
$("#admins").innerHTML = ADMIN_EMAILS.map((e) => `<li><span class="avatar" style="width:24px;height:24px;font-size:10px;background:hsl(${hue(e)} 55% 48%)">${e[0].toUpperCase()}</span>${esc(e)}</li>`).join("");
