// src/features/admin/useAdminData.ts
// Loads trips, buses, routes and drivers in parallel. One failing resource does
// not blank the whole dashboard (allSettled) - each section reports its own error.
import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { passengerApi } from "@/features/passenger/passenger.api";
import type { BusResponse, RouteResponse, TripResponse } from "@/features/passenger/passenger.types";
import type { DriverProfile } from "@/features/profile/profile.api";
import { getApiErrorMessage } from "@/services/api/api-client";
import { adminApi } from "./admin.api";

type Section = "trips" | "buses" | "routes" | "drivers";

/** Quiet refresh while a dashboard tab is focused (stops when it loses focus). */
const POLL_MS = 30_000;

export function useAdminData() {
  const [trips, setTrips] = useState<TripResponse[]>([]);
  const [buses, setBuses] = useState<BusResponse[]>([]);
  const [routes, setRoutes] = useState<RouteResponse[]>([]);
  const [drivers, setDrivers] = useState<DriverProfile[]>([]);
  const [errors, setErrors] = useState<Partial<Record<Section, string>>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const inFlight = useRef(false);

  const load = useCallback(async (mode: "initial" | "pull" | "poll") => {
    if (inFlight.current) return; // never overlap requests
    inFlight.current = true;
    if (mode === "pull") setRefreshing(true);
    const [t, b, r, d] = await Promise.allSettled([
      adminApi.getTrips(), passengerApi.getBuses(), adminApi.getRoutes(), adminApi.getDrivers(),
    ]);
    const next: Partial<Record<Section, string>> = {};
    if (t.status === "fulfilled") setTrips(t.value); else next.trips = getApiErrorMessage(t.reason, "Could not load trips.");
    if (b.status === "fulfilled") setBuses(b.value); else next.buses = getApiErrorMessage(b.reason, "Could not load buses.");
    if (r.status === "fulfilled") setRoutes(r.value); else next.routes = getApiErrorMessage(r.reason, "Could not load routes.");
    if (d.status === "fulfilled") setDrivers(d.value); else next.drivers = getApiErrorMessage(d.reason, "Could not load drivers.");
    setErrors(next);
    setLoading(false);
    setRefreshing(false);
    inFlight.current = false;
  }, []);

  useEffect(() => { void load("initial"); }, [load]);

  useFocusEffect(
    useCallback(() => {
      const id = setInterval(() => void load("poll"), POLL_MS);
      return () => clearInterval(id);
    }, [load]),
  );

  return { trips, buses, routes, drivers, errors, loading, refreshing, refresh: () => load("pull"), reload: () => load("initial") };
}
