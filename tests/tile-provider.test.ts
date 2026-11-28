import test from "node:test";
import assert from "node:assert/strict";
import { CARTO, OSM, buildTileProviders, describeTileFailure, hostOf, isValidTileTemplate, redactUrl, tileUrl } from "../src/features/tracking/map/tile-provider.ts";

test("template must contain {z} {x} {y}", () => {
  assert.equal(isValidTileTemplate("https://t/{z}/{x}/{y}.png"), true);
  assert.equal(isValidTileTemplate("https://t/{z}/{x}.png"), false);
  assert.equal(isValidTileTemplate("https://t/tiles.png"), false);
});
test("tileUrl substitutes placeholders", () => {
  assert.equal(tileUrl("https://t/{z}/{x}/{y}.png?key=k", 3, 5, 7), "https://t/3/5/7.png?key=k");
});
test("configured provider first, then OSM and CARTO fallbacks", () => {
  const { providers, warning } = buildTileProviders("https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}.png?key=SECRET", "© MapTiler");
  assert.deepEqual(providers.map((p) => p.id), ["custom", "osm", "carto"]);
  assert.equal(providers[0].name, "api.maptiler.com");
  assert.equal(providers[0].attribution, "© MapTiler");
  assert.equal(warning, null);
});
test("invalid configured URL is ignored with a warning (map still works)", () => {
  const { providers, warning } = buildTileProviders("https://api.maptiler.com/maps/streets-v2/tiles.png?key=X");
  assert.deepEqual(providers, [OSM, CARTO]);
  assert.match(warning ?? "", /\{z\}/);
});
test("no configuration -> OSM then CARTO", () => {
  assert.deepEqual(buildTileProviders().providers, [OSM, CARTO]);
  assert.deepEqual(buildTileProviders("  ").providers, [OSM, CARTO]);
});
test("API keys are never shown", () => {
  assert.equal(redactUrl("https://x/1.png?key=abc123&z=1"), "https://x/1.png?key=***&z=1");
  assert.equal(redactUrl("https://x/1.png?access_token=zzz"), "https://x/1.png?access_token=***");
  assert.equal(hostOf("https://api.maptiler.com/maps/{z}/{x}/{y}.png?key=k"), "api.maptiler.com");
});
test("failure descriptions point at the real cause", () => {
  assert.match(describeTileFailure({ status: 403 }), /API key/);
  assert.match(describeTileFailure({ status: 401 }), /access denied/);
  assert.match(describeTileFailure({ status: 404 }), /URL format/);
  assert.match(describeTileFailure({ status: 429 }), /rate limited/);
  assert.match(describeTileFailure({ status: 503 }), /server error/);
  assert.match(describeTileFailure({ networkError: true }), /internet/);
  assert.match(describeTileFailure({ status: 200 }), /reachable/);
  assert.equal(CARTO.id, "carto");
});
