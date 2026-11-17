// src/features/tracking/map/tile-provider.ts - pure logic (unit-tested, no React Native imports).

export interface TileProvider { id: string; name: string; url: string; attribution: string }

export const OSM: TileProvider = {
  id: "osm", name: "OpenStreetMap",
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: "© OpenStreetMap contributors",
};
export const CARTO: TileProvider = {
  id: "carto", name: "CARTO Voyager",
  url: "https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png",
  attribution: "© OpenStreetMap contributors © CARTO",
};

export const isValidTileTemplate = (url: string) => ["{z}", "{x}", "{y}"].every((t) => url.includes(t));
export const tileUrl = (template: string, z: number, x: number, y: number) =>
  template.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y));

export const hostOf = (url: string): string => {
  try { return new URL(url.replace(/\{[zxy]\}/g, "0")).host; } catch { return "unknown host"; }
};

/** Never show API keys/tokens (they live in tile URLs such as ...?key=SECRET). */
export const redactUrl = (url: string) => url.replace(/([?&](?:key|apikey|api_key|access_token|token)=)[^&]+/gi, "$1***");

/**
 * Ordered list: your configured provider (if its URL is valid) first, then
 * public fallbacks, so a bad URL/key degrades to a working map instead of grey.
 */
export function buildTileProviders(customUrl?: string, customAttribution?: string): { providers: TileProvider[]; warning: string | null } {
  const providers: TileProvider[] = [];
  let warning: string | null = null;
  const url = customUrl?.trim();
  if (url) {
    if (isValidTileTemplate(url)) {
      providers.push({ id: "custom", name: hostOf(url), url, attribution: customAttribution?.trim() || "© OpenStreetMap contributors" });
    } else {
      warning = "EXPO_PUBLIC_TILE_URL must contain {z}, {x} and {y}; it was ignored.";
    }
  }
  providers.push(OSM, CARTO);
  return { providers, warning };
}

/** Human explanation of why a tile request failed (from a probe of tile 0/0/0). */
export function describeTileFailure(r: { status?: number | null; networkError?: boolean }): string {
  if (r.networkError || r.status == null) return "cannot reach the tile server (no internet route from this phone, or it is blocked)";
  const s = r.status;
  if (s === 401 || s === 403) return `access denied (HTTP ${s}) - the API key is missing/invalid or not allowed for this app`;
  if (s === 404) return "tile URL not found (HTTP 404) - check the URL format";
  if (s === 429) return "rate limited (HTTP 429) - too many requests";
  if (s >= 500) return `tile server error (HTTP ${s})`;
  if (s >= 200 && s < 300) return `server reachable (HTTP ${s}) but the images could not be displayed`;
  return `unexpected response (HTTP ${s})`;
}
