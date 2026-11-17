// src/features/recommend/recommend.logic.ts
//
// CLIENT-SIDE BASELINE RANKING - NOT a backend recommendation and NOT a prediction.
// (The backend has no recommendation endpoint; see docs/MISSING_ENDPOINTS.md.)
// It orders buses that are actually running or scheduled, using only real fields,
// and every point of the score is explained in `reasons` so the UI can show it.
import type { BusEntry } from "@/features/buses/busStatus";
import type { RouteResponse, StopResponse } from "@/features/passenger/passenger.types";
import { delayLabel, occupancyInfo, startDelayMinutes } from "../trips/trip.metrics.ts";
import { norm } from "../explore/search.logic.ts";

export interface Recommendation { entry: BusEntry; score: number; reasons: string[]; destinationMatch: "end" | "stop" | "none" }

export interface RecommendInput {
  entries: BusEntry[];
  /** What the passenger typed as destination (may be empty). */
  destination: string;
  stopsByRoute: Map<string, StopResponse[]>;
  /** Backend ETA minutes per trip id, only for trips we really asked the server about. */
  etaMinutesByTrip?: Map<string, number>;
}

function destinationMatch(route: RouteResponse | null, stops: StopResponse[] | undefined, q: string): "end" | "stop" | "none" {
  if (!route || !q) return "none";
  if (norm(route.endLocation).includes(q) || norm(route.routeName).includes(q)) return "end";
  return stops?.some((s) => norm(s.stopName).includes(q)) ? "stop" : "none";
}

export function recommendBuses({ entries, destination, stopsByRoute, etaMinutesByTrip }: RecommendInput): Recommendation[] {
  const q = norm(destination);
  const out: Recommendation[] = [];

  for (const entry of entries) {
    const { trip, route, state } = entry;
    if (!trip || (state !== "live" && state !== "boarding" && state !== "scheduled")) continue; // only buses you can actually ride
    const occ = occupancyInfo(trip.currentOccupancy, trip.totalSeats);
    if (occ.level === "full") continue;

    const match = destinationMatch(route, stopsByRoute.get(trip.routeId), q);
    if (q && match === "none") continue; // cannot get you there

    let score = 0;
    const reasons: string[] = [];

    if (q) {
      score += match === "end" ? 35 : 25;
      reasons.push(match === "end" ? `Route ends at / is named for "${destination.trim()}"` : `Stops at "${destination.trim()}"`);
    }
    if (state === "live") { score += 30; reasons.push("Running now (live GPS)"); }
    else if (state === "boarding") { score += 25; reasons.push("Boarding now"); }
    else { score += 12; reasons.push("Scheduled, not started yet"); }

    const eta = etaMinutesByTrip?.get(trip.id);
    if (eta != null) { score += Math.round(25 * (1 - Math.min(eta, 60) / 60)); reasons.push(`About ${Math.round(eta)} min to your stop (server estimate)`); }

    const delay = startDelayMinutes(trip);
    const d = delayLabel(delay);
    if (delay !== null) { score += d.tone === "ok" ? 6 : d.tone === "warn" ? 0 : -8; reasons.push(d.text); }

    if (occ.level === "low") { score += 12; reasons.push(`${occ.label} (${occ.seatsLeft} of ${trip.totalSeats} seats free)`); }
    else if (occ.level === "moderate") { score += 5; reasons.push(`${occ.label} (${occ.seatsLeft} seats free)`); }
    else if (occ.level === "high") { score -= 4; reasons.push(`${occ.label} (${occ.seatsLeft} seats free)`); }

    out.push({ entry, score, reasons, destinationMatch: match });
  }
  return out.sort((a, b) => b.score - a.score);
}
