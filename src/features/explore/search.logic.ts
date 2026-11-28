// src/features/explore/search.logic.ts - pure search over REAL loaded data (unit-tested).
import type { BusEntry } from "@/features/buses/busStatus";
import type { RouteResponse, StopResponse } from "@/features/passenger/passenger.types";

export interface IndexedStop { stop: StopResponse; route: RouteResponse | null }
export interface SearchData { buses: BusEntry[]; routes: RouteResponse[]; stops: IndexedStop[] }
export interface Hit<T> { item: T; score: number }
export interface SearchResults { buses: Hit<BusEntry>[]; routes: Hit<RouteResponse>[]; stops: Hit<IndexedStop>[] }

export const norm = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/\s+/g, " ").trim();

/** exact 100, prefix 80, word-prefix 65, substring 50, otherwise 0. */
export function fieldScore(field: string | null | undefined, q: string): number {
  const f = norm(field);
  if (!f || !q) return 0;
  if (f === q) return 100;
  if (f.startsWith(q)) return 80;
  if (f.split(/[\s,/-]+/).some((w) => w.startsWith(q))) return 65;
  return f.includes(q) ? 50 : 0;
}

const best = (fields: [string | null | undefined, number][], q: string) =>
  Math.max(0, ...fields.map(([f, w]) => fieldScore(f, q) * w));

export function searchAll(query: string, data: SearchData): SearchResults {
  const q = norm(query);
  const empty: SearchResults = { buses: [], routes: [], stops: [] };
  if (q.length < 1) return empty;
  const byScore = <T>(a: Hit<T>, b: Hit<T>) => b.score - a.score;

  const buses = data.buses
    .map((e) => ({ item: e, score: best([
      [e.bus.busNumber, 1], [e.bus.registrationNumber, 0.95], [e.route?.routeCode, 0.85],
      [e.route?.routeName, 0.8], [e.route?.endLocation, 0.8], [e.route?.startLocation, 0.7],
    ], q) }))
    .filter((h) => h.score > 0).sort(byScore);

  const routes = data.routes
    .map((r) => ({ item: r, score: best([[r.routeCode, 1], [r.routeName, 0.95], [r.endLocation, 0.9], [r.startLocation, 0.85]], q) }))
    .filter((h) => h.score > 0).sort(byScore);

  const stops = data.stops
    .map((s) => ({ item: s, score: best([[s.stop.stopName, 1], [s.stop.address, 0.6], [s.route?.routeCode, 0.4]], q) }))
    .filter((h) => h.score > 0).sort(byScore);

  return { buses, routes, stops };
}

/** Short list of distinct completions while typing. */
export function suggest(query: string, data: SearchData, max = 6): string[] {
  const q = norm(query);
  if (q.length < 1) return [];
  const r = searchAll(q, data);
  const labels: [string, number][] = [
    ...r.buses.slice(0, 3).map((h) => [h.item.bus.busNumber, h.score] as [string, number]),
    ...r.routes.slice(0, 3).map((h) => [h.item.routeName, h.score] as [string, number]),
    ...r.stops.slice(0, 4).map((h) => [h.item.stop.stopName, h.score] as [string, number]),
  ];
  const seen = new Set<string>();
  return labels.sort((a, b) => b[1] - a[1]).map(([l]) => l).filter((l) => {
    const k = norm(l);
    return k !== q && !seen.has(k) && !!seen.add(k);
  }).slice(0, max);
}

/** Newest first, case-insensitive de-duplication, ignores 1-char noise. */
export function pushRecent(list: string[], query: string, max = 6): string[] {
  const q = query.trim();
  if (q.length < 2) return list;
  return [q, ...list.filter((x) => norm(x) !== norm(q))].slice(0, max);
}
