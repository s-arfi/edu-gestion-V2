/**
 * Remplace entièrement l'école démo par HEC à partir de prisma/data/hec-ma.json
 * (export de edu_gestion_base_marocaine.xlsx). Mapping uniquement sur champs Prisma existants.
 *
 * Usage: npx tsx prisma/import-hec.ts
 */
import { readFileSync } from "fs";
import path from "path";
import { PrismaClient, type SchoolRole, type GlobalRole } from "@prisma/client";
import { ensureDefaultTemplates } from "../src/lib/comms/templates-seed";

const prisma = new PrismaClient();

type Row = Record<string, unknown>;

type DataFile = {
  ecole: Row[];
  utilisateurs: Row[];
  annees_universitaires: Row[];
  semestres: Row[];
  parcours: Row[];
  groupes: Row[];
  parents: Row[];
  etudiants: Row[];
  enseignants: Row[];
  personnel_admin: Row[];
  matieres: Row[];
  affectations: Row[];
  salles: Row[];
  creneaux_edt: Row[];
  comptes_test?: Row[];
};

function n(v: unknown): number {
  return Number(v);
}

function s(v: unknown): string {
  return String(v ?? "").trim();
}

function optS(v: unknown): string | null {
  const t = s(v);
  return t ? t : null;
}

function parseDate(v: unknown): Date | null {
  if (v == null || v === "") return null;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
}

function roleMap(excelRole: string): { globalRole: GlobalRole; schoolRole: SchoolRole | null } {
  switch (excelRole) {
    case "SUPERADMIN":
      return { globalRole: "SUPER_ADMIN", schoolRole: null };
    case "DIRECTEUR":
      return { globalRole: "USER", schoolRole: "DIRECTOR" };
    case "ADMIN":
      return { globalRole: "USER", schoolRole: "SCHOOL_ADMIN" };
    case "ENSEIGNANT":
      return { globalRole: "USER", schoolRole: "TEACHER" };
    case "PARENT":
      return { globalRole: "USER", schoolRole: "PARENT" };
    case "ETUDIANT":
      return { globalRole: "USER", schoolRole: "STUDENT" };
    default:
      return { globalRole: "USER", schoolRole: "ADMIN" };
  }
}

async function wipeAllSchoolsAndUsers() {
  console.log("→ Suppression écoles + utilisateurs existants…");
  // Ordre : jobs/logs comms déjà liés aux schools (cascade), puis schools, puis users
  await prisma.outboundMessageJob.deleteMany({});
  await prisma.communicationLog.deleteMany({});
  await prisma.communicationCampaign.deleteMany({});
  await prisma.messageTemplate.deleteMany({});
  await prisma.session.deleteMany({});
  await prisma.school.deleteMany({});
  await prisma.user.deleteMany({});
}

async function main() {
  const jsonPath = path.join(__dirname, "data", "hec-ma.json");
  const data = JSON.parse(readFileSync(jsonPath, "utf8")) as DataFile;

  const ecole = data.ecole[0];
  if (!ecole) throw new Error("Feuille ecole vide");

  await wipeAllSchoolsAndUsers();

  const school = await prisma.school.create({
    data: {
      name: "HEC",
      slug: "hec",
      address: [optS(ecole.adresse), optS(ecole.ville)].filter(Boolean).join(", ") || null,
      phone: optS(ecole.telephone),
      email: optS(ecole.email) || "contact@hec.ma",
      active: true,
    },
  });
  console.log(`✓ École HEC créée (${school.id})`);

  // --- Users ---
  const userByExcelId = new Map<number, string>();
  const userInfoByExcelId = new Map<
    number,
    { id: string; firstName: string; lastName: string; email: string; phone: string | null }
  >();
  const memberships: { userId: string; schoolId: string; role: SchoolRole }[] = [];

  for (const u of data.utilisateurs) {
    const excelId = n(u.id);
    const email = s(u.email).toLowerCase();
    const firstName = s(u.prenom) || "—";
    const lastName = s(u.nom) || "—";
    const phone = optS(u.telephone);
    const { globalRole, schoolRole } = roleMap(s(u.role));
    const created = await prisma.user.create({
      data: {
        email,
        passwordHash: s(u.mot_de_passe_hash),
        firstName,
        lastName,
        globalRole,
      },
    });
    userByExcelId.set(excelId, created.id);
    userInfoByExcelId.set(excelId, {
      id: created.id,
      firstName,
      lastName,
      email,
      phone,
    });
    if (schoolRole) {
      memberships.push({ userId: created.id, schoolId: school.id, role: schoolRole });
    }
  }

  // batch memberships
  const CHUNK = 200;
  for (let i = 0; i < memberships.length; i += CHUNK) {
    await prisma.membership.createMany({ data: memberships.slice(i, i + CHUNK) });
  }
  console.log(`✓ ${userByExcelId.size} utilisateurs, ${memberships.length} memberships`);

  // --- Academic years ---
  const yearByExcelId = new Map<number, string>();
  for (const y of data.annees_universitaires) {
    const created = await prisma.academicYear.create({
      data: {
        schoolId: school.id,
        name: s(y.libelle),
        startDate: parseDate(y.date_debut) || new Date("2026-09-01"),
        endDate: parseDate(y.date_fin) || new Date("2027-06-30"),
        isCurrent: Boolean(y.courante),
      },
    });
    yearByExcelId.set(n(y.id), created.id);
  }
  console.log(`✓ ${yearByExcelId.size} années universitaires`);

  // --- Terms : Automne / Printemps (dédupliqués) ---
  const currentYearExcel = data.annees_universitaires.find((y) => y.courante);
  const currentYearId = currentYearExcel
    ? yearByExcelId.get(n(currentYearExcel.id))
    : [...yearByExcelId.values()].at(-1);
  if (!currentYearId) throw new Error("Année courante introuvable");

  const automne = data.semestres.find((x) => s(x.periode) === "Automne");
  const printemps = data.semestres.find((x) => s(x.periode) === "Printemps");
  await prisma.term.create({
    data: {
      academicYearId: currentYearId,
      name: "Automne",
      order: 1,
      startDate: parseDate(automne?.date_debut) || new Date("2026-09-14"),
      endDate: parseDate(automne?.date_fin) || new Date("2027-01-22"),
    },
  });
  await prisma.term.create({
    data: {
      academicYearId: currentYearId,
      name: "Printemps",
      order: 2,
      startDate: parseDate(printemps?.date_debut) || new Date("2027-02-08"),
      endDate: parseDate(printemps?.date_fin) || new Date("2027-06-11"),
    },
  });
  console.log("✓ 2 trimestres/semestres (Automne, Printemps)");

  // --- Tracks (parcours) ---
  const trackByExcelId = new Map<number, string>();
  for (const p of data.parcours) {
    const created = await prisma.track.create({
      data: {
        schoolId: school.id,
        name: s(p.intitule),
        code: optS(p.code),
      },
    });
    trackByExcelId.set(n(p.id), created.id);
  }
  console.log(`✓ ${trackByExcelId.size} filières/parcours`);

  // --- Classes (groupes) ---
  const classByExcelId = new Map<number, string>();
  for (const g of data.groupes) {
    const created = await prisma.class.create({
      data: {
        schoolId: school.id,
        trackId: trackByExcelId.get(n(g.parcours_id)) || null,
        name: s(g.code),
        level: String(g.niveau ?? ""),
        capacity: g.effectif_max != null ? n(g.effectif_max) : null,
      },
    });
    classByExcelId.set(n(g.id), created.id);
  }
  console.log(`✓ ${classByExcelId.size} classes/groupes`);

  // --- Parents ---
  const parentByExcelId = new Map<number, string>();
  for (const p of data.parents) {
    const info = userInfoByExcelId.get(n(p.user_id));
    const created = await prisma.parent.create({
      data: {
        schoolId: school.id,
        userId: info?.id || null,
        firstName: info?.firstName || "Parent",
        lastName: info?.lastName || "—",
        email: info?.email || null,
        phone: info?.phone || null,
      },
    });
    parentByExcelId.set(n(p.id), created.id);
  }
  console.log(`✓ ${parentByExcelId.size} parents`);

  // --- Teachers ---
  const teacherByExcelId = new Map<number, string>();
  for (const t of data.enseignants) {
    const info = userInfoByExcelId.get(n(t.user_id));
    const specialty = [optS(t.specialite), optS(t.grade), optS(t.departement)]
      .filter(Boolean)
      .join(" · ");
    const created = await prisma.teacher.create({
      data: {
        schoolId: school.id,
        userId: info?.id || null,
        firstName: info?.firstName || "Enseignant",
        lastName: info?.lastName || "—",
        email: info?.email || null,
        phone: info?.phone || null,
        specialty: specialty || null,
        active: true,
      },
    });
    teacherByExcelId.set(n(t.id), created.id);
  }
  console.log(`✓ ${teacherByExcelId.size} enseignants`);

  // --- Students + enrollments + parent links ---
  let studentCount = 0;
  const enrollments: {
    schoolId: string;
    studentId: string;
    classId: string;
    academicYearId: string;
  }[] = [];
  const parentLinks: { parentId: string; studentId: string; relation: string }[] = [];

  for (const e of data.etudiants) {
    const info = userInfoByExcelId.get(n(e.user_id));
    const classId = classByExcelId.get(n(e.groupe_id));
    if (!classId) continue;

    const addressParts = [optS(e.adresse), optS(e.ville)].filter(Boolean);
    const created = await prisma.student.create({
      data: {
        schoolId: school.id,
        userId: info?.id || null,
        firstName: info?.firstName || "Étudiant",
        lastName: info?.lastName || "—",
        dateOfBirth: parseDate(e.date_naissance),
        gender: optS(e.sexe),
        email: info?.email || null,
        phone: info?.phone || null,
        address: addressParts.length ? addressParts.join(", ") : null,
        matricule: optS(e.code_massar),
        active: true,
      },
    });
    studentCount++;
    enrollments.push({
      schoolId: school.id,
      studentId: created.id,
      classId,
      academicYearId: currentYearId,
    });

    const parentId = parentByExcelId.get(n(e.parent_id));
    if (parentId) {
      const parentRow = data.parents.find((p) => n(p.id) === n(e.parent_id));
      parentLinks.push({
        parentId,
        studentId: created.id,
        relation: optS(parentRow?.lien) || "parent",
      });
    }
  }

  for (let i = 0; i < enrollments.length; i += CHUNK) {
    await prisma.enrollment.createMany({ data: enrollments.slice(i, i + CHUNK) });
  }
  for (let i = 0; i < parentLinks.length; i += CHUNK) {
    await prisma.parentStudent.createMany({
      data: parentLinks.slice(i, i + CHUNK),
      skipDuplicates: true,
    });
  }
  console.log(`✓ ${studentCount} étudiants, ${enrollments.length} inscriptions, ${parentLinks.length} liens parent`);

  // --- Subjects ---
  const subjectByExcelId = new Map<number, string>();
  const usedNames = new Set<string>();
  for (const m of data.matieres) {
    let name = s(m.intitule);
    const code = optS(m.code);
    if (usedNames.has(name)) {
      name = code ? `${name} (${code})` : `${name} #${m.id}`;
    }
    usedNames.add(name);
    const created = await prisma.subject.create({
      data: {
        schoolId: school.id,
        name,
        code,
        coefficient: m.coefficient != null ? Number(m.coefficient) : 1,
      },
    });
    subjectByExcelId.set(n(m.id), created.id);
  }
  console.log(`✓ ${subjectByExcelId.size} matières`);

  // --- Assignments ---
  let assignCount = 0;
  for (const a of data.affectations) {
    const teacherId = teacherByExcelId.get(n(a.enseignant_id));
    const subjectId = subjectByExcelId.get(n(a.matiere_id));
    const classId = classByExcelId.get(n(a.groupe_id));
    if (!teacherId || !subjectId || !classId) continue;
    try {
      await prisma.teacherAssignment.create({
        data: {
          schoolId: school.id,
          teacherId,
          subjectId,
          classId,
          plannedSessions: 24,
        },
      });
      assignCount++;
    } catch {
      // unique constraint skip
    }
  }
  console.log(`✓ ${assignCount} affectations enseignant`);

  // --- Rooms ---
  const roomByExcelId = new Map<number, string>();
  for (const r of data.salles) {
    const created = await prisma.room.create({
      data: {
        schoolId: school.id,
        name: s(r.nom),
        capacity: r.capacite != null ? n(r.capacite) : null,
      },
    });
    roomByExcelId.set(n(r.id), created.id);
  }
  console.log(`✓ ${roomByExcelId.size} salles`);

  // --- Time slots from unique (debut, fin) ---
  const slotKey = (start: string, end: string) => `${start}|${end}`;
  const uniqueSlots = new Map<string, { start: string; end: string; order: number }>();
  for (const c of data.creneaux_edt) {
    const start = s(c.heure_debut);
    const end = s(c.heure_fin);
    const key = slotKey(start, end);
    if (!uniqueSlots.has(key)) {
      uniqueSlots.set(key, { start, end, order: uniqueSlots.size + 1 });
    }
  }
  const timeSlotByKey = new Map<string, string>();
  for (const [key, slot] of uniqueSlots) {
    const created = await prisma.timeSlot.create({
      data: {
        schoolId: school.id,
        label: `${slot.start} – ${slot.end}`,
        startTime: slot.start,
        endTime: slot.end,
        order: slot.order,
      },
    });
    timeSlotByKey.set(key, created.id);
  }
  console.log(`✓ ${timeSlotByKey.size} créneaux horaires`);

  // --- Schedule entries ---
  // Need affectation → teacher, subject, class
  const affectationById = new Map<number, Row>();
  for (const a of data.affectations) {
    affectationById.set(n(a.id), a);
  }

  let scheduleCount = 0;
  let scheduleSkip = 0;
  for (const c of data.creneaux_edt) {
    const aff = affectationById.get(n(c.affectation_id));
    if (!aff) {
      scheduleSkip++;
      continue;
    }
    const teacherId = teacherByExcelId.get(n(aff.enseignant_id));
    const subjectId = subjectByExcelId.get(n(aff.matiere_id));
    const classId = classByExcelId.get(n(aff.groupe_id));
    const roomId = roomByExcelId.get(n(c.salle_id)) || null;
    const start = s(c.heure_debut);
    const end = s(c.heure_fin);
    const timeSlotId = timeSlotByKey.get(slotKey(start, end));
    const dayOfWeek = n(c.jour_num);
    if (!teacherId || !subjectId || !classId || !timeSlotId || !dayOfWeek) {
      scheduleSkip++;
      continue;
    }
    try {
      await prisma.scheduleEntry.create({
        data: {
          schoolId: school.id,
          classId,
          subjectId,
          teacherId,
          timeSlotId,
          roomId,
          dayOfWeek,
        },
      });
      scheduleCount++;
    } catch {
      scheduleSkip++;
    }
  }
  console.log(`✓ ${scheduleCount} séances EDT (ignorées: ${scheduleSkip})`);

  await ensureDefaultTemplates(school.id);
  console.log("✓ Templates communication installés");

  console.log("\n=== Comptes de test (mot de passe: demo123) ===");
  for (const c of data.comptes_test || []) {
    console.log(`  ${s(c.role).padEnd(12)} ${s(c.email)}`);
  }
  console.log(`\nÉcole: /s/${school.id}  slug=hec`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
