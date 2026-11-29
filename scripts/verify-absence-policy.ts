import assert from "node:assert/strict";
import { absenceSummary } from "../src/lib/absence-policy";
import { absenceIncidents } from "../src/lib/absence-incidents";

const absence = {
  status: "ABSENT",
  justified: false,
  justificationStatus: "NON_JUSTIFIE",
  date: new Date("2026-11-12T08:00:00Z"),
};

assert.equal(absenceSummary([absence]).points, 3);
assert.equal(absenceSummary([{ ...absence, justificationStatus: "EN_ATTENTE_VALIDATION" }]).points, 0);
assert.equal(absenceSummary([{ ...absence, justificationStatus: "JUSTIFIE_VALIDE" }]).points, 0);
assert.equal(absenceSummary([{ ...absence, justificationStatus: "JUSTIFIE_REFUSE" }]).points, 3);
assert.equal(absenceSummary([{ ...absence, status: "EXCUSED" }]).points, 0);
assert.equal(absenceSummary([{ ...absence, status: "LATE" }]).points, 0);
const five = absenceSummary(Array(5).fill(absence));
assert.equal(five.points, 15);
assert.equal(five.eligible, true);
assert.deepEqual(five.reachedThresholds, [9, 12, 15]);
const six = absenceSummary(Array(6).fill(absence));
assert.equal(six.points, 18);
assert.equal(six.eligible, false);
assert.deepEqual(six.history.map(entry => entry.points), [3, 6, 9, 12, 15, 18]);

const session = (id: string, date: string, status = "ABSENT") => ({
  ...absence, id, date: new Date(date), status,
  classId: "class", subjectId: "subject", teacherId: "teacher", time: "08:00",
});
const first = session("one", "2026-11-05T08:00:00Z");
const second = session("two", "2026-11-12T08:00:00Z");
const third = session("three", "2026-11-19T08:00:00Z");
assert.deepEqual(absenceIncidents([second, first]).map(incident => incident.key), ["RECURRING_SLOT:two"]);
assert.deepEqual(absenceIncidents([first, { ...second, status: "PRESENT" }, third]), []);
assert.equal(absenceIncidents([first, second, third]).filter(incident => incident.key === "CONSECUTIVE:three").length, 1);
assert.equal(absenceIncidents([first, second, third]).filter(incident => incident.key.startsWith("RECURRING_SLOT:")).length, 1);
assert.equal(absenceIncidents([first, second, third]).filter(incident => incident.key === "SUBJECT_FREQUENCY:three").length, 1);
const cluster = [first, session("next", "2026-11-06T08:00:00Z"), session("last", "2026-11-07T08:00:00Z")];
assert.equal(absenceIncidents(cluster).filter(incident => incident.key === "SUDDEN_INCREASE:last").length, 1);
