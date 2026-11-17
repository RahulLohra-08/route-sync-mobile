// src/config/map.ts
//
// Which map renders live tracking.
//   EXPO_PUBLIC_MAP_ENGINE=osm     (default) key-free OpenStreetMap tiles drawn in JS - no Google key,
//                                  billing, SHA-1 or native rebuild needed.
//   EXPO_PUBLIC_MAP_ENGINE=google  react-native-maps + Google Maps SDK (needs a valid key and a native build).
//
// EXPO_PUBLIC_TILE_URL lets you switch tile provider without code changes, e.g.
//   https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}.png?key=YOUR_KEY
// The public tile.openstreetmap.org server is fine for development and light use only
// (OSM tile usage policy); use a commercial/self-hosted provider for production traffic.
export const MAP_ENGINE: "osm" | "google" =
  process.env.EXPO_PUBLIC_MAP_ENGINE === "google" ? "google" : "osm";

import { buildTileProviders } from "@/features/tracking/map/tile-provider";

const built = buildTileProviders(process.env.EXPO_PUBLIC_TILE_URL, process.env.EXPO_PUBLIC_TILE_ATTRIBUTION);
if (built.warning && __DEV__) console.warn(`[map] ${built.warning}`);

/** Tried in order: your EXPO_PUBLIC_TILE_URL first (if valid), then OpenStreetMap, then CARTO. */
export const TILE_PROVIDERS = built.providers;
export const TILE_URL: string = TILE_PROVIDERS[0].url;
export const TILE_ATTRIBUTION: string = TILE_PROVIDERS[0].attribution;
