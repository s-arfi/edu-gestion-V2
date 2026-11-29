import { describe, expect, it } from "vitest";

/** Mirror of send-service idempotency key construction for bulk + retry. */
function buildIdempotencyKey(parts: string[]) {
  return parts.join(":");
}

describe("bulk send idempotency", () => {
  it("produit une clé stable par destinataire + canal", () => {
    const a = buildIdempotencyKey([
      "absence:att1",
      "PARENT",
      "parent1",
      "EMAIL",
    ]);
    const b = buildIdempotencyKey([
      "absence:att1",
      "PARENT",
      "parent1",
      "EMAIL",
    ]);
    expect(a).toBe(b);
  });

  it("différencie les canaux pour éviter les collisions", () => {
    const email = buildIdempotencyKey(["campaign:1", "STUDENT", "s1", "EMAIL"]);
    const wa = buildIdempotencyKey(["campaign:1", "STUDENT", "s1", "WHATSAPP"]);
    expect(email).not.toBe(wa);
  });

  it("relance avec un suffixe distinct sans écraser l'historique", () => {
    const original = "campaign:1:PARENT:p1:EMAIL";
    const retry = `${original}:retry:${Date.now()}`;
    expect(retry.startsWith(original)).toBe(true);
    expect(retry).not.toBe(original);
  });
});
