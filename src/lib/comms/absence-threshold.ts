import {
  ABSENCE_EXAM_BLOCK_THRESHOLD_PERCENT,
  ABSENCE_PERCENT_PER_UNJUSTIFIED,
} from "./types";

export function computeAbsenceRatePercent(unjustifiedCount: number): number {
  return Math.max(0, unjustifiedCount) * ABSENCE_PERCENT_PER_UNJUSTIFIED;
}

/** At 5 unjustified absences (15%), exam is blocked and notifications fire. */
export function isExamBlockedByAbsenceRate(ratePercent: number): boolean {
  return ratePercent >= ABSENCE_EXAM_BLOCK_THRESHOLD_PERCENT;
}

export function shouldNotifyAbsenceThreshold(unjustifiedCount: number): boolean {
  const rate = computeAbsenceRatePercent(unjustifiedCount);
  return rate >= ABSENCE_EXAM_BLOCK_THRESHOLD_PERCENT;
}

export function formatAbsenceRate(unjustifiedCount: number): string {
  return `${computeAbsenceRatePercent(unjustifiedCount)}%`;
}
