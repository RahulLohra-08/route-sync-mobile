import test from "node:test";
import assert from "node:assert/strict";
import { canAccessGroup, homeRouteFor } from "../src/features/auth/role-routing.ts";

test("each role lands on its own tab group (ADMIN never on passenger screens)", () => {
  assert.equal(homeRouteFor("PASSENGER"), "/(passenger)/(tabs)");
  assert.equal(homeRouteFor("DRIVER"), "/(driver)/(tabs)");
  assert.equal(homeRouteFor("ADMIN"), "/(admin)/(tabs)");
});
test("a role can open only its own group", () => {
  assert.equal(canAccessGroup("PASSENGER", "passenger"), true);
  assert.equal(canAccessGroup("PASSENGER", "driver"), false);
  assert.equal(canAccessGroup("PASSENGER", "admin"), false);
  assert.equal(canAccessGroup("DRIVER", "passenger"), false);
  assert.equal(canAccessGroup("DRIVER", "admin"), false);
  assert.equal(canAccessGroup("ADMIN", "driver"), false);
  assert.equal(canAccessGroup("ADMIN", "admin"), true);
});
