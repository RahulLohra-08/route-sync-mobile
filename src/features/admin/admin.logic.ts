// src/features/admin/admin.logic.ts - pure helpers (unit-tested).
import type { BusResponse, TripResponse } from "@/features/passenger/passenger.types";
import type { TripTrackingSnapshot } from "@/features/tracking/tracking.types";

/**
 * ADMIN cannot call the passenger-only /tracking snapshot endpoint, so we build
 * the same shape from the admin trip. The admin trip has no speed/heading and no
 * server freshness verdict, so:
 *  - speed/heading/accuracy are null (live STOMP frames fill them in), and
 *  - locationFresh is FALSE on purpose: the first live frame (<= ~12 s) flips it
 *    to "live". Showing "stale" briefly is honest; guessing "fresh" is not.
 */
export function tripToSnapshot(t: TripResponse): TripTrackingSnapshot {
  const available = t.currentLatitude != null && t.currentLongitude != null;
  return {
    tripId: t.id,
    status: t.status as TripTrackingSnapshot["status"],
    busId: t.busId,
    busNumber: t.busNumber,
    routeId: t.routeId,
    routeCode: t.routeCode,
    latitude: t.currentLatitude,
    longitude: t.currentLongitude,
    speed: null,
    heading: null,
    accuracy: null,
    lastLocationUpdate: t.lastLocationUpdate ?? null,
    locationAvailable: available,
    locationFresh: false,
  };
}

export interface TripSummary {
  live: number;
  boarding: number;
  scheduled: number;
  completed: number;
  cancelled: number;
  total: number;
}

export function summarizeTrips(trips: TripResponse[]): TripSummary {
  const s: TripSummary = { live: 0, boarding: 0, scheduled: 0, completed: 0, cancelled: 0, total: trips.length };
  for (const t of trips) {
    if (t.status === "IN_PROGRESS") s.live++;
    else if (t.status === "BOARDING") s.boarding++;
    else if (t.status === "SCHEDULED") s.scheduled++;
    else if (t.status === "COMPLETED") s.completed++;
    else if (t.status === "CANCELLED") s.cancelled++;
  }
  return s;
}

export function summarizeBuses(buses: BusResponse[]) {
  const out = { active: 0, maintenance: 0, inactive: 0, total: buses.length };
  for (const b of buses) {
    if (b.status === "MAINTENANCE") out.maintenance++;
    else if (b.status === "INACTIVE") out.inactive++;
    else out.active++;
  }
  return out;
}

export type AdminTripFilter = "ALL" | "LIVE" | "BOARDING" | "SCHEDULED" | "DONE";

export function filterTrips(trips: TripResponse[], filter: AdminTripFilter, query: string): TripResponse[] {
  const q = query.trim().toLowerCase();
  return trips
    .filter((t) =>
      filter === "ALL" ? true
      : filter === "LIVE" ? t.status === "IN_PROGRESS"
      : filter === "BOARDING" ? t.status === "BOARDING"
      : filter === "SCHEDULED" ? t.status === "SCHEDULED"
      : t.status === "COMPLETED" || t.status === "CANCELLED")
    .filter((t) => !q || [t.busNumber, t.registrationNumber, t.routeCode, t.routeName, t.driverName, t.employeeCode]
      .some((v) => v?.toLowerCase().includes(q)));
}

/** Live first, then boarding, scheduled by start time, finished last (newest first). */
export function sortTripsForAdmin(trips: TripResponse[]): TripResponse[] {
  const rank: Record<string, number> = { IN_PROGRESS: 0, BOARDING: 1, SCHEDULED: 2, COMPLETED: 3, CANCELLED: 3 };
  return [...trips].sort((a, b) => {
    const ra = rank[a.status] ?? 4, rb = rank[b.status] ?? 4;
    if (ra !== rb) return ra - rb;
    const cmp = a.scheduledStartTime.localeCompare(b.scheduledStartTime); // ISO strings sort chronologically
    return ra >= 3 ? -cmp : cmp;
  });
}
