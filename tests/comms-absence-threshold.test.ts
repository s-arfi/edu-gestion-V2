import { describe, expect, it } from "vitest";
import {
  computeAbsenceRatePercent,
  isExamBlockedByAbsenceRate,
  shouldNotifyAbsenceThreshold,
} from "../src/lib/comms/absence-threshold";

describe("absence threshold rules", () => {
  it("compte 3% par absence non justifiée", () => {
    expect(computeAbsenceRatePercent(0)).toBe(0);
    expect(computeAbsenceRatePercent(1)).toBe(3);
    expect(computeAbsenceRatePercent(5)).toBe(15);
    expect(computeAbsenceRatePercent(6)).toBe(18);
  });

  it("notifie dès 15% (5 séances)", () => {
    expect(shouldNotifyAbsenceThreshold(4)).toBe(false);
    expect(shouldNotifyAbsenceThreshold(5)).toBe(true);
  });

  it("bloque l'examen dès 15% (5 séances)", () => {
    expect(isExamBlockedByAbsenceRate(12)).toBe(false);
    expect(isExamBlockedByAbsenceRate(15)).toBe(true);
    expect(isExamBlockedByAbsenceRate(18)).toBe(true);
  });
});
