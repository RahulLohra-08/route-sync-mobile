// src/features/stops/stopIndex.logic.ts - pure (unit-tested).
import { haversineKm } from "../routes/geo.ts";
import type { IndexedStop } from "@/features/explore/search.logic";

export interface NearbyStop extends IndexedStop { distanceKm: number }

/** Closest stops first (straight-line distance from `from`), optionally one entry per stop name. */
export function nearestStops(stops: IndexedStop[], from: { latitude: number; longitude: number }, max = 5): NearbyStop[] {
  const seen = new Set<string>();
  return stops
    .map((s) => ({ ...s, distanceKm: haversineKm(from, s.stop) }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .filter((s) => { const k = s.stop.stopName.trim().toLowerCase(); return !seen.has(k) && !!seen.add(k); })
    .slice(0, max);
}
