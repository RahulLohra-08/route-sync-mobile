// src/features/trips/trip.metrics.ts - pure helpers (unit-tested).
// Everything here is derived ONLY from fields the backend returns; nothing is predicted.
import type { TripResponse } from "@/features/passenger/passenger.types";
import { parseServerTime } from "../tracking/tracking.logic.ts";
import type { TripEta } from "@/features/tracking/tracking.types";

/**
 * Minutes the trip actually started after its scheduled start (negative = early).
 * Both timestamps come from the server, so timezone differences cancel out.
 * null until the trip has started.
 */
export function startDelayMinutes(t: Pick<TripResponse, "scheduledStartTime" | "actualStartTime">): number | null {
  const s = parseServerTime(t.scheduledStartTime);
  const a = parseServerTime(t.actualStartTime);
  return s === null || a === null ? null : Math.round((a - s) / 60_000);
}

export function delayLabel(minutes: number | null): { text: string; tone: "ok" | "warn" | "bad" | "none" } {
  if (minutes === null) return { text: "Not started", tone: "none" };
  if (minutes <= 2) return { text: minutes < -2 ? `Started ${-minutes} min early` : "Started on time", tone: "ok" };
  return { text: `Started ${minutes} min late`, tone: minutes > 10 ? "bad" : "warn" };
}

/**
 * Time on the road as of the LAST GPS point (server time minus server time, so it
 * is immune to phone/server timezone differences). null until both exist.
 */
export function onRoadMinutes(actualStartTime?: string | null, lastLocationUpdate?: string | null): number | null {
  const a = parseServerTime(actualStartTime);
  const l = parseServerTime(lastLocationUpdate);
  return a === null || l === null ? null : Math.max(0, Math.round((l - a) / 60_000));
}

export type OccupancyLevel = "unknown" | "low" | "moderate" | "high" | "full";
export interface OccupancyInfo { level: OccupancyLevel; percent: number | null; seatsLeft: number | null; label: string }

/** UI thresholds (not data): <50% low, 50-79% moderate, >=80% high, all seats taken = full. */
export function occupancyInfo(occupied: number | null | undefined, total: number | null | undefined): OccupancyInfo {
  if (occupied == null || total == null || total <= 0 || occupied < 0) {
    return { level: "unknown", percent: null, seatsLeft: null, label: "Occupancy not reported" };
  }
  const taken = Math.min(occupied, total);
  const percent = Math.round((taken / total) * 100);
  const seatsLeft = total - taken;
  if (taken >= total) return { level: "full", percent: 100, seatsLeft: 0, label: "Full" };
  if (percent >= 80) return { level: "high", percent, seatsLeft, label: "Crowded" };
  if (percent >= 50) return { level: "moderate", percent, seatsLeft, label: "Filling up" };
  return { level: "low", percent, seatsLeft, label: "Plenty of seats" };
}

export type EtaQualityLevel = "good" | "approximate" | "low" | "unavailable";
export interface EtaQuality { level: EtaQualityLevel; label: string; detail: string }

/** How much to trust a backend ETA, judged from the fields the backend itself returns. */
export function etaQuality(eta: TripEta | null | undefined): EtaQuality {
  if (!eta || eta.etaMinutes == null) {
    return { level: "unavailable", label: "No estimate", detail: eta?.message || "The server could not calculate an arrival time right now." };
  }
  if (!eta.locationFresh) {
    return { level: "low", label: "Low confidence", detail: "The bus's GPS is stale, so this estimate may be out of date." };
  }
  if (eta.calculationMethod === "OSRM_ROAD_DISTANCE_AND_CURRENT_SPEED") {
    return { level: "good", label: "Good", detail: "Road distance and the bus's current speed, with fresh GPS." };
  }
  return { level: "approximate", label: "Approximate", detail: "Straight-line distance between stops and current speed (road routing unavailable)." };
}

/** Change versus the previous estimate, for "ETA changed by" displays. */
export function etaDelta(prev: number | null | undefined, next: number | null | undefined): number | null {
  return prev == null || next == null ? null : Math.round(next) - Math.round(prev);
}
