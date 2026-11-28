// src/features/auth/role-routing.ts
// Single source of truth for "which screens may this role see" (unit-tested).
import type { UserRole } from "./auth.types";

export type RoleGroup = "passenger" | "driver" | "admin";

/** Landing route after login / when a user opens a screen of another role. */
export function homeRouteFor(role: UserRole): string {
  switch (role) {
    case "DRIVER":
      return "/(driver)/(tabs)";
    case "ADMIN":
      return "/(admin)/(tabs)";
    default:
      return "/(passenger)/(tabs)";
  }
}

/** A role may only open its own route group. */
export function canAccessGroup(role: UserRole, group: RoleGroup): boolean {
  return role.toLowerCase() === group;
}
