import test from "node:test";
import assert from "node:assert/strict";
import { filterTrips, sortTripsForAdmin, summarizeBuses, summarizeTrips, tripToSnapshot } from "../src/features/admin/admin.logic.ts";

const trip = (o: Record<string, unknown>) => ({
  id: "t", busId: "b", busNumber: "JH-01", registrationNumber: "JH01AB1234", routeId: "r", routeCode: "R-12",
  routeName: "Ranchi Express", driverName: "Ravi", employeeCode: "EMP7", status: "SCHEDULED",
  scheduledStartTime: "2026-10-29T08:00:00", currentLatitude: null, currentLongitude: null, lastLocationUpdate: null, ...o,
}) as never;

test("admin snapshot: position from the trip, never claims freshness", () => {
  const s = tripToSnapshot(trip({ id: "t9", status: "IN_PROGRESS", currentLatitude: 23.3, currentLongitude: 85.3, lastLocationUpdate: "2026-10-29T08:05:00" }));
  assert.equal(s.tripId, "t9");
  assert.equal(s.locationAvailable, true);
  assert.equal(s.locationFresh, false);
  assert.equal(s.speed, null);
});
test("admin snapshot: no GPS yet => unavailable (no invented coordinates)", () => {
  const s = tripToSnapshot(trip({}));
  assert.equal(s.locationAvailable, false);
  assert.equal(s.latitude, null);
});
test("summaries count every status", () => {
  const t = summarizeTrips([trip({ status: "IN_PROGRESS" }), trip({ status: "IN_PROGRESS" }), trip({ status: "BOARDING" }), trip({ status: "SCHEDULED" }), trip({ status: "COMPLETED" }), trip({ status: "CANCELLED" })]);
  assert.deepEqual(t, { live: 2, boarding: 1, scheduled: 1, completed: 1, cancelled: 1, total: 6 });
  assert.deepEqual(summarizeBuses([{ status: "ACTIVE" }, { status: "MAINTENANCE" }, { status: "INACTIVE" }] as never), { active: 1, maintenance: 1, inactive: 1, total: 3 });
});
test("filters + search over real fields", () => {
  const all = [trip({ id: "1", status: "IN_PROGRESS" }), trip({ id: "2", status: "COMPLETED", busNumber: "WB-09", driverName: "Asha" })];
  assert.deepEqual(filterTrips(all, "LIVE", "").map((t) => t.id), ["1"]);
  assert.deepEqual(filterTrips(all, "DONE", "").map((t) => t.id), ["2"]);
  assert.deepEqual(filterTrips(all, "ALL", "asha").map((t) => t.id), ["2"]);
  assert.deepEqual(filterTrips(all, "ALL", "wb-09").map((t) => t.id), ["2"]);
  assert.deepEqual(filterTrips(all, "ALL", "zzz"), []);
});
test("sort: live, boarding, scheduled (earliest first), then finished newest first", () => {
  const ids = sortTripsForAdmin([
    trip({ id: "done-old", status: "COMPLETED", scheduledStartTime: "2026-10-28T08:00:00" }),
    trip({ id: "sched-late", status: "SCHEDULED", scheduledStartTime: "2026-10-29T18:00:00" }),
    trip({ id: "live", status: "IN_PROGRESS" }),
    trip({ id: "done-new", status: "CANCELLED", scheduledStartTime: "2026-10-29T06:00:00" }),
    trip({ id: "sched-early", status: "SCHEDULED", scheduledStartTime: "2026-10-29T09:00:00" }),
    trip({ id: "board", status: "BOARDING" }),
  ]).map((t) => t.id);
  assert.deepEqual(ids, ["live", "board", "sched-early", "sched-late", "done-new", "done-old"]);
});
