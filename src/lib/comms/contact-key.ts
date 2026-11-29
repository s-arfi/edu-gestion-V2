/** Unique key for a contact row (parent×student must be distinct). */
export function contactRecipientKey(c: {
  kind: "STUDENT" | "PARENT";
  studentId: string;
  parentId?: string | null;
}): string {
  if (c.kind === "PARENT") {
    return `PARENT:${c.parentId || "unknown"}:${c.studentId}`;
  }
  return `STUDENT:${c.studentId}`;
}
