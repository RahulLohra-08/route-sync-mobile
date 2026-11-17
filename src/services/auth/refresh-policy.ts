// src/services/auth/refresh-policy.ts - pure decision logic (unit-tested).
//
// The backend has no custom authentication entry point and its JWT filter lets
// an expired token fall through unauthenticated, so Spring answers a protected
// request with 403 (not 401) in that case. Treat both as "maybe expired".

/** Refresh slightly BEFORE expiry so a request never races the deadline. */
export const EXPIRY_SKEW_MS = 60_000;

export const isTokenExpiring = (expMs: number | null, now: number): boolean =>
  expMs !== null && expMs - now <= EXPIRY_SKEW_MS;

/**
 * After a failed response: should we refresh the token and retry once?
 *  401 -> yes (explicit "unauthenticated").
 *  403 -> only if the token we sent had already expired (a real 403 for a
 *         wrong role must NOT trigger a refresh loop).
 */
export function shouldRefreshAfter(
  status: number | undefined,
  sentTokenExpMs: number | null,
  now: number,
): boolean {
  if (status === 401) return true;
  if (status === 403) return sentTokenExpMs !== null && sentTokenExpMs <= now;
  return false;
}
