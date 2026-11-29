import { prisma } from "@/lib/prisma";
import { fullName } from "@/lib/utils";
import { isValidEmail, normalizePhoneE164 } from "./phone";
import type { ContactRecipient, RecipientFilters } from "./types";

function markDuplicates(contacts: ContactRecipient[]): ContactRecipient[] {
  const emailCounts = new Map<string, number>();
  const phoneCounts = new Map<string, number>();

  for (const c of contacts) {
    if (c.email && isValidEmail(c.email)) {
      const key = c.email.trim().toLowerCase();
      emailCounts.set(key, (emailCounts.get(key) || 0) + 1);
    }
    const phone = normalizePhoneE164(c.phone);
    if (phone) phoneCounts.set(phone, (phoneCounts.get(phone) || 0) + 1);
  }

  return contacts.map((c) => {
    const emailKey = c.email?.trim().toLowerCase();
    const phone = normalizePhoneE164(c.phone);
    return {
      ...c,
      duplicateEmail: Boolean(emailKey && (emailCounts.get(emailKey) || 0) > 1),
      duplicatePhone: Boolean(phone && (phoneCounts.get(phone) || 0) > 1),
    };
  });
}

export async function listContactDirectory(
  schoolId: string,
  filters: RecipientFilters = {}
): Promise<ContactRecipient[]> {
  const yearFilter = filters.academicYearId
    ? { academicYearId: filters.academicYearId }
    : {};
  const classFilter = filters.classId ? { classId: filters.classId } : {};
  const trackFilter = filters.trackId
    ? { class: { trackId: filters.trackId } }
    : {};

  const q = (filters.q || "").trim();

  const students = await prisma.student.findMany({
    where: {
      schoolId,
      active: true,
      ...(q
        ? {
            OR: [
              { firstName: { contains: q, mode: "insensitive" } },
              { lastName: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              { matricule: { contains: q, mode: "insensitive" } },
              {
                parentLinks: {
                  some: {
                    parent: {
                      OR: [
                        { firstName: { contains: q, mode: "insensitive" } },
                        { lastName: { contains: q, mode: "insensitive" } },
                        { email: { contains: q, mode: "insensitive" } },
                        { phone: { contains: q } },
                      ],
                    },
                  },
                },
              },
            ],
          }
        : {}),
      ...(filters.academicYearId || filters.classId || filters.trackId
        ? {
            enrollments: {
              some: {
                schoolId,
                ...yearFilter,
                ...classFilter,
                ...trackFilter,
              },
            },
          }
        : {}),
    },
    include: {
      parentLinks: { include: { parent: true } },
      enrollments: {
        where: filters.academicYearId
          ? { academicYearId: filters.academicYearId }
          : undefined,
        include: { class: { include: { track: true } }, academicYear: true },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });

  const contacts: ContactRecipient[] = [];

  for (const student of students) {
    const enrollment = student.enrollments[0];
    const studentName = fullName(student.firstName, student.lastName);
    const studentEmailOk = isValidEmail(student.email);
    const studentPhone = normalizePhoneE164(student.phone);
    const studentHasWa = Boolean(studentPhone) && !student.phoneInvalid;

    if (!filters.includeOptOut && student.commsOptOut) {
      // still list for directory visibility but mark opt-out; filter later for send
    }

    contacts.push({
      kind: "STUDENT",
      studentId: student.id,
      studentName,
      email: student.email,
      phone: student.phone,
      classId: enrollment?.classId ?? null,
      className: enrollment?.class.name ?? null,
      trackId: enrollment?.class.trackId ?? null,
      trackName: enrollment?.class.track?.name ?? null,
      academicYearId: enrollment?.academicYearId ?? null,
      hasEmail: studentEmailOk,
      hasWhatsApp: studentHasWa,
      optOut: student.commsOptOut,
      phoneInvalid: student.phoneInvalid || (!!student.phone && !studentPhone),
    });

    for (const link of student.parentLinks) {
      const parent = link.parent;
      if (q) {
        const blob = `${parent.firstName} ${parent.lastName} ${parent.email || ""} ${parent.phone || ""}`.toLowerCase();
        const studentBlob = studentName.toLowerCase();
        if (
          !blob.includes(q.toLowerCase()) &&
          !studentBlob.includes(q.toLowerCase()) &&
          !(student.matricule || "").toLowerCase().includes(q.toLowerCase())
        ) {
          // keep if student already matched via query
        }
      }
      const parentEmailOk = isValidEmail(parent.email);
      const parentPhone = normalizePhoneE164(parent.phone);
      const parentHasWa =
        Boolean(parentPhone) &&
        !parent.phoneInvalid &&
        parent.whatsappOptIn;

      contacts.push({
        kind: "PARENT",
        studentId: student.id,
        studentName,
        parentId: parent.id,
        parentName: fullName(parent.firstName, parent.lastName),
        email: parent.email,
        phone: parent.phone,
        classId: enrollment?.classId ?? null,
        className: enrollment?.class.name ?? null,
        trackId: enrollment?.class.trackId ?? null,
        trackName: enrollment?.class.track?.name ?? null,
        academicYearId: enrollment?.academicYearId ?? null,
        hasEmail: parentEmailOk,
        hasWhatsApp: parentHasWa,
        optOut: parent.commsOptOut,
        phoneInvalid: parent.phoneInvalid || (!!parent.phone && !parentPhone),
      });
    }
  }

  let result = markDuplicates(contacts);

  if (filters.channel === "email") {
    result = result.filter((c) => c.hasEmail);
  } else if (filters.channel === "whatsapp") {
    result = result.filter((c) => c.hasWhatsApp);
  } else if (filters.channel === "both") {
    result = result.filter((c) => c.hasEmail && c.hasWhatsApp);
  } else if (filters.channel === "none") {
    result = result.filter((c) => !c.hasEmail && !c.hasWhatsApp);
  }

  return result;
}

export function filterSendable(
  contacts: ContactRecipient[],
  channel: "EMAIL" | "WHATSAPP" | "IN_APP" | "MULTI"
): ContactRecipient[] {
  return contacts.filter((c) => {
    if (c.optOut) return false;
    if (channel === "EMAIL") return c.hasEmail;
    if (channel === "WHATSAPP") return c.hasWhatsApp;
    if (channel === "IN_APP") return true;
    // MULTI: at least one outbound channel
    return c.hasEmail || c.hasWhatsApp;
  });
}

export function categorizeByChannel(contacts: ContactRecipient[]) {
  const emailOnly: ContactRecipient[] = [];
  const whatsappOnly: ContactRecipient[] = [];
  const both: ContactRecipient[] = [];
  const missing: ContactRecipient[] = [];

  for (const c of contacts) {
    if (c.hasEmail && c.hasWhatsApp) both.push(c);
    else if (c.hasEmail) emailOnly.push(c);
    else if (c.hasWhatsApp) whatsappOnly.push(c);
    else missing.push(c);
  }

  return { emailOnly, whatsappOnly, both, missing };
}
