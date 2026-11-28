// src/features/tracking/map/useTileProvider.ts
//
// Chooses which tile provider the map uses. If the first one produces no
// tiles, it probes the server (HTTP status of tile 0/0/0), records WHY, and
// moves to the next provider. Status is also published to a tiny store so the
// "Connection details" panel can show it.
import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { TILE_PROVIDERS } from "@/config/map";
import { describeTileFailure, tileUrl, type TileProvider } from "./tile-provider";

// ---------------------------------------------------------------- status store
export interface TileStatus { providerName: string; notice: string | null; exhausted: boolean }
let status: TileStatus = { providerName: TILE_PROVIDERS[0].name, notice: null, exhausted: false };
const listeners = new Set<() => void>();
const publish = (next: Partial<TileStatus>) => { status = { ...status, ...next }; listeners.forEach((l) => l()); };
export const useTileStatus = () =>
  useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => status);

// ----------------------------------------------------------------------- probe
async function probe(p: TileProvider): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(tileUrl(p.url, 0, 0, 0), { headers: { "User-Agent": "RouteSync-Mobile/1.0" }, signal: ctrl.signal });
    return describeTileFailure({ status: res.status });
  } catch {
    return describeTileFailure({ networkError: true });
  } finally {
    clearTimeout(timer);
  }
}

// ------------------------------------------------------------------------ hook
export function useTileProvider() {
  const [index, setIndex] = useState(0);
  const [banner, setBanner] = useState<string | null>(null);
  const indexRef = useRef(0);
  const stats = useRef({ ok: 0, fail: 0, switching: false });
  const provider = TILE_PROVIDERS[Math.min(index, TILE_PROVIDERS.length - 1)];

  const handleFailure = useCallback(async () => {
    const i = indexRef.current;
    const failed = TILE_PROVIDERS[i];
    const reason = await probe(failed);
    const next = TILE_PROVIDERS[i + 1];
    const text = `${failed.name} map tiles failed: ${reason}.${next ? ` Switched to ${next.name}.` : " No other map source is available."}`;
    setBanner(text);
    if (next) {
      indexRef.current = i + 1;
      stats.current = { ok: 0, fail: 0, switching: false };
      setIndex(i + 1);
      publish({ providerName: next.name, notice: text, exhausted: false });
    } else {
      stats.current.switching = false;
      publish({ notice: text, exhausted: true });
    }
  }, []);

  const onLoad = useCallback(() => {
    const s = stats.current;
    s.ok++;
    if (s.ok === 1) { setBanner(null); if (status.exhausted) publish({ exhausted: false }); }
  }, []);

  const onError = useCallback(() => {
    const s = stats.current;
    s.fail++;
    if (s.ok === 0 && s.fail >= 3 && !s.switching) { s.switching = true; void handleFailure(); }
  }, [handleFailure]);

  return { provider, banner, onLoad, onError };
}
