import { isChargeableAbsence } from "./absence-policy";

type Observation = Parameters<typeof isChargeableAbsence>[0] & {
  id: string;
  classId: string;
  subjectId: string | null;
  teacherId: string | null;
  time: string | null;
};

const week = 7 * 24 * 60 * 60 * 1000;
const labels = {
  RECURRING_SLOT: "Deux absences successives sur le même créneau",
  CONSECUTIVE: "Trois absences consécutives",
  SUBJECT_FREQUENCY: "Trois absences dans la même matière en quatre semaines",
  SUDDEN_INCREASE: "Hausse des absences sur les deux dernières semaines",
};

export function absenceIncidents(observations: readonly Observation[]) {
  const ordered = [...observations].sort((a, b) =>
    a.date.getTime() - b.date.getTime() || a.id.localeCompare(b.id)
  );
  const incidents: { key: string; label: string; date: Date }[] = [];
  const slots = new Map<string, { row: Observation; streak: number }>();
  const subjectAbsences = new Map<string, number[]>();
  const recentAbsences: number[] = [];
  let consecutive = 0;
  let wasIncreasing = false;
  const emit = (kind: keyof typeof labels, row: Observation) => {
    incidents.push({ key: `${kind}:${row.id}`, label: labels[kind], date: row.date });
  };
  for (const row of ordered) {
    const absent = isChargeableAbsence(row);
    const time = row.date.getTime();
    consecutive = absent ? consecutive + 1 : 0;
    if (consecutive === 3) emit("CONSECUTIVE", row);
    if (row.subjectId && row.teacherId && row.time) {
      const key = [row.classId, row.subjectId, row.teacherId, row.date.getUTCDay(), row.time].join("|");
      const previous = slots.get(key);
      const streak = absent
        ? previous && time - previous.row.date.getTime() === week ? previous.streak + 1 : 1
        : 0;
      if (streak === 2) emit("RECURRING_SLOT", row);
      slots.set(key, { row, streak });
    }
    if (absent && row.subjectId) {
      const dates = (subjectAbsences.get(row.subjectId) ?? []).filter(date => time - date < 4 * week);
      if (dates.length === 2) emit("SUBJECT_FREQUENCY", row);
      subjectAbsences.set(row.subjectId, [...dates, time]);
    }
    while (recentAbsences.length && time - recentAbsences[0] >= 4 * week) recentAbsences.shift();
    if (absent) recentAbsences.push(time);
    const recentCount = recentAbsences.filter(date => time - date < 2 * week).length;
    const earlierCount = recentAbsences.length - recentCount;
    const increasing = recentCount >= 3 && recentCount - earlierCount >= 2;
    if (absent && increasing && !wasIncreasing) emit("SUDDEN_INCREASE", row);
    wasIncreasing = increasing;
  }
  return incidents;
}
