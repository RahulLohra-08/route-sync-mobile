import test from "node:test";
import assert from "node:assert/strict";
import { EXPIRY_SKEW_MS, isTokenExpiring, shouldRefreshAfter } from "../src/services/auth/refresh-policy.ts";

const NOW = 1_000_000_000_000;
test("401 always triggers one refresh", () => {
  assert.equal(shouldRefreshAfter(401, null, NOW), true);
  assert.equal(shouldRefreshAfter(401, NOW + 3_600_000, NOW), true);
});
test("403 refreshes ONLY when the token we sent had already expired", () => {
  assert.equal(shouldRefreshAfter(403, NOW - 1, NOW), true);   // expired -> backend answered 403
  assert.equal(shouldRefreshAfter(403, NOW + 60_000, NOW), false); // valid token = genuine wrong-role 403
  assert.equal(shouldRefreshAfter(403, null, NOW), false);     // unknown expiry: don't loop
});
test("other statuses never refresh", () => {
  for (const s of [undefined, 200, 400, 404, 409, 500]) assert.equal(shouldRefreshAfter(s, NOW - 1, NOW), false);
});
test("proactive refresh window", () => {
  assert.equal(isTokenExpiring(NOW + EXPIRY_SKEW_MS, NOW), true);
  assert.equal(isTokenExpiring(NOW + EXPIRY_SKEW_MS + 1, NOW), false);
  assert.equal(isTokenExpiring(null, NOW), false);
});
