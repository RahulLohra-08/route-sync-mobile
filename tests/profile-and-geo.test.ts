import test from "node:test";
import assert from "node:assert/strict";
import { licenseState, validateProfile } from "../src/features/profile/profile.logic.ts";
import { formatDistance, haversineKm } from "../src/features/routes/geo.ts";

const cur = { fullName: "Asha Kumari", phoneNumber: "9876543210" as string | null };

test("profile: unchanged form yields no payload (no pointless request)", () => {
  const r = validateProfile({ fullName: " Asha Kumari ", phoneNumber: "98765 43210" }, cur);
  assert.equal(r.payload, null);
  assert.deepEqual(r.errors, {});
});
test("profile: only changed fields are sent, trimmed and normalised", () => {
  assert.deepEqual(validateProfile({ fullName: "  Asha K  ", phoneNumber: "9876543210" }, cur).payload, { fullName: "Asha K" });
  assert.deepEqual(validateProfile({ fullName: "Asha Kumari", phoneNumber: "+91 98765-00000" }, cur).payload, { phoneNumber: "+919876500000" });
});
test("profile: mirrors backend limits (name 2-100, phone ^[+]?[0-9]{10,15}$)", () => {
  assert.ok(validateProfile({ fullName: "A", phoneNumber: "9876543210" }, cur).errors.fullName);
  assert.ok(validateProfile({ fullName: "x".repeat(101), phoneNumber: "9876543210" }, cur).errors.fullName);
  assert.ok(validateProfile({ fullName: "Asha", phoneNumber: "12345" }, cur).errors.phoneNumber);
  assert.ok(validateProfile({ fullName: "Asha", phoneNumber: "9876543210123456" }, cur).errors.phoneNumber);
  assert.ok(validateProfile({ fullName: "Asha", phoneNumber: "98765abcde" }, cur).errors.phoneNumber);
});
test("profile: an existing phone can't be cleared; a missing one may stay empty", () => {
  assert.ok(validateProfile({ fullName: "Asha", phoneNumber: "" }, cur).errors.phoneNumber);
  const r = validateProfile({ fullName: "Asha K", phoneNumber: "" }, { fullName: "Asha", phoneNumber: null });
  assert.deepEqual(r.errors, {});
  assert.deepEqual(r.payload, { fullName: "Asha K" });
});
test("profile: payload can never contain an email (sign-in identity)", () => {
  const r = validateProfile({ fullName: "New Name", phoneNumber: "9000000000" }, cur);
  assert.equal("email" in (r.payload ?? {}), false);
});
test("license: expired / soon / ok / unknown", () => {
  const now = new Date(2026, 9, 26);
  assert.equal(licenseState("2026-10-25", now).state, "expired");
  assert.equal(licenseState("2026-10-26", now).state, "soon");
  assert.equal(licenseState("2026-11-25", now).daysLeft, 30);
  assert.equal(licenseState("2026-11-25", now).state, "soon");
  assert.equal(licenseState("2026-11-26", now).state, "ok");
  assert.equal(licenseState(null, now).state, "unknown");
  assert.equal(licenseState("garbage", now).state, "unknown");
});
test("geo: haversine known values and formatting", () => {
  const ranchi = { latitude: 23.3441, longitude: 85.3096 };
  const dhanbad = { latitude: 23.7957, longitude: 86.4304 };
  const km = haversineKm(ranchi, dhanbad);
  assert.ok(km > 115 && km < 130, `got ${km}`);
  assert.equal(haversineKm(ranchi, ranchi), 0);
  assert.equal(formatDistance(0.85), "850 m");
  assert.equal(formatDistance(3.24), "3.2 km");
});
