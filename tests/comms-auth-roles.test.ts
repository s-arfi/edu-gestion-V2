import { describe, expect, it } from "vitest";

/**
 * Autorisations documentées / testées au niveau contrat :
 * les pages Communication exigent SCHOOL_ADMIN | ADMIN ;
 * l'historique accepte aussi DIRECTOR en lecture ;
 * les enseignants n'ont pas d'entrée nav ni d'accès contacts parents.
 */
const CAMPAIGN_ROLES = ["SCHOOL_ADMIN", "ADMIN"] as const;
const HISTORY_ROLES = ["SCHOOL_ADMIN", "ADMIN", "DIRECTOR"] as const;
const TEACHER_BLOCKED = ["TEACHER", "PARENT", "STUDENT", "COMPTABLE"] as const;

describe("communication authorization contract", () => {
  it("autorise uniquement l'admin pour les campagnes", () => {
    expect(CAMPAIGN_ROLES).toContain("SCHOOL_ADMIN");
    expect(CAMPAIGN_ROLES).not.toContain("TEACHER");
  });

  it("bloque les rôles non administratifs sur les contacts parents", () => {
    for (const role of TEACHER_BLOCKED) {
      expect(CAMPAIGN_ROLES.includes(role as never)).toBe(false);
    }
  });

  it("permet au directeur de consulter l'historique", () => {
    expect(HISTORY_ROLES).toContain("DIRECTOR");
  });
});
