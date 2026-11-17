import test from "node:test";
import assert from "node:assert/strict";
import { fieldScore, pushRecent, searchAll, suggest, type SearchData } from "../src/features/explore/search.logic.ts";
import { recommendBuses } from "../src/features/recommend/recommend.logic.ts";
import { delayLabel, etaDelta, etaQuality, occupancyInfo, onRoadMinutes, startDelayMinutes } from "../src/features/trips/trip.metrics.ts";
import { nearestStops } from "../src/features/stops/stopIndex.logic.ts";

const route = (o: Record<string, unknown>) => ({ id: "r1", routeCode: "RT-005", routeName: "Ranchi Express", startLocation: "Kantatoli", endLocation: "Dhanbad", active: true, ...o }) as never;
const trip = (o: Record<string, unknown>) => ({ id: "t1", busId: "b1", routeId: "r1", status: "IN_PROGRESS", scheduledStartTime: "2026-11-09T10:00:00", actualStartTime: "2026-11-09T10:04:00", currentOccupancy: 10, totalSeats: 50, ...o }) as never;
const entry = (id: string, state: string, t: unknown, r: unknown = route({})) => ({ bus: { id, busNumber: `JH-${id}`, registrationNumber: `JH05AB${id}` }, trip: t, route: r, state }) as never;
const stop = (id: string, name: string, lat: number, lng: number, routeId = "r1") => ({ stop: { id, routeId, stopName: name, address: "", latitude: lat, longitude: lng, stopOrder: 1 }, route: route({ id: routeId }) }) as never;

const data: SearchData = {
  buses: [entry("101", "live", trip({})), entry("202", "idle", null, null)],
  routes: [route({}), route({ id: "r2", routeCode: "RT-009", routeName: "Airport Shuttle", startLocation: "Hinoo", endLocation: "Birsa Airport" })],
  stops: [stop("s1", "Albert Ekka Chowk", 23.36, 85.33), stop("s2", "Birsa Airport Gate", 23.31, 85.32, "r2")],
};

test("fieldScore ranks exact > prefix > word-prefix > substring", () => {
  assert.equal(fieldScore("Dhanbad", "dhanbad"), 100);
  assert.equal(fieldScore("Dhanbad Junction", "dhan"), 80);
  assert.equal(fieldScore("New Dhanbad Junction", "dhan"), 65);
  assert.equal(fieldScore("Mandhanbad", "dhan"), 50);
  assert.equal(fieldScore("Ranchi", "dhan"), 0);
  assert.equal(fieldScore(null, "x"), 0);
});
test("search finds bus by number, registration and by its route destination", () => {
  assert.equal(searchAll("jh-101", data).buses[0].item.bus.id, "101");
  assert.equal(searchAll("jh05ab202", data).buses[0].item.bus.id, "202");
  assert.equal(searchAll("dhanbad", data).buses.length, 1); // bus 101 via its route end
  assert.equal(searchAll("zzz", data).buses.length, 0);
});
test("search finds routes by code/name/destination and stops by name", () => {
  assert.equal(searchAll("rt-009", data).routes[0].item.id, "r2");
  assert.equal(searchAll("airport", data).routes[0].item.id, "r2");
  assert.equal(searchAll("albert", data).stops[0].item.stop.id, "s1");
  assert.deepEqual(searchAll("", data), { buses: [], routes: [], stops: [] });
});
test("suggestions are distinct, ranked and exclude the exact query", () => {
  const s = suggest("air", data);
  assert.ok(s.includes("Airport Shuttle") && s.includes("Birsa Airport Gate"));
  assert.equal(new Set(s.map((x) => x.toLowerCase())).size, s.length);
  assert.deepEqual(suggest("", data), []);
});
test("recent searches: newest first, dedupe case-insensitively, cap, ignore noise", () => {
  let r: string[] = [];
  r = pushRecent(r, "Dhanbad"); r = pushRecent(r, "airport"); r = pushRecent(r, "DHANBAD");
  assert.deepEqual(r, ["DHANBAD", "airport"]);
  assert.deepEqual(pushRecent(r, "a"), r);
  let long: string[] = []; for (let i = 0; i < 10; i++) long = pushRecent(long, `place ${i}`);
  assert.equal(long.length, 6); assert.equal(long[0], "place 9");
});

test("start delay uses server timestamps only; labels are honest", () => {
  assert.equal(startDelayMinutes(trip({}) as never), 4);
  assert.equal(startDelayMinutes(trip({ actualStartTime: null }) as never), null);
  assert.equal(delayLabel(null).tone, "none");
  assert.equal(delayLabel(0).text, "Started on time");
  assert.equal(delayLabel(4).tone, "warn");
  assert.equal(delayLabel(15).tone, "bad");
  assert.equal(delayLabel(-5).text, "Started 5 min early");
});
test("time on road is lastGPS - start (server time), never negative", () => {
  assert.equal(onRoadMinutes("2026-11-09T10:00:00", "2026-11-09T10:42:30"), 43);
  assert.equal(onRoadMinutes("2026-11-09T10:00:00", null), null);
  assert.equal(onRoadMinutes("2026-11-09T10:10:00", "2026-11-09T10:00:00"), 0);
});
test("occupancy levels from real counts; unknown when data is missing", () => {
  assert.equal(occupancyInfo(10, 50).level, "low");
  assert.equal(occupancyInfo(25, 50).level, "moderate");
  assert.equal(occupancyInfo(40, 50).level, "high");
  assert.equal(occupancyInfo(50, 50).level, "full");
  assert.equal(occupancyInfo(60, 50).seatsLeft, 0);
  assert.equal(occupancyInfo(10, 50).seatsLeft, 40);
  assert.equal(occupancyInfo(null, 50).level, "unknown");
  assert.equal(occupancyInfo(5, 0).level, "unknown");
});
test("ETA quality follows the backend's own freshness + method fields", () => {
  const base = { tripId: "t", stopId: "s", stopName: "S", distanceKm: 2, etaMinutes: 8, estimatedArrivalAt: null, locationAvailable: true, locationFresh: true, calculationMethod: "OSRM_ROAD_DISTANCE_AND_CURRENT_SPEED", message: null };
  assert.equal(etaQuality(base).level, "good");
  assert.equal(etaQuality({ ...base, calculationMethod: "ORDERED_STOPS_GEOGRAPHIC_DISTANCE_AND_CURRENT_SPEED" }).level, "approximate");
  assert.equal(etaQuality({ ...base, locationFresh: false }).level, "low");
  assert.equal(etaQuality({ ...base, etaMinutes: null, message: "Bus not moving" }).detail, "Bus not moving");
  assert.equal(etaQuality(null).level, "unavailable");
  assert.equal(etaDelta(8, 10), 2); assert.equal(etaDelta(null, 10), null);
});

test("recommendation: only rideable buses that reach the destination, explained, best first", () => {
  const live = entry("101", "live", trip({ id: "tA", currentOccupancy: 10 }));
  const crowdedLate = entry("303", "live", trip({ id: "tB", currentOccupancy: 45, actualStartTime: "2026-11-09T10:20:00" }));
  const full = entry("404", "live", trip({ id: "tC", currentOccupancy: 50 }));
  const idle = entry("505", "idle", null, null);
  const elsewhere = entry("606", "live", trip({ id: "tD", routeId: "r2" }), route({ id: "r2", routeName: "Airport Shuttle", endLocation: "Birsa Airport" }));
  const recs = recommendBuses({ entries: [crowdedLate, live, full, idle, elsewhere], destination: "Dhanbad", stopsByRoute: new Map(), etaMinutesByTrip: new Map([["tA", 6], ["tB", 6]]) });
  assert.deepEqual(recs.map((r) => r.entry.bus.id), ["101", "303"]); // full, idle and wrong-destination excluded
  assert.ok(recs[0].score > recs[1].score);
  assert.ok(recs[0].reasons.some((x) => /server estimate/.test(x)) && recs[0].reasons.some((x) => /Dhanbad/.test(x)));
  assert.ok(recs[1].reasons.some((x) => /late/.test(x)));
});
test("recommendation can match through intermediate stops; no destination lists running buses", () => {
  const e = entry("101", "live", trip({}));
  const viaStop = recommendBuses({ entries: [e], destination: "bokaro", stopsByRoute: new Map([["r1", [{ stopName: "Bokaro Steel City" } as never]]]) });
  assert.equal(viaStop[0].destinationMatch, "stop");
  assert.equal(recommendBuses({ entries: [e], destination: "", stopsByRoute: new Map() }).length, 1);
});
test("nearest stops: sorted by distance, one per stop name, capped", () => {
  const me = { latitude: 23.3441, longitude: 85.3096 };
  const list = [stop("a", "Far", 23.9, 85.9), stop("b", "Near", 23.345, 85.31), stop("c", "Near", 23.3452, 85.3101), stop("d", "Mid", 23.4, 85.4)];
  const r = nearestStops(list, me, 3);
  assert.deepEqual(r.map((x) => x.stop.stopName), ["Near", "Mid", "Far"]);
  assert.ok(r[0].distanceKm < r[1].distanceKm);
});

import { clampSeats, gpsIndicatorState, isEndpointMissing } from "../src/features/driver/driver.logic.ts";
test("endpoint-missing detection: unmapped path vs a real missing trip", () => {
  assert.equal(isEndpointMissing(405, "Method not allowed"), true);
  assert.equal(isEndpointMissing(404, "No static resource api/v1/driver/trips/x/occupancy."), true);
  assert.equal(isEndpointMissing(404, undefined), true);
  assert.equal(isEndpointMissing(404, "Active trip not found with id: 123"), false);
  assert.equal(isEndpointMissing(400, "Occupancy exceeds seats"), false);
  assert.equal(isEndpointMissing(403, "Forbidden"), false);
});
test("GPS indicator never says 'sharing' before the server confirmed a point", () => {
  const base = { tripRunning: true, phase: "sharing", permission: "granted", problem: null, unconfirmed: false, lastConfirmedAt: null as number | null };
  assert.equal(gpsIndicatorState({ ...base, tripRunning: false }), "off");
  assert.equal(gpsIndicatorState(base), "starting");
  assert.equal(gpsIndicatorState({ ...base, lastConfirmedAt: 5 }), "sharing");
  assert.equal(gpsIndicatorState({ ...base, lastConfirmedAt: 5, unconfirmed: true }), "unconfirmed");
  assert.equal(gpsIndicatorState({ ...base, problem: "x", lastConfirmedAt: 5 }), "problem");
  assert.equal(gpsIndicatorState({ ...base, permission: "blocked" }), "permission");
  assert.equal(gpsIndicatorState({ ...base, phase: "permission-needed" }), "starting");
});
test("seat clamp stays within 0..total", () => {
  assert.equal(clampSeats(-3, 50), 0); assert.equal(clampSeats(70, 50), 50); assert.equal(clampSeats(12.6, 50), 13);
});
