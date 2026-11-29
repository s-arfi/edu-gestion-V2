ALTER TABLE "AcademicYear" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "AcademicYear" ADD COLUMN "archivedAt" DATETIME;
ALTER TABLE "AcademicYear" ADD COLUMN "closedAt" DATETIME;

ALTER TABLE "Attendance" ADD COLUMN "subjectId" TEXT REFERENCES "Subject"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Attendance" ADD COLUMN "time" TEXT;
ALTER TABLE "Attendance" ADD COLUMN "justificationStatus" TEXT NOT NULL DEFAULT 'NON_JUSTIFIE';
ALTER TABLE "Attendance" ADD COLUMN "justificationFile" TEXT;
ALTER TABLE "Attendance" ADD COLUMN "justificationType" TEXT;
ALTER TABLE "Attendance" ADD COLUMN "justificationComment" TEXT;
ALTER TABLE "Attendance" ADD COLUMN "rejectionReason" TEXT;
ALTER TABLE "Attendance" ADD COLUMN "reviewedAt" DATETIME;
ALTER TABLE "Attendance" ADD COLUMN "reviewedById" TEXT;
UPDATE "Attendance" SET "justificationStatus" = 'JUSTIFIE_VALIDE' WHERE "justified" = 1 OR "status" = 'EXCUSED';
CREATE INDEX IF NOT EXISTS "Attendance_schoolId_studentId_idx" ON "Attendance"("schoolId", "studentId");

CREATE TABLE IF NOT EXISTS "AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "schoolId" TEXT NOT NULL REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "userId" TEXT,
    "userName" TEXT,
    "userRole" TEXT,
    "action" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceId" TEXT,
    "details" TEXT,
    "ipAddress" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "AuditLog_schoolId_action_idx" ON "AuditLog"("schoolId", "action");
CREATE INDEX IF NOT EXISTS "AuditLog_schoolId_userId_idx" ON "AuditLog"("schoolId", "userId");
CREATE INDEX IF NOT EXISTS "AuditLog_schoolId_createdAt_idx" ON "AuditLog"("schoolId", "createdAt");

CREATE TABLE "AttendanceEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "schoolId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "occurredAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" DATETIME
);

CREATE UNIQUE INDEX "AttendanceEvent_schoolId_academicYearId_studentId_key_key"
    ON "AttendanceEvent"("schoolId", "academicYearId", "studentId", "key");
CREATE INDEX "AttendanceEvent_schoolId_resolvedAt_createdAt_idx"
    ON "AttendanceEvent"("schoolId", "resolvedAt", "createdAt");
