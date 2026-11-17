// Recent searches are a DEVICE-LOCAL convenience (there is no search-history endpoint).
// Stored per user id so another account on the same phone never sees them.
import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useState } from "react";
import { useAppSelector } from "@/store/hooks";
import { pushRecent } from "./search.logic";

export function useRecentSearches() {
  const userId = useAppSelector((s) => s.auth.user?.id);
  const key = userId ? `routesync.recent.${userId}` : null;
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    if (!key) { setRecent([]); return; }
    let cancelled = false;
    SecureStore.getItemAsync(key).then((v) => {
      if (cancelled || !v) return;
      try { const parsed: unknown = JSON.parse(v); if (Array.isArray(parsed)) setRecent(parsed.filter((x): x is string => typeof x === "string")); } catch { /* ignore bad data */ }
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [key]);

  const persist = useCallback((next: string[]) => {
    setRecent(next);
    if (key) (next.length ? SecureStore.setItemAsync(key, JSON.stringify(next)) : SecureStore.deleteItemAsync(key)).catch(() => undefined);
  }, [key]);

  const add = useCallback((q: string) => persist(pushRecent(recent, q)), [recent, persist]);
  const clear = useCallback(() => persist([]), [persist]);
  return { recent, add, clear };
}
