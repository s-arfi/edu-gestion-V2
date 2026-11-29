export const defaultAbsencePolicy = {
  pointsPerAbsence: 3,
  maximum: 15,
  warningThresholds: [9, 12, 15],
};

export function configuredAbsencePolicy(env = process.env) {
  const pointsPerAbsence = Number(env.ATTENDANCE_POINTS_PER_ABSENCE ?? defaultAbsencePolicy.pointsPerAbsence);
  const maximum = Number(env.ATTENDANCE_EXAM_LIMIT ?? defaultAbsencePolicy.maximum);
  const warningThresholds = [...new Set((env.ATTENDANCE_WARNING_THRESHOLDS ?? defaultAbsencePolicy.warningThresholds.join(","))
    .split(",").map(Number))].sort((a, b) => a - b);
  if (![pointsPerAbsence, maximum, ...warningThresholds].every(
    value => Number.isSafeInteger(value) && value > 0,
  ) || warningThresholds.some(value => value > maximum)) {
    throw new Error("Configuration des pénalités d’assiduité invalide.");
  }
  return { pointsPerAbsence, maximum, warningThresholds };
}

type AttendanceRecord = {
  status: string;
  justified: boolean;
  justificationStatus: string;
  date: Date;
};

export function isChargeableAbsence(record: AttendanceRecord) {
  return record.status === "ABSENT" &&
    !record.justified &&
    ["NON_JUSTIFIE", "JUSTIFIE_REFUSE"].includes(record.justificationStatus);
}

export function absenceSummary(
  records: readonly AttendanceRecord[],
  policy = configuredAbsencePolicy(),
) {
  const counted = records.filter(isChargeableAbsence)
    .sort((left, right) => left.date.getTime() - right.date.getTime());
  const points = counted.length * policy.pointsPerAbsence;

  return {
    count: counted.length,
    points,
    eligible: points <= policy.maximum,
    reachedThresholds: policy.warningThresholds.filter(threshold => points >= threshold),
    history: counted.map((record, index) => ({
      date: record.date,
      points: (index + 1) * policy.pointsPerAbsence,
    })),
  };
}
