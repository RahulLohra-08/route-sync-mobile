// src/components/common/RoleGate.tsx
// Wraps a whole route group. Backend authorization is the real security
// boundary (every endpoint/STOMP destination checks the role); this gate stops
// a signed-in user from even rendering another role's screens (deep links,
// stale navigation state) and avoids a wall of 403s.
import { Redirect } from "expo-router";
import type { ReactNode } from "react";
import { canAccessGroup, homeRouteFor, type RoleGroup } from "@/features/auth/role-routing";
import { useAppSelector } from "@/store/hooks";

export function RoleGate({ group, children }: { group: RoleGroup; children: ReactNode }) {
  const { user, isAuthenticated, isInitialized } = useAppSelector((s) => s.auth);

  if (!isInitialized) return null;
  if (!isAuthenticated || !user) return <Redirect href="/(auth)/welcome" />;
  if (!canAccessGroup(user.role, group)) {
    return <Redirect href={homeRouteFor(user.role) as never} />;
  }
  return <>{children}</>;
}
