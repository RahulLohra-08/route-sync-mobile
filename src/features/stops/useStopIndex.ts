// src/features/stops/useStopIndex.ts
//
// The backend exposes stops only PER ROUTE (GET /routes/{id}/stops/active); there is no
// global stop list, stop search or "nearby" endpoint (see docs/MISSING_ENDPOINTS.md).
// So the app builds a stop index on the phone: all active routes, then each route's
// stops (4 requests at a time), cached for 5 minutes. Search and "nearby stops" run on it.
import { useCallback, useEffect, useMemo, useState } from "react";
import type { IndexedStop } from "@/features/explore/search.logic";
import { passengerApi } from "@/features/passenger/passenger.api";
import type { RouteResponse, StopResponse } from "@/features/passenger/passenger.types";
import { getApiErrorMessage } from "@/services/api/api-client";

const TTL_MS = 5 * 60_000;
let cache: { at: number; routes: RouteResponse[]; stops: IndexedStop[] } | null = null;

async function loadAll() {
  const routes = await passengerApi.getActiveRoutes();
  const stops: IndexedStop[] = [];
  const queue = [...routes];
  const worker = async () => {
    for (let r = queue.shift(); r; r = queue.shift()) {
      try {
        (await passengerApi.getRouteStops(r.id)).forEach((s) => stops.push({ stop: s, route: r }));
      } catch { /* one route failing must not blank the index */ }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return { at: Date.now(), routes, stops };
}

export function useStopIndex(enabled = true) {
  const [state, setState] = useState(cache);
  const [loading, setLoading] = useState(enabled && !cache);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (force = false) => {
    if (!force && cache && Date.now() - cache.at < TTL_MS) { setState(cache); setLoading(false); return; }
    setLoading(true);
    try {
      cache = await loadAll();
      setState(cache);
      setError(null);
    } catch (e) {
      setError(getApiErrorMessage(e, "Could not load routes and stops."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (enabled) void load(); }, [enabled, load]);

  const stopsByRoute = useMemo(() => {
    const m = new Map<string, StopResponse[]>();
    state?.stops.forEach(({ stop }) => m.set(stop.routeId, [...(m.get(stop.routeId) ?? []), stop]));
    m.forEach((list, k) => m.set(k, [...list].sort((a, b) => a.stopOrder - b.stopOrder)));
    return m;
  }, [state]);

  return { routes: state?.routes ?? [], stops: state?.stops ?? [], stopsByRoute, loading, error, reload: () => load(true) };
}
