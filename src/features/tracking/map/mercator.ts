// src/features/tracking/map/mercator.ts
//
// Pure Web-Mercator / "slippy map" math (no React, unit-tested). A camera is a
// point in normalised world coordinates (u,v in [0,1]) plus a (fractional) zoom.
// World size in pixels at zoom z is 256 * 2^z. Tiles are fetched at the nearest
// integer level and scaled, so pinch-zoom is smooth.
export const TILE = 256;
export const MIN_ZOOM = 2;
export const MAX_ZOOM = 19;
const MAX_LAT = 85.0511287798;

export interface Camera { u: number; v: number; zoom: number }
export interface Viewport { width: number; height: number; /** px covered by a bottom sheet */ bottomInset?: number }
export interface TileSpec { key: string; url: string; left: number; top: number; size: number }

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const worldSize = (zoom: number) => TILE * 2 ** zoom;
/** Camera centre is the centre of the VISIBLE area (above any bottom sheet). */
const centreY = (vp: Viewport) => (vp.height - (vp.bottomInset ?? 0)) / 2;

export function lngLatToUV(lng: number, lat: number): { u: number; v: number } {
  const phi = (clamp(lat, -MAX_LAT, MAX_LAT) * Math.PI) / 180;
  return {
    u: (lng + 180) / 360,
    v: (1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2,
  };
}

export function uvToLngLat(u: number, v: number): { lng: number; lat: number } {
  const n = Math.PI * (1 - 2 * v);
  return { lng: u * 360 - 180, lat: (Math.atan(Math.sinh(n)) * 180) / Math.PI };
}

export function cameraAt(lng: number, lat: number, zoom: number): Camera {
  const { u, v } = lngLatToUV(lng, lat);
  return { u, v, zoom: clamp(zoom, MIN_ZOOM, MAX_ZOOM) };
}

/** Pixel position of a coordinate relative to the viewport's top-left. */
export function project(lng: number, lat: number, cam: Camera, vp: Viewport): { x: number; y: number } {
  const { u, v } = lngLatToUV(lng, lat);
  let du = u - cam.u;
  if (du > 0.5) du -= 1; // shortest way round the antimeridian
  if (du < -0.5) du += 1;
  const ws = worldSize(cam.zoom);
  return { x: du * ws + vp.width / 2, y: (v - cam.v) * ws + centreY(vp) };
}

/** Drag by (dx, dy) screen pixels. */
export function panCamera(cam: Camera, dx: number, dy: number): Camera {
  const ws = worldSize(cam.zoom);
  let u = cam.u - dx / ws;
  u = ((u % 1) + 1) % 1;
  return { ...cam, u, v: clamp(cam.v - dy / ws, 0, 1) };
}

export const withZoom = (cam: Camera, zoom: number): Camera => ({ ...cam, zoom: clamp(zoom, MIN_ZOOM, MAX_ZOOM) });

/** Tiles covering the viewport (positions in viewport px). */
export function visibleTiles(cam: Camera, vp: Viewport, template: string, maxTiles = 40): TileSpec[] {
  if (vp.width <= 0 || vp.height <= 0) return [];
  const zi = clamp(Math.round(cam.zoom), MIN_ZOOM, MAX_ZOOM);
  const size = TILE * 2 ** (cam.zoom - zi); // displayed size of one tile
  const ws = worldSize(cam.zoom);
  const leftWorld = cam.u * ws - vp.width / 2;
  const topWorld = cam.v * ws - centreY(vp);
  const n = 2 ** zi;
  const tx0 = Math.floor(leftWorld / size), tx1 = Math.floor((leftWorld + vp.width) / size);
  const ty0 = Math.max(0, Math.floor(topWorld / size)), ty1 = Math.min(n - 1, Math.floor((topWorld + vp.height) / size));
  const out: TileSpec[] = [];
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      const wrapped = ((tx % n) + n) % n;
      out.push({
        key: `${zi}/${wrapped}/${ty}@${tx}`,
        url: template.replace("{z}", String(zi)).replace("{x}", String(wrapped)).replace("{y}", String(ty)),
        left: tx * size - leftWorld,
        top: ty * size - topWorld,
        size,
      });
      if (out.length >= maxTiles) return out;
    }
  }
  return out;
}

/** Camera that shows every point inside the visible area with `padding` px around. */
export function fitBounds(
  points: { latitude: number; longitude: number }[],
  vp: Viewport,
  padding = 60,
  maxZoom = 17,
): Camera | null {
  if (points.length === 0 || vp.width <= 0) return null;
  const uv = points.map((p) => lngLatToUV(p.longitude, p.latitude));
  const [umin, umax] = [Math.min(...uv.map((p) => p.u)), Math.max(...uv.map((p) => p.u))];
  const [vmin, vmax] = [Math.min(...uv.map((p) => p.v)), Math.max(...uv.map((p) => p.v))];
  const availW = Math.max(1, vp.width - 2 * padding);
  const availH = Math.max(1, vp.height - (vp.bottomInset ?? 0) - 2 * padding);
  const du = umax - umin, dv = vmax - vmin;
  const zoomFor = (d: number, avail: number) => (d <= 0 ? maxZoom : Math.log2(avail / (d * TILE)));
  const zoom = clamp(Math.min(zoomFor(du, availW), zoomFor(dv, availH), maxZoom), MIN_ZOOM, maxZoom);
  return { u: (umin + umax) / 2, v: (vmin + vmax) / 2, zoom };
}

/** Metres represented by one pixel at this latitude/zoom (for accuracy circles). */
export const metersPerPixel = (lat: number, zoom: number) =>
  (40_075_016.686 * Math.cos((lat * Math.PI) / 180)) / worldSize(zoom);
