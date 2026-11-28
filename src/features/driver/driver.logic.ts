// src/features/driver/driver.logic.ts - pure (unit-tested).

/**
 * Did the server say "this endpoint doesn't exist" (older backend without the occupancy patch)
 * as opposed to "that trip doesn't exist"? Spring answers an unmapped path with 404
 * ("No static resource ...") or 405; a real missing trip carries a trip-specific message.
 */
export function isEndpointMissing(status: number | undefined, message?: string | null): boolean {
  if (status === 405) return true;
  if (status === 404) return !message || /no (static )?resource|no endpoint|no handler|not mapped/i.test(message);
  return false;
}

export type GpsIndicatorState = "off" | "starting" | "sharing" | "unconfirmed" | "problem" | "permission";

export function gpsIndicatorState(g: {
  tripRunning: boolean;
  phase: string;
  permission: string;
  problem: string | null;
  unconfirmed: boolean;
  lastConfirmedAt: number | null;
}): GpsIndicatorState {
  if (!g.tripRunning) return "off";
  if (g.permission === "denied" || g.permission === "blocked" || g.permission === "services-off") return "permission";
  if (g.problem) return "problem";
  if (g.phase === "starting" || g.phase === "idle" || g.phase === "permission-needed") return "starting";
  if (g.unconfirmed) return "unconfirmed";
  return g.lastConfirmedAt ? "sharing" : "starting"; // never "sharing" before the server confirmed a point
}

/** Clamp a seat count to 0..total. */
export const clampSeats = (n: number, total: number) => Math.max(0, Math.min(total, Math.round(n)));
