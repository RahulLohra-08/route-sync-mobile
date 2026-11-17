#!/usr/bin/env node
// scripts/contract-mock-server.mjs
//
// NOT the RouteSync backend. A small in-memory stand-in written from reading the
// Spring controllers/DTOs, used ONLY to prove that scripts/e2e-smoke.mjs itself
// is correct. A pass against this mock says nothing about your real backend -
// run the smoke test against the real one for that.
//
//   MOCK_PORT=5055 node scripts/contract-mock-server.mjs
// Roles come from the email: contains "admin" -> ADMIN, "driver" -> DRIVER, else PASSENGER.
// OTP is always 123456.
// MOCK_BUG=leak|speed injects a deliberate defect (used to prove the smoke test can FAIL).
import http from "node:http";
import { randomUUID } from "node:crypto";
import { WebSocketServer } from "ws";

const PORT = Number(process.env.MOCK_PORT ?? 5055);
const BUG = process.env.MOCK_BUG ?? "";
const db = { users: new Map(), routes: new Map(), stops: [], buses: new Map(), drivers: new Map(), trips: new Map() };
const localIso = (d = new Date()) => { const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, "0")}`; };

// ---------------------------------------------------------------- auth
const tokens = new Map(); // token -> user
function userFor(email) {
  const e = email.toLowerCase();
  let u = [...db.users.values()].find((x) => x.email === e);
  if (!u) { u = { id: randomUUID(), email: e, fullName: e.split("@")[0], phoneNumber: null, role: e.includes("admin") ? "ADMIN" : e.includes("driver") ? "DRIVER" : "PASSENGER", active: true }; db.users.set(u.id, u); }
  return u;
}
const authOf = (req) => { const h = req.headers.authorization ?? ""; return h.startsWith("Bearer ") ? tokens.get(h.slice(7)) : undefined; };

// ---------------------------------------------------------------- trips
function tripView(t) {
  const bus = db.buses.get(t.busId), route = db.routes.get(t.routeId);
  return { id: t.id, busId: t.busId, busNumber: bus?.busNumber, registrationNumber: bus?.registrationNumber, routeId: t.routeId, routeCode: route?.routeCode, routeName: route?.routeName,
    driverId: t.driverId, status: t.status, scheduledStartTime: t.scheduledStartTime, scheduledEndTime: t.scheduledEndTime, actualStartTime: t.actualStartTime ?? null,
    currentLatitude: t.lat ?? null, currentLongitude: t.lng ?? null, lastLocationUpdate: t.lastAt ?? null, totalSeats: bus?.capacity ?? 0, currentOccupancy: 0 };
}
const driverOf = (user) => [...db.drivers.values()].find((d) => d.userId === user.id);
const FRESH_MS = 30_000;

// ---------------------------------------------------------------- http
const send = (res, status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(body === undefined ? "" : JSON.stringify(body)); };
const server = http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  let body = {}; try { body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}; } catch { return send(res, 400, { message: "bad json" }); }
  const url = new URL(req.url, "http://x"); const path = url.pathname; const m = req.method;
  const user = authOf(req);
  const need = (...roles) => { if (!user) { send(res, 401, { message: "Unauthorized" }); return false; } if (!roles.includes(user.role)) { send(res, 403, { message: "Forbidden" }); return false; } return true; };
  let r;

  if (m === "POST" && path === "/api/v1/auth/otp/email/send") return send(res, 200, { message: "OTP sent" });
  if (m === "POST" && path === "/api/v1/auth/otp/email/verify") {
    if (body.otp !== "123456") return send(res, 400, { message: "Invalid OTP" });
    const u = userFor(body.email ?? ""); const accessToken = `tok_${randomUUID()}`; tokens.set(accessToken, u);
    return send(res, 200, { accessToken, refreshToken: randomUUID(), userId: u.id, fullName: u.fullName, email: u.email, phoneNumber: null, profileImage: null, role: u.role, active: true });
  }
  if (m === "GET" && path === "/api/v1/users/me") return user ? send(res, 200, user) : send(res, 401, {});

  if (m === "POST" && path === "/api/v1/admin/routes") { if (!need("ADMIN")) return; const o = { id: randomUUID(), active: true, ...body }; db.routes.set(o.id, o); return send(res, 201, o); }
  if ((r = path.match(/^\/api\/v1\/admin\/routes\/([^/]+)\/stops$/)) && m === "POST") { if (!need("ADMIN")) return; const o = { id: randomUUID(), routeId: r[1], ...body }; db.stops.push(o); return send(res, 201, o); }
  if (m === "POST" && path === "/api/v1/buses") { if (!need("ADMIN")) return; const o = { id: randomUUID(), status: "ACTIVE", ...body }; db.buses.set(o.id, o); return send(res, 201, o); }
  if ((r = path.match(/^\/api\/v1\/drivers\/user\/([^/]+)$/)) && m === "GET") { if (!need("ADMIN", "DRIVER")) return; const d = [...db.drivers.values()].find((x) => x.userId === r[1]); return d ? send(res, 200, d) : send(res, 404, { message: "Driver not found" }); }
  if (m === "POST" && path === "/api/v1/admin/drivers") { if (!need("ADMIN")) return; const u = db.users.get(body.userId); if (!u || u.role !== "DRIVER") return send(res, 400, { message: "User must have DRIVER role" }); const o = { id: randomUUID(), status: "AVAILABLE", active: true, ...body }; db.drivers.set(o.id, o); return send(res, 201, o); }
  if (m === "POST" && path === "/api/v1/admin/trips") {
    if (!need("ADMIN")) return;
    if (!(new Date(body.scheduledStartTime) > new Date())) return send(res, 400, { message: "scheduledStartTime must be in the future" });
    const o = { id: randomUUID(), status: "SCHEDULED", ...body }; db.trips.set(o.id, o); return send(res, 201, tripView(o));
  }
  if (m === "GET" && path === "/api/v1/admin/trips") { if (!need("ADMIN")) return; return send(res, 200, [...db.trips.values()].map(tripView)); }
  if ((r = path.match(/^\/api\/v1\/admin\/trips\/([^/]+)$/)) && m === "GET") { if (!need("ADMIN")) return; const t = db.trips.get(r[1]); return t ? send(res, 200, tripView(t)) : send(res, 404, {}); }
  if (m === "GET" && path === "/api/v1/driver/trips") { if (!need("DRIVER")) return; const d = driverOf(user); return send(res, 200, [...db.trips.values()].filter((t) => t.driverId === d?.id).map(tripView)); }
  if ((r = path.match(/^\/api\/v1\/driver\/trips\/([^/]+)\/(start|complete)$/)) && m === "PATCH") {
    if (!need("DRIVER")) return; const t = db.trips.get(r[1]); if (!t || t.driverId !== driverOf(user)?.id) return send(res, 403, { message: "Not your trip" });
    if (r[2] === "start") { if (!["SCHEDULED", "BOARDING"].includes(t.status)) return send(res, 400, { message: "Cannot start" }); t.status = "IN_PROGRESS"; t.actualStartTime = localIso(); }
    else { if (t.status !== "IN_PROGRESS") return send(res, 400, { message: "Cannot complete" }); t.status = "COMPLETED"; }
    return send(res, 200, tripView(t));
  }
  if (m === "GET" && path === "/api/v1/passenger/trips") { if (!need("PASSENGER")) return; return send(res, 200, [...db.trips.values()].filter((t) => t.status !== "COMPLETED").map(tripView)); }
  if ((r = path.match(/^\/api\/v1\/passenger\/trips\/([^/]+)\/tracking$/)) && m === "GET") {
    if (!need("PASSENGER")) return; const t = db.trips.get(r[1]); if (!t) return send(res, 404, {});
    const v = tripView(t); const has = t.lat != null;
    return send(res, 200, { tripId: t.id, status: t.status, busId: t.busId, busNumber: v.busNumber, routeId: t.routeId, routeCode: v.routeCode, latitude: t.lat ?? null, longitude: t.lng ?? null,
      speed: BUG === "speed" && t.speed != null ? t.speed / 3.6 : (t.speed ?? null), heading: t.heading ?? null, accuracy: t.accuracy ?? null, lastLocationUpdate: t.lastAt ?? null, locationAvailable: has, locationFresh: has && Date.now() - t.lastMs <= FRESH_MS });
  }
  send(res, 404, { message: `no mock route for ${m} ${path}` });
});

// ---------------------------------------------------------------- stomp
const wss = new WebSocketServer({ server, path: "/ws" });
const conns = new Set();
const frame = (cmd, headers, body = "") => `${cmd}\n${Object.entries(headers).map(([k, v]) => `${k}:${v}`).join("\n")}\n\n${body}\0`;
const parse = (raw) => { const [head, ...rest] = raw.split("\n\n"); const lines = head.replace(/^\n+/, "").split("\n"); const headers = {}; for (const l of lines.slice(1)) { const i = l.indexOf(":"); if (i > 0) headers[l.slice(0, i)] = l.slice(i + 1); } return { cmd: lines[0], headers, body: rest.join("\n\n") }; };
let msgId = 0;

wss.on("connection", (ws) => {
  const c = { ws, user: null, subs: new Map(), buf: "" }; conns.add(c);
  const fail = (message) => { ws.send(frame("ERROR", { message })); ws.close(); };
  const toQueue = (name, obj) => { for (const [id, dest] of c.subs) if (dest === `/user/queue/${name}`) ws.send(frame("MESSAGE", { subscription: id, destination: dest, "message-id": ++msgId, "content-type": "application/json" }, JSON.stringify(obj))); };
  const err = (code, message, destination) => toQueue("errors", { code, message, destination, timestamp: localIso() });

  ws.on("message", (data) => {
    c.buf += Buffer.isBuffer(data) ? data.toString("utf8") : String(data);
    let i; while ((i = c.buf.indexOf("\0")) >= 0) {
      const raw = c.buf.slice(0, i); c.buf = c.buf.slice(i + 1); if (!raw.trim()) continue;
      const f = parse(raw);
      if (f.cmd === "CONNECT" || f.cmd === "STOMP") {
        const h = f.headers.Authorization ?? f.headers.authorization ?? ""; const u = h.startsWith("Bearer ") ? tokens.get(h.slice(7)) : null;
        if (!u) return fail("Invalid or missing JWT");
        c.user = u; ws.send(frame("CONNECTED", { version: "1.2", "heart-beat": "10000,10000" })); continue;
      }
      if (!c.user) return fail("Not authenticated");
      if (f.cmd === "SUBSCRIBE") {
        const d = f.headers.destination; const t = d.match(/^\/topic\/trips\/([^/]+)\/location$/);
        if (t) {
          const trip = db.trips.get(t[1]); if (!trip) return fail("Trip not found");
          const ok = c.user.role === "ADMIN" || c.user.role === "PASSENGER" || (c.user.role === "DRIVER" && driverOf(c.user)?.id === trip.driverId);
          if (!ok) return fail("Access denied to trip topic");
        } else if (!/^\/user\/queue\/(errors|location-ack)$/.test(d)) return fail("Destination not allowed");
        c.subs.set(f.headers.id, d); continue;
      }
      if (f.cmd === "UNSUBSCRIBE") { c.subs.delete(f.headers.id); continue; }
      if (f.cmd === "SEND") {
        const d = f.headers.destination; const m = d.match(/^\/app\/trips\/([^/]+)\/location$/); if (!m) return fail("Unknown destination");
        const trip = db.trips.get(m[1]);
        if (BUG !== "leak" && (c.user.role !== "DRIVER" || !trip || driverOf(c.user)?.id !== trip.driverId)) return fail("Only the assigned driver may publish GPS");
        if (!trip) return fail("Trip not found");
        let p; try { p = JSON.parse(f.body); } catch { return err("BAD_REQUEST", "Malformed JSON", d); }
        const fracOk = (v) => (String(v).split(".")[1] ?? "").length <= 6;
        if (!(p.latitude >= -90 && p.latitude <= 90) || !(p.longitude >= -180 && p.longitude <= 180) || !fracOk(p.latitude) || !fracOk(p.longitude)) return err("VALIDATION_ERROR", "latitude/longitude out of range or more than 6 decimals", d);
        if (trip.status !== "IN_PROGRESS") return err("BAD_REQUEST", "GPS location can only be updated for an IN_PROGRESS trip", d);
        Object.assign(trip, { lat: p.latitude, lng: p.longitude, speed: p.speed ?? null, heading: p.heading ?? null, accuracy: p.accuracy ?? null, lastAt: localIso(), lastMs: Date.now() });
        const bus = db.buses.get(trip.busId), route = db.routes.get(trip.routeId);
        const out = JSON.stringify({ tripId: trip.id, busId: trip.busId, busNumber: bus?.busNumber, routeId: trip.routeId, routeCode: route?.routeCode, latitude: p.latitude, longitude: p.longitude, speed: p.speed ?? null, heading: p.heading ?? null, accuracy: p.accuracy ?? null, recordedAt: trip.lastAt });
        for (const o of conns) for (const [id, dest] of o.subs) if (dest === `/topic/trips/${trip.id}/location`) o.ws.send(frame("MESSAGE", { subscription: id, destination: dest, "message-id": ++msgId, "content-type": "application/json" }, out));
        toQueue("location-ack", { tripId: trip.id, latitude: p.latitude, longitude: p.longitude, recordedAt: trip.lastAt });
      }
    }
  });
  ws.on("close", () => conns.delete(c));
});

server.listen(PORT, () => console.log(`contract mock listening on :${PORT} (NOT the real backend)`));
