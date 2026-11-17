// src/features/profile/profile.logic.ts
// Pure rules (unit-tested). Mirror backend UpdateUserRequest validation:
//   fullName 2-100 chars | phoneNumber ^[+]?[0-9]{10,15}$
//
// The EMAIL is intentionally not editable: the app signs in with an email OTP
// (POST /api/v1/auth/otp/email/*) and the backend looks users up by email, so
// PUT /users/me with a new email would silently change the login identity
// without verifying the new address.

export interface UpdateProfilePayload {
  fullName?: string;
  phoneNumber?: string;
}

export interface ProfileErrors {
  fullName?: string;
  phoneNumber?: string;
}

const PHONE = /^[+]?[0-9]{10,15}$/;

/** "98765 43210" / "98765-43210" -> "9876543210" (keeps a leading +). */
export const normalizePhone = (raw: string) => raw.replace(/[\s-]/g, "");

export function validateProfile(
  form: { fullName: string; phoneNumber: string },
  current: { fullName: string; phoneNumber: string | null },
): { errors: ProfileErrors; payload: UpdateProfilePayload | null } {
  const errors: ProfileErrors = {};
  const fullName = form.fullName.trim();
  const phone = normalizePhone(form.phoneNumber.trim());

  if (fullName.length < 2 || fullName.length > 100) {
    errors.fullName = "Name must be 2 to 100 characters.";
  }
  if (phone.length === 0) {
    // The API treats a missing field as "unchanged"; it can't clear a number.
    if (current.phoneNumber) errors.phoneNumber = "Phone number can't be removed once added.";
  } else if (!PHONE.test(phone)) {
    errors.phoneNumber = "Enter 10 to 15 digits (optional leading +).";
  }
  if (errors.fullName || errors.phoneNumber) return { errors, payload: null };

  // Send only what changed.
  const payload: UpdateProfilePayload = {};
  if (fullName !== current.fullName) payload.fullName = fullName;
  if (phone && phone !== (current.phoneNumber ?? "")) payload.phoneNumber = phone;
  return { errors, payload: Object.keys(payload).length ? payload : null };
}

export type LicenseState = "ok" | "soon" | "expired" | "unknown";

/** `expiry` is the backend LocalDate "YYYY-MM-DD". Warns from 30 days before. */
export function licenseState(
  expiry: string | null | undefined,
  now: Date,
): { state: LicenseState; daysLeft: number | null } {
  const m = expiry?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return { state: "unknown", daysLeft: null };
  const end = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysLeft = Math.round((end.getTime() - today.getTime()) / 86_400_000);
  return { state: daysLeft < 0 ? "expired" : daysLeft <= 30 ? "soon" : "ok", daysLeft };
}
