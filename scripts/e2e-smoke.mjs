#!/usr/bin/env node
// scripts/e2e-smoke.mjs
//
// End-to-end smoke test against a RUNNING RouteSync backend.
//   Admin seeds data -> Driver starts a trip and streams GPS over STOMP ->
//   Passenger + Admin receive it live -> role checks -> reconnect recovery ->
//   driver completes the trip.
//
// Needs Node 22+ (built-in WebSocket/fetch) and `npm install` (uses @stomp/stompjs).
//
//   API_URL=http://localhost:5000 \
//   ADMIN_EMAIL=a@x.com DRIVER_EMAIL=d@x.com PASSENGER_EMAIL=p@x.com \
//   node scripts/e2e-smoke.mjs
//
// Login is email OTP (POST /api/v1/auth/otp/email/send|verify). The script asks you
// to type each emailed code. To skip prompts, set ADMIN_TOKEN / DRIVER_TOKEN /
// PASSENGER_TOKEN (access JWTs) or ADMIN_OTP / DRIVER_OTP / PASSENGER_OTP.
//
// The three accounts must already hold the right roles (see docs/SETUP.md):
// log in once to create the user, then promote with SQL.
//
// WARNING: creates real records prefixed "E2E" (route, 3 stops, bus, driver
// profile if missing, one trip). The trip ends COMPLETED. Use a dev database.
import readline from "node:readline/promises";
import { Client } from "@stomp/stompjs";

const API = (process.env.API_URL ?? "http://localhost:5000").replace(/\/$/, "");
const WS = API.replace(/^http/, "ws") + "/ws";
const SUFFIX = String(Date.now()).slice(-8);
const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const near = (a, b, eps = 1e-5) => typeof a === "number" && Math.abs(a - b) <= eps;

// ------------------------------------------------------------------ reporting
async function step(name, fn) {
  const t0 = Date.now();
  try {
    const note = await fn();
    results.push({ name, ok: true, note: note ?? "", ms: Date.now() - t0 });
    console.log(`  PASS  ${name}${note ? `  (${note})` : ""}`);
    return true;
  } catch (e) {
    results.push({ name, ok: false, note: e.message, ms: Date.now() - t0 });
    console.log(`  FAIL  ${name}\n        -> ${e.message}`);
    return false;
  }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };

// ----------------------------------------------------------------------- http
async function api(method, path, { token, body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}
const must = (r, expected, what) => {
  const ok = Array.isArray(expected) ? expected.includes(r.status) : r.status === expected;
  assert(ok, `${what}: HTTP ${r.status} ${typeof r.data === "string" ? r.data : JSON.stringify(r.data)?.slice(0, 300)}`);
  return r.data;
};

// ---------------------------------------------------------------------- login
async function prompt(q) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try { return (await rl.question(q)).trim(); } finally { rl.close(); }
}
async function login(role) {
  const R = role.toUpperCase();
  if (process.env[`${R}_TOKEN`]) {
    const me = must(await api("GET", "/api/v1/users/me", { token: process.env[`${R}_TOKEN`] }), 200, "users/me");
    return { token: process.env[`${R}_TOKEN`], user: me };
  }
  const email = process.env[`${R}_EMAIL`];
  assert(email, `set ${R}_EMAIL (or ${R}_TOKEN)`);
  must(await api("POST", "/api/v1/auth/otp/email/send", { body: { email } }), [200, 201, 204], "send email OTP");
  const otp = process.env[`${R}_OTP`] ?? (await prompt(`  Enter the 6-digit code emailed to ${email} (${role}): `));
  const auth = must(await api("POST", "/api/v1/auth/otp/email/verify", { body: { email, otp } }), 200, "verify email OTP");
  return { token: auth.accessToken, user: { id: auth.userId, role: auth.role, email } };
}

// ---------------------------------------------------------------------- stomp
function connect(token, label) {
  return new Promise((resolve, reject) => {
    const box = { label, messages: [], errors: [], acks: [], frameErrors: [], closed: false };
    const client = new Client({
      brokerURL: WS,
      connectHeaders: { Authorization: `Bearer ${token}` },
      reconnectDelay: 0,
      heartbeatIncoming: 10000, heartbeatOutgoing: 10000,
      forceBinaryWSFrames: true, appendMissingNULLonIncoming: true,
    });
    let connected = false;
    const timer = setTimeout(() => { client.deactivate(); reject(new Error(`${label}: STOMP CONNECT timed out`)); }, 8000);
    client.onConnect = () => {
      connected = true; clearTimeout(timer);
      client.subscribe("/user/queue/errors", (m) => box.errors.push({ ...JSON.parse(m.body), at: Date.now() }));
      client.subscribe("/user/queue/location-ack", (m) => box.acks.push({ ...JSON.parse(m.body), at: Date.now() }));
      box.client = client;
      box.subscribeTrip = (tripId) => client.subscribe(`/topic/trips/${tripId}/location`, (m) => box.messages.push({ ...JSON.parse(m.body), at: Date.now() }));
      box.send = (tripId, body) => client.publish({ destination: `/app/trips/${tripId}/location`, body: JSON.stringify(body) });
      box.close = () => client.deactivate();
      resolve(box);
    };
    client.onStompError = (f) => { box.frameErrors.push(f.headers.message ?? "ERROR"); if (!connected) { clearTimeout(timer); reject(new Error(`${label}: ${f.headers.message ?? "STOMP ERROR"}`)); } };
    client.onWebSocketClose = () => { box.closed = true; if (!connected) { clearTimeout(timer); reject(new Error(`${label}: socket closed before CONNECTED`)); } };
    client.activate();
  });
}
async function waitFor(pred, ms = 5000, every = 50) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const v = pred(); if (v) return v; await sleep(every); }
  return null;
}
const localIso = (d) => { const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };

// ----------------------------------------------------------------------- main
console.log(`\nRouteSync E2E smoke test\n  API: ${API}\n  WS : ${WS}\n`);
const ctx = {};

console.log("1. Authentication");
for (const role of ["admin", "driver", "passenger"]) {
  await step(`${role}: email-OTP login and role is ${role.toUpperCase()}`, async () => {
    const s = await login(role);
    assert(s.user.role === role.toUpperCase(), `account has role ${s.user.role}; promote it (docs/SETUP.md)`);
    ctx[role] = s;
    return s.user.email ?? "token";
  });
}
if (!(ctx.admin && ctx.driver && ctx.passenger)) { finish(); }

console.log("\n2. Seed data through the real admin API");
await step("admin creates route + 3 stops", async () => {
  const route = must(await api("POST", "/api/v1/admin/routes", { token: ctx.admin.token, body: {
    routeCode: `E2E${SUFFIX}`, routeName: `E2E Route ${SUFFIX}`, startLocation: "E2E Start", endLocation: "E2E End", distanceKm: 12.5, estimatedDurationMinutes: 40 } }), [200, 201], "create route");
  ctx.routeId = route.id;
  const pts = [[23.344100, 85.309600], [23.350000, 85.320000], [23.360000, 85.330000]];
  for (const [i, [latitude, longitude]] of pts.entries()) {
    must(await api("POST", `/api/v1/admin/routes/${ctx.routeId}/stops`, { token: ctx.admin.token, body: {
      stopName: `E2E Stop ${i + 1}`, address: "E2E", latitude, longitude, stopOrder: i + 1, estimatedArrivalOffsetMinutes: i * 10 } }), [200, 201], `create stop ${i + 1}`);
  }
  return `route ${route.routeCode}`;
});
await step("admin creates bus", async () => {
  const bus = must(await api("POST", "/api/v1/buses", { token: ctx.admin.token, body: {
    registrationNumber: `E2E-${SUFFIX}`, busNumber: `E2E-${SUFFIX}`, model: "E2E", manufacturer: "E2E", capacity: 40, busType: "CITY", fuelType: "DIESEL", yearOfManufacture: 2022 } }), [200, 201], "create bus");
  ctx.busId = bus.id; return bus.busNumber;
});
await step("driver profile exists (created if missing)", async () => {
  let r = await api("GET", `/api/v1/drivers/user/${ctx.driver.user.id ?? ctx.driver.user.userId}`, { token: ctx.driver.token });
  if (r.status === 404) {
    must(await api("POST", "/api/v1/admin/drivers", { token: ctx.admin.token, body: {
      userId: ctx.driver.user.id ?? ctx.driver.user.userId, employeeCode: `E2E${SUFFIX}`, licenseNumber: `E2E-LIC-${SUFFIX}`, licenseExpiryDate: "2035-01-01" } }), [200, 201], "create driver");
    r = await api("GET", `/api/v1/drivers/user/${ctx.driver.user.id ?? ctx.driver.user.userId}`, { token: ctx.driver.token });
  }
  ctx.driverId = must(r, 200, "get driver").id; return `driver ${ctx.driverId.slice(0, 8)}`;
});
await step("admin creates trip (SCHEDULED)", async () => {
  const start = new Date(Date.now() + 15 * 60_000), end = new Date(Date.now() + 3 * 3600_000);
  const trip = must(await api("POST", "/api/v1/admin/trips", { token: ctx.admin.token, body: {
    routeId: ctx.routeId, busId: ctx.busId, driverId: ctx.driverId, scheduledStartTime: localIso(start), scheduledEndTime: localIso(end) } }), [200, 201], "create trip (@Future: check server clock/timezone)");
  ctx.tripId = trip.id; assert(trip.status === "SCHEDULED", `status ${trip.status}`); return trip.status;
});
if (!ctx.tripId) finish();

console.log("\n3. Role-based access (REST)");
await step("no token -> 401/403 on /passenger/trips", async () => { const r = await api("GET", "/api/v1/passenger/trips"); assert([401, 403].includes(r.status), `got ${r.status}`); return `HTTP ${r.status}`; });
await step("passenger cannot read driver trips (403)", async () => { const r = await api("GET", "/api/v1/driver/trips", { token: ctx.passenger.token }); assert(r.status === 403, `got ${r.status}`); });
await step("driver cannot read admin trips (403)", async () => { const r = await api("GET", "/api/v1/admin/trips", { token: ctx.driver.token }); assert(r.status === 403, `got ${r.status}`); });
await step("passenger cannot start a trip (403)", async () => { const r = await api("PATCH", `/api/v1/driver/trips/${ctx.tripId}/start`, { token: ctx.passenger.token }); assert(r.status === 403, `got ${r.status}`); });
await step("admin can read the trip; driver sees it in their list", async () => {
  must(await api("GET", `/api/v1/admin/trips/${ctx.tripId}`, { token: ctx.admin.token }), 200, "admin trip");
  const mine = must(await api("GET", "/api/v1/driver/trips", { token: ctx.driver.token }), 200, "driver trips");
  assert(mine.some((t) => t.id === ctx.tripId), "assigned trip missing from driver list");
});

console.log("\n4. Driver starts the trip");
await step("driver starts trip -> IN_PROGRESS", async () => {
  const t = must(await api("PATCH", `/api/v1/driver/trips/${ctx.tripId}/start`, { token: ctx.driver.token }), 200, "start");
  assert(t.status === "IN_PROGRESS", `status ${t.status}`); return t.status;
});

console.log("\n5. Live GPS over STOMP (driver -> passenger + admin)");
let drv, pax, adm;
await step("CONNECT with an invalid token is rejected", async () => {
  let rejected = false;
  try { const c = await connect("not.a.valid.jwt", "bad-token"); c.close(); } catch { rejected = true; }
  assert(rejected, "server accepted an invalid JWT on CONNECT");
});
await step("driver, passenger and admin connect and subscribe", async () => {
  [drv, pax, adm] = await Promise.all([connect(ctx.driver.token, "driver"), connect(ctx.passenger.token, "passenger"), connect(ctx.admin.token, "admin")]);
  pax.subscribeTrip(ctx.tripId); adm.subscribeTrip(ctx.tripId); drv.subscribeTrip(ctx.tripId);
  await sleep(600);
});
const sent = [];
await step("3 GPS points reach passenger AND admin live, driver gets acks", async () => {
  const points = [
    { latitude: 23.344123, longitude: 85.309612, speed: 36.0, heading: 90.0, accuracy: 5.0 },
    { latitude: 23.345500, longitude: 85.311000, speed: 38.5, heading: 91.0, accuracy: 4.0 },
    { latitude: 23.346900, longitude: 85.312400, speed: 40.0, heading: 92.0, accuracy: 4.5 },
  ];
  const lat = [];
  for (const p of points) {
    const t0 = Date.now(); drv.send(ctx.tripId, p); sent.push(p);
    const gotP = await waitFor(() => pax.messages.find((m) => near(m.latitude, p.latitude) && near(m.longitude, p.longitude)));
    assert(gotP, `passenger did not receive point ${p.latitude}`);
    const gotA = await waitFor(() => adm.messages.find((m) => near(m.latitude, p.latitude)));
    assert(gotA, `admin did not receive point ${p.latitude}`);
    assert(gotP.tripId === ctx.tripId && gotP.recordedAt, "message missing tripId/recordedAt");
    assert(near(gotP.speed, p.speed, 0.11), `speed ${gotP.speed} != ${p.speed} km/h`);
    lat.push(gotP.at - t0); await sleep(250);
  }
  const acks = await waitFor(() => drv.acks.length >= 3 && drv.acks);
  assert(acks, `driver got ${drv.acks.length}/3 acks on /user/queue/location-ack`);
  return `latency ms: ${lat.join(", ")}`;
});
await step("passenger snapshot (REST) matches last point; speed is km/h; fresh", async () => {
  const s = must(await api("GET", `/api/v1/passenger/trips/${ctx.tripId}/tracking`, { token: ctx.passenger.token }), 200, "tracking snapshot");
  const last = sent.at(-1);
  assert(s.locationAvailable === true && s.locationFresh === true, `available=${s.locationAvailable} fresh=${s.locationFresh}`);
  assert(near(s.latitude, last.latitude) && near(s.longitude, last.longitude), "snapshot position != last sent");
  assert(near(s.speed, last.speed, 0.11), `snapshot speed ${s.speed} != ${last.speed}`);
  return `status ${s.status}`;
});
await step("admin trip endpoint exposes the same last position", async () => {
  const t = must(await api("GET", `/api/v1/admin/trips/${ctx.tripId}`, { token: ctx.admin.token }), 200, "admin trip");
  assert(near(t.currentLatitude, sent.at(-1).latitude), `admin trip lat ${t.currentLatitude}`);
});

console.log("\n6. Authorization and validation over STOMP");
await step("passenger cannot publish GPS (nobody receives it)", async () => {
  const before = { drv: drv.messages.length, adm: adm.messages.length };
  try { pax.send(ctx.tripId, { latitude: 1.111111, longitude: 1.111111, speed: 1, heading: 1, accuracy: 1 }); } catch { /* socket may already be closed by the server */ }
  await sleep(2000);
  const leaked = [...drv.messages, ...adm.messages].some((m) => near(m.latitude, 1.111111));
  assert(!leaked, "a passenger-published point was broadcast to subscribers");
  return `server answered: ${pax.closed ? "closed socket" : pax.errors[0]?.code ?? pax.frameErrors[0] ?? "no broadcast"}`;
});
await step("driver sending an invalid latitude gets an error on /user/queue/errors", async () => {
  const n = drv.errors.length;
  drv.send(ctx.tripId, { latitude: 123.5, longitude: 85.3, speed: 10, heading: 1, accuracy: 1 });
  const e = await waitFor(() => drv.errors.length > n && drv.errors[n], 4000);
  assert(e, "no error returned for latitude 123.5");
  assert(!pax.messages.some((m) => near(m.latitude, 123.5)), "invalid point was broadcast");
  return `${e.code}: ${String(e.message).slice(0, 60)}`;
});

console.log("\n7. Reconnect recovery");
await step("passenger drops; a missed point is recovered from the snapshot", async () => {
  pax.close(); await sleep(800);
  const missed = { latitude: 23.348800, longitude: 85.314000, speed: 33.3, heading: 95.0, accuracy: 4.0 };
  drv.send(ctx.tripId, missed); sent.push(missed); await sleep(800);
  const pax2 = await connect(ctx.passenger.token, "passenger-reconnected");
  pax2.subscribeTrip(ctx.tripId); await sleep(800);
  assert(!pax2.messages.some((m) => near(m.latitude, missed.latitude)), "server replayed a missed frame (unexpected, but harmless)") ;
  const s = must(await api("GET", `/api/v1/passenger/trips/${ctx.tripId}/tracking`, { token: ctx.passenger.token }), 200, "snapshot after reconnect");
  assert(near(s.latitude, missed.latitude), `snapshot lat ${s.latitude} != ${missed.latitude}`);
  pax2.close(); return "no replay; snapshot carried the missed point";
});

console.log("\n8. Complete the trip");
await step("driver completes trip -> COMPLETED; GPS afterwards is rejected", async () => {
  const t = must(await api("PATCH", `/api/v1/driver/trips/${ctx.tripId}/complete`, { token: ctx.driver.token }), 200, "complete");
  assert(t.status === "COMPLETED", `status ${t.status}`);
  const n = drv.errors.length;
  drv.send(ctx.tripId, { latitude: 23.4, longitude: 85.4, speed: 1, heading: 1, accuracy: 1 });
  const e = await waitFor(() => drv.errors.length > n && drv.errors[n], 4000);
  assert(e, "GPS after completion was not rejected");
  const s = must(await api("GET", `/api/v1/passenger/trips/${ctx.tripId}/tracking`, { token: ctx.passenger.token }), 200, "final snapshot");
  assert(s.status === "COMPLETED", `snapshot status ${s.status}`);
  return `${e.code}`;
});

function finish() {
  for (const c of [drv, pax, adm]) { try { c?.close(); } catch { /* ignore */ } }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${"=".repeat(60)}\n${results.length - failed.length}/${results.length} steps passed${failed.length ? `, ${failed.length} FAILED` : ""}`);
  if (failed.length) failed.forEach((f) => console.log(`  x ${f.name}: ${f.note}`));
  process.exit(failed.length ? 1 : 0);
}
finish();
