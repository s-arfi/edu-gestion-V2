import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { PrismaClient } from "@prisma/client";
import attendanceEvents from "../src/lib/attendance-events.ts";
import attendanceAccess from "../src/lib/attendance-access.ts";

const { refreshAttendanceEvents } = attendanceEvents;
const { attendanceReadScope } = attendanceAccess;
const dir = mkdtempSync(join(tmpdir(), "edu-attendance-"));
const database = join(dir, "verification.db");
const sqlite = new DatabaseSync(database);
const migrations = new URL("../prisma/migrations/", import.meta.url);
for (const entry of readdirSync(migrations, { withFileTypes: true }).filter(entry => entry.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
  sqlite.exec(readFileSync(new URL(`${entry.name}/migration.sql`, migrations), "utf8"));
}
assert.equal(sqlite.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
sqlite.close();

const db = new PrismaClient({ datasourceUrl: `file:${database.replaceAll("\\", "/")}` });
try {
  const school = await db.school.create({ data: { name: "Test", slug: "test" } });
  const academicYear = await db.academicYear.create({ data: {
    schoolId: school.id, name: "2026–2027", isCurrent: true,
    startDate: new Date("2026-09-01"), endDate: new Date("2027-06-30"),
  } });
  const student = await db.student.create({ data: { schoolId: school.id, firstName: "Test", lastName: "Élève" } });
  const group = await db.class.create({ data: { schoolId: school.id, name: "Groupe A" } });
  const scope = { schoolId: school.id, academicYearId: academicYear.id, studentId: student.id };
  const studentScope = { schoolId: school.id, studentId: student.id };
  const createUser = role => db.user.create({ data: {
    email: `${role}@example.test`, passwordHash: "test", firstName: role, lastName: "Test",
    memberships: { create: { schoolId: school.id, role } },
  } });
  const [admin, studentUser, parentUser, teacherUser] = await Promise.all(
    ["SCHOOL_ADMIN", "STUDENT", "PARENT", "TEACHER"].map(createUser),
  );
  const otherStudent = await db.student.create({ data: { schoolId: school.id, firstName: "Autre", lastName: "Élève" } });
  await db.student.update({ where: { id: student.id }, data: { userId: studentUser.id } });
  await db.parent.create({ data: {
    schoolId: school.id, userId: parentUser.id, firstName: "Parent", lastName: "Test",
    children: { create: { studentId: student.id } },
  } });
  const teacher = await db.teacher.create({ data: {
    schoolId: school.id, userId: teacherUser.id, firstName: "Professeur", lastName: "Test",
  } });
  for (const user of [admin, studentUser, parentUser]) {
    assert.deepEqual(await attendanceReadScope(db, school.id, student.id, user), studentScope);
  }
  for (const user of [studentUser, parentUser, teacherUser]) {
    assert.equal(await attendanceReadScope(db, school.id, otherStudent.id, user), null);
  }
  assert.equal(await attendanceReadScope(db, school.id, student.id, teacherUser), null);
  assert.equal(await attendanceReadScope(db, "other-school", student.id, admin), null);
  let last;
  for (let index = 1; index <= 6; index++) {
    last = await db.attendance.create({ data: {
      schoolId: school.id, studentId: student.id, classId: group.id, teacherId: teacher.id,
      date: new Date(Date.UTC(2026, 10, index, 8)), status: "ABSENT",
    } });
  }
  assert.deepEqual(await attendanceReadScope(db, school.id, student.id, teacherUser), {
    ...studentScope, teacherId: teacher.id,
  });
  const refresh = () => db.$transaction(tx => refreshAttendanceEvents(tx, school.id, student.id, last.date));
  await refresh();
  await refresh();
  const find = key => db.attendanceEvent.findMany({ where: { ...scope, key } });
  const eligibility = await find("exam-ineligible");
  assert.equal(eligibility.length, 1);
  assert.equal(eligibility[0].resolvedAt, null);
  assert.equal((await find("threshold:15")).length, 1);

  for (const [justificationStatus, status, justified, eligible] of [
    ["EN_ATTENTE_VALIDATION", "ABSENT", false, true],
    ["JUSTIFIE_VALIDE", "EXCUSED", true, true],
    ["JUSTIFIE_REFUSE", "ABSENT", false, false],
    ["JUSTIFIE_VALIDE", "EXCUSED", true, true],
    ["NON_JUSTIFIE", "PRESENT", false, true],
  ]) {
    await db.attendance.update({ where: { id: last.id }, data: { justificationStatus, status, justified } });
    await refresh();
    const [event] = await find("exam-ineligible");
    assert.equal(event.id, eligibility[0].id);
    assert.equal(Boolean(event.resolvedAt), eligible);
  }
  console.log("PASS migrations SQLite, droits des quatre rôles, transitions de justificatif, correction et déduplication");
} finally {
  await db.$disconnect();
  for (const entry of readdirSync(dir)) rmSync(join(dir, entry), { force: true });
  rmdirSync(dir);
}
