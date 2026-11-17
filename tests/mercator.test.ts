import test from "node:test";
import assert from "node:assert/strict";
import { cameraAt, fitBounds, lngLatToUV, metersPerPixel, panCamera, project, uvToLngLat, visibleTiles, withZoom } from "../src/features/tracking/map/mercator.ts";

const RANCHI = { latitude: 23.3441, longitude: 85.3096 };
const VP = { width: 400, height: 800, bottomInset: 300 };
const near = (a: number, b: number, e = 1e-6) => Math.abs(a - b) <= e;

test("lng/lat <-> world round trip", () => {
  const { u, v } = lngLatToUV(RANCHI.longitude, RANCHI.latitude);
  const back = uvToLngLat(u, v);
  assert.ok(near(back.lng, RANCHI.longitude, 1e-9) && near(back.lat, RANCHI.latitude, 1e-9));
});

test("tile index matches the standard slippy-map formula (independent implementation)", () => {
  const z = 10, n = 2 ** z;
  const refX = Math.floor(((RANCHI.longitude + 180) / 360) * n);
  const refY = Math.floor(((1 - Math.asinh(Math.tan((RANCHI.latitude * Math.PI) / 180)) / Math.PI) / 2) * n);
  const tiles = visibleTiles(cameraAt(RANCHI.longitude, RANCHI.latitude, z), VP, "{z}/{x}/{y}");
  assert.ok(tiles.some((t) => t.url === `${z}/${refX}/${refY}`), `expected tile ${z}/${refX}/${refY}`);
});

test("camera centre projects to the centre of the visible area (above the sheet)", () => {
  const cam = cameraAt(RANCHI.longitude, RANCHI.latitude, 15);
  const p = project(RANCHI.longitude, RANCHI.latitude, cam, VP);
  assert.ok(near(p.x, 200, 1e-6) && near(p.y, (800 - 300) / 2, 1e-6));
});

test("panning by (dx,dy) moves every projected point by exactly (dx,dy)", () => {
  const cam = cameraAt(RANCHI.longitude, RANCHI.latitude, 14);
  const before = project(85.32, 23.35, cam, VP);
  const after = project(85.32, 23.35, panCamera(cam, 37, -21), VP);
  assert.ok(near(after.x - before.x, 37, 1e-6) && near(after.y - before.y, -21, 1e-6));
});

test("visible tiles cover the whole viewport at integer and fractional zoom", () => {
  for (const zoom of [3, 12, 15.4, 16.9]) {
    const tiles = visibleTiles(cameraAt(RANCHI.longitude, RANCHI.latitude, zoom), VP, "{z}/{x}/{y}");
    assert.ok(tiles.length > 0 && tiles.length <= 40);
    const minL = Math.min(...tiles.map((t) => t.left)), maxR = Math.max(...tiles.map((t) => t.left + t.size));
    const minT = Math.min(...tiles.map((t) => t.top)), maxB = Math.max(...tiles.map((t) => t.top + t.size));
    assert.ok(minL <= 0 && maxR >= VP.width && minT <= 0 && maxB >= VP.height, `gap at zoom ${zoom}`);
  }
});

test("fractional zoom scales tile size between ~181 and ~362 px", () => {
  const sizes = [14.0, 14.49, 14.51, 14.99].map((z) => visibleTiles(cameraAt(85, 23, z), VP, "{x}")[0].size);
  for (const s of sizes) assert.ok(s >= 180 && s <= 363, String(s));
});

test("world wraps horizontally in tile URLs (no negative / overflow x)", () => {
  const tiles = visibleTiles({ u: 0.001, v: 0.5, zoom: 5 }, { width: 900, height: 600 }, "{x}");
  assert.ok(tiles.every((t) => Number(t.url) >= 0 && Number(t.url) < 32));
});

test("fitBounds keeps both points inside the visible area", () => {
  const stop = { latitude: 23.36, longitude: 85.33 };
  const cam = fitBounds([RANCHI, stop], VP, 60)!;
  for (const p of [RANCHI, stop]) {
    const px = project(p.longitude, p.latitude, cam, VP);
    assert.ok(px.x >= 59 && px.x <= VP.width - 59 && px.y >= 59 && px.y <= VP.height - VP.bottomInset - 59, JSON.stringify(px));
  }
});

test("fitBounds on one point centres it at max zoom; empty input gives null", () => {
  const cam = fitBounds([RANCHI], VP, 60, 16)!;
  assert.equal(cam.zoom, 16);
  assert.equal(fitBounds([], VP), null);
});

test("zoom is clamped and metres-per-pixel halves each zoom level", () => {
  assert.equal(withZoom(cameraAt(85, 23, 10), 99).zoom, 19);
  assert.equal(withZoom(cameraAt(85, 23, 10), -4).zoom, 2);
  assert.ok(near(metersPerPixel(23, 10) / metersPerPixel(23, 11), 2, 1e-9));
});
