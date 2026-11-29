import { describe, expect, it } from "vitest";
import { isValidEmail, normalizePhoneE164 } from "../src/lib/comms/phone";

describe("phone / email validation", () => {
  it("normalise un mobile marocain local", () => {
    expect(normalizePhoneE164("06 12 34 56 78", "212")).toBe("212612345678");
    expect(normalizePhoneE164("+212612345678")).toBe("212612345678");
  });

  it("rejette un numéro trop court", () => {
    expect(normalizePhoneE164("123")).toBeNull();
  });

  it("valide les e-mails", () => {
    expect(isValidEmail("a@b.com")).toBe(true);
    expect(isValidEmail("pas-un-email")).toBe(false);
    expect(isValidEmail(null)).toBe(false);
  });
});
