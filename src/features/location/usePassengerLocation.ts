// Passenger's current position (foreground only, one-shot). Used for "nearby buses/stops"
// and the "you are here" dot. Never sent to the server.
import * as Location from "expo-location";
import { useCallback, useEffect, useState } from "react";

export type PassengerLocationPermission = "unknown" | "granted" | "denied" | "blocked" | "services-off";
export interface PassengerPosition { latitude: number; longitude: number; accuracy: number | null }

export function usePassengerLocation() {
  const [permission, setPermission] = useState<PassengerLocationPermission>("unknown");
  const [position, setPosition] = useState<PassengerPosition | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchPosition = useCallback(async () => {
    setLoading(true);
    try {
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setPosition({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy });
    } catch { /* GPS temporarily unavailable: keep the previous fix */ } finally { setLoading(false); }
  }, []);

  const resolve = useCallback(async (ask: boolean) => {
    if (!(await Location.hasServicesEnabledAsync())) { setPermission("services-off"); return; }
    const res = ask ? await Location.requestForegroundPermissionsAsync() : await Location.getForegroundPermissionsAsync();
    if (res.status === "granted") { setPermission("granted"); await fetchPosition(); }
    else setPermission(res.canAskAgain ? "denied" : "blocked");
  }, [fetchPosition]);

  useEffect(() => { void resolve(false); }, [resolve]);

  return { permission, position, loading, request: () => resolve(true), refresh: () => resolve(false) };
}
