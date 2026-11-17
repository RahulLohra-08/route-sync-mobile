// Guards against known bugs that were fixed and then silently reverted when
// older copies of files were pasted back over the project (happened 3 times).
// Pure text checks - run with `npm test`.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("Home navigates with trip.id (never busId) - busId 404s on /tracking", () => {
  const home = read("src/app/(passenger)/(tabs)/index.tsx");
  assert.doesNotMatch(home, /\/bus\/\$\{[^}]*busId\}/);
});

test("Home must not tear down the shared socket", () => {
  const home = read("src/app/(passenger)/(tabs)/index.tsx");
  assert.doesNotMatch(home, /stompClient\.disconnect\(/);
});

test("no screen links to the removed notifications tab", () => {
  assert.equal(existsSync(new URL("../src/app/(passenger)/(tabs)/notifications.tsx", import.meta.url)), false);
  assert.doesNotMatch(read("src/app/(passenger)/(tabs)/index.tsx"), /tabs\)\/notifications/);
});

test("GoogleBusMap applies padding/camera only after onMapReady (setMapPadding NPE)", () => {
  const map = read("src/features/tracking/components/GoogleBusMap.tsx");
  assert.match(map, /onMapReady=/);
  assert.match(map, /mapReady\s*\?\s*\{/);
});

test("dead duplicate files stay deleted", () => {
  for (const f of [
    "src/features/tracking/tracking.api.ts", "src/hooks/useRealtimeTracking.ts",
    "src/services/websocket/websocket.service.ts", "src/services/websocket/tracking.service.ts",
    "src/store/tracking/tracking.slice.ts", "src/services/auth/session.service.ts",
    "src/services/auth/auth.slice.ts", "src/features/tracking/components/TripEtaPanel.tsx",
  ]) assert.equal(existsSync(new URL(`../${f}`, import.meta.url)), false, `${f} came back`);
});

test("API client never logs credentials or bodies", () => {
  assert.doesNotMatch(read("src/services/api/api-client.ts"), /console\.(log|info|debug)/);
});

test("every role group is wrapped in RoleGate", () => {
  assert.match(read("src/app/(passenger)/_layout.tsx"), /RoleGate group="passenger"/);
  assert.match(read("src/app/(driver)/_layout.tsx"), /RoleGate group="driver"/);
});

test("default map engine is the key-free OSM map (Google only when explicitly selected)", () => {
  const cfg = read("src/config/map.ts");
  assert.match(cfg, /EXPO_PUBLIC_MAP_ENGINE === "google" \? "google" : "osm"/);
  const sel = read("src/features/tracking/components/LiveBusMap.tsx");
  assert.match(sel, /return <OsmBusMap/);
});

test("no screen imports react-native-maps directly (all maps go through the engine selector)", () => {
  for (const f of ["src/app/(driver)/active-trip.tsx", "src/features/tracking/components/TripTrackingView.tsx", "src/features/tracking/components/OsmBusMap.tsx"]) {
    assert.doesNotMatch(read(f), /from "react-native-maps"/, f);
  }
});

test("background location never claims 'on' in Expo Go and never calls its APIs there", () => {
  const bg = read("src/services/location/background-location.ts");
  assert.match(bg, /IS_EXPO_GO\s*=\s*Constants\.executionEnvironment === ExecutionEnvironment\.StoreClient/);
  assert.match(bg, /if \(IS_EXPO_GO\) return false;/);
  assert.match(read("src/features/tracking/hooks/useDriverLocationBroadcaster.ts"), /setBackground\(started \? "on" : "off"\)/);
});

test("driver GPS falls back to REST when the live socket fails server-side or never acks", () => {
  const hook = read("src/features/tracking/hooks/useDriverLocationBroadcaster.ts");
  assert.match(hook, /e\.code === "INTERNAL_ERROR"/);
  assert.match(hook, /restUntil/);
  assert.match(hook, /sendRest\(lastPayload\)/);
});

test("map tiles fall back to other providers instead of staying grey", () => {
  assert.match(read("src/features/tracking/map/useTileProvider.ts"), /Switched to/);
  assert.match(read("src/config/map.ts"), /buildTileProviders/);
  assert.doesNotMatch(read("src/features/tracking/map/OsmMapView.tsx"), /tilesBroken/);
});

const tabNames = (file: string) => [...read(file).matchAll(/<Tabs\.Screen name="(\w+)"/g)].map((m) => m[1]);

test("passenger navigation is exactly Home, Explore, Track, Profile", () => {
  assert.deepEqual(tabNames("src/app/(passenger)/(tabs)/_layout.tsx"), ["index", "explore", "track", "profile"]);
  for (const f of ["trips", "buses", "notifications"]) assert.equal(existsSync(new URL(`../src/app/(passenger)/(tabs)/${f}.tsx`, import.meta.url)), false, `${f} tab came back`);
});

test("driver navigation is exactly Dashboard, Trips, Bus, Profile; active trip is a full screen", () => {
  assert.deepEqual(tabNames("src/app/(driver)/(tabs)/_layout.tsx"), ["index", "trips", "bus", "profile"]);
  assert.equal(existsSync(new URL("../src/app/(driver)/active-trip.tsx", import.meta.url)), true);
  assert.equal(existsSync(new URL("../src/app/(driver)/(tabs)/history.tsx", import.meta.url)), false);
});

test("start/complete trip use slide-to-confirm (no accidental or duplicate taps)", () => {
  const card = read("src/features/driver/components/DriverTripCard.tsx");
  assert.match(card, /<SlideToConfirm[^>]*onConfirm=\{\(\) => startTrip\(trip\.id\)\}/);
  assert.match(card, /<SlideToConfirm[^>]*onConfirm=\{\(\) => completeTrip\(trip\.id\)\}/);
});

test("recommendations are labelled as a client-side baseline, never as AI/prediction", () => {
  assert.match(read("src/features/recommend/recommend.logic.ts"), /CLIENT-SIDE BASELINE/);
  assert.match(read("src/app/(passenger)/(tabs)/explore.tsx"), /not a prediction/);
});

test("occupancy editor locks (and says why) when the backend lacks the endpoint", () => {
  assert.match(read("src/features/driver/components/OccupancyEditor.tsx"), /occupancySupported !== false/);
  assert.match(read("src/features/driver/DriverSessionProvider.tsx"), /isEndpointMissing/);
});
