/**
 * Normalize phone numbers to E.164-ish digits (no + prefix stored for WhatsApp API).
 * Returns null if the number is clearly invalid.
 */
export function normalizePhoneE164(
  raw: string | null | undefined,
  defaultCountry = process.env.COMMS_DEFAULT_PHONE_COUNTRY || "212"
): string | null {
  if (!raw) return null;
  let digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  digits = digits.replace(/\D/g, "");

  if (!digits) return null;

  // Local Moroccan mobile: 06/07xxxxxxxx → 2126/7…
  if (
    defaultCountry === "212" &&
    digits.length === 10 &&
    (digits.startsWith("06") || digits.startsWith("07"))
  ) {
    digits = `212${digits.slice(1)}`;
  }

  // Leading 0 with country already implied
  if (digits.length === 9 && defaultCountry === "212") {
    digits = `${defaultCountry}${digits}`;
  }

  if (digits.length < 10 || digits.length > 15) return null;
  return digits;
}

export function isValidEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
