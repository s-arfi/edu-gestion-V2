import { PrismaClient, AttendanceStatus, GradeType } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const school = await prisma.school.findFirst({ where: { slug: "ecole-demo" } });
  if (!school) {
    console.error("École Démo not found!");
    return;
  }
  const schoolId = school.id;

  console.log("Enriching database for school:", school.name, schoolId);

  // 1. Ensure Academic Years (2026-2027 Current & 2025-2026 Previous)
  const currentYear = await prisma.academicYear.upsert({
    where: { schoolId_name: { schoolId, name: "2026-2027" } },
    update: { isCurrent: true, status: "ACTIVE" },
    create: {
      schoolId,
      name: "2026-2027",
      startDate: new Date("2026-09-01"),
      endDate: new Date("2027-08-31"),
      isCurrent: true,
      status: "ACTIVE",
    },
  });

  const prevYear = await prisma.academicYear.upsert({
    where: { schoolId_name: { schoolId, name: "2025-2026" } },
    update: { isCurrent: false, status: "CLOSED" },
    create: {
      schoolId,
      name: "2025-2026",
      startDate: new Date("2025-09-01"),
      endDate: new Date("2026-08-31"),
      isCurrent: false,
      status: "CLOSED",
    },
  });

  // Terms for 2026-2027
  const term1 = await prisma.term.upsert({
    where: { academicYearId_order: { academicYearId: currentYear.id, order: 1 } },
    update: {},
    create: {
      academicYearId: currentYear.id,
      name: "Trimestre 1",
      order: 1,
      startDate: new Date("2026-09-01"),
      endDate: new Date("2026-12-20"),
    },
  });

  const term2 = await prisma.term.upsert({
    where: { academicYearId_order: { academicYearId: currentYear.id, order: 2 } },
    update: {},
    create: {
      academicYearId: currentYear.id,
      name: "Trimestre 2",
      order: 2,
      startDate: new Date("2027-01-05"),
      endDate: new Date("2027-03-28"),
    },
  });

  // 2. Filières and Classes
  const classConfigs = [
    { name: "GI-1 Groupe A", filiere: "Génie Informatique", level: "Licence 1" },
    { name: "GI-1 Groupe B", filiere: "Génie Informatique", level: "Licence 1" },
    { name: "GL-Master 1", filiere: "Génie Informatique", level: "Master 1" },
    { name: "MF-1 Groupe A", filiere: "Management & Finance", level: "Licence 1" },
    { name: "MF-2 Groupe B", filiere: "Management & Finance", level: "Licence 2" },
    { name: "Sciences Data 1", filiere: "Sciences Appliquées", level: "Licence 1" },
  ];

  const classEntities: Record<string, any> = {};
  for (const cfg of classConfigs) {
    const cls = await prisma.class.upsert({
      where: { schoolId_name: { schoolId, name: cfg.name } },
      update: { filiere: cfg.filiere, level: cfg.level },
      create: {
        schoolId,
        name: cfg.name,
        filiere: cfg.filiere,
        level: cfg.level,
        capacity: 35,
      },
    });
    classEntities[cfg.name] = cls;
  }

  // Also update existing classes with their filiere
  await prisma.class.updateMany({
    where: { schoolId, name: { contains: "6ème" } },
    data: { filiere: "Collège Général", level: "6ème" },
  });
  await prisma.class.updateMany({
    where: { schoolId, name: { contains: "5ème" } },
    data: { filiere: "Collège Général", level: "5ème" },
  });

  // 3. Teachers & Subjects
  const teachers = await prisma.teacher.findMany({ where: { schoolId } });
  const subjects = await prisma.subject.findMany({ where: { schoolId } });

  const teacher1 = teachers[0];
  const teacher2 = teachers[1] || teacher1;
  const teacher3 = teachers[2] || teacher1;

  const mathSub = subjects.find((s) => s.name.includes("Math")) || subjects[0];
  const infoSub = subjects.find((s) => s.name.includes("Physique") || s.name.includes("SVT")) || subjects[1];
  const frSub = subjects.find((s) => s.name.includes("Français")) || subjects[2];
  const angSub = subjects.find((s) => s.name.includes("Anglais")) || subjects[3];

  // 4. Create Cohort of Students with Varied Attendance Profiles
  const studentProfiles = [
    // Génie Informatique - Gr A
    { first: "Yassine", last: "Alami", mat: "ETU-2026-001", cls: "GI-1 Groupe A", profile: "CRITICAL" }, // > 15%
    { first: "Mehdi", last: "Chraibi", mat: "ETU-2026-002", cls: "GI-1 Groupe A", profile: "VIGILANCE" }, // 10-15%
    { first: "Salma", last: "Bennani", mat: "ETU-2026-003", cls: "GI-1 Groupe A", profile: "NORMAL" },
    { first: "Othmane", last: "Kabbaj", mat: "ETU-2026-004", cls: "GI-1 Groupe A", profile: "REPETITIVE" }, // 3+ abs in Math
    { first: "Houda", last: "El Fassi", mat: "ETU-2026-005", cls: "GI-1 Groupe A", profile: "PENDING" },

    // Génie Informatique - Gr B
    { first: "Anas", last: "Idrissi", mat: "ETU-2026-006", cls: "GI-1 Groupe B", profile: "CRITICAL" }, // > 15%
    { first: "Khadija", last: "Tazi", mat: "ETU-2026-007", cls: "GI-1 Groupe B", profile: "NORMAL" },
    { first: "Hamza", last: "Mansouri", mat: "ETU-2026-008", cls: "GI-1 Groupe B", profile: "NORMAL" },
    { first: "Zineb", last: "Berrada", mat: "ETU-2026-009", cls: "GI-1 Groupe B", profile: "VIGILANCE" },

    // Management & Finance - Gr A
    { first: "Amine", last: "Amrani", mat: "ETU-2026-010", cls: "MF-1 Groupe A", profile: "CRITICAL" }, // > 15%
    { first: "Nadia", last: "Tahiri", mat: "ETU-2026-011", cls: "MF-1 Groupe A", profile: "NORMAL" },
    { first: "Youssef", last: "Lahlou", mat: "ETU-2026-012", cls: "MF-1 Groupe A", profile: "REPETITIVE" },
    { first: "Sara", last: "Naciri", mat: "ETU-2026-013", cls: "MF-1 Groupe A", profile: "PENDING" },

    // Management & Finance - Gr B
    { first: "Omar", last: "Belkacem", mat: "ETU-2026-014", cls: "MF-2 Groupe B", profile: "NORMAL" },
    { first: "Manal", last: "Cherkaoui", mat: "ETU-2026-015", cls: "MF-2 Groupe B", profile: "VIGILANCE" },
    { first: "Reda", last: "Slaoui", mat: "ETU-2026-016", cls: "MF-2 Groupe B", profile: "CRITICAL" },

    // Sciences Data
    { first: "Ayoub", last: "Ghellab", mat: "ETU-2026-017", cls: "Sciences Data 1", profile: "NORMAL" },
    { first: "Rania", last: "Bouzid", mat: "ETU-2026-018", cls: "Sciences Data 1", profile: "NORMAL" },
    { first: "Tariq", last: "El Hachimi", mat: "ETU-2026-019", cls: "Sciences Data 1", profile: "PENDING" },
    { first: "Imane", last: "Zouhair", mat: "ETU-2026-020", cls: "Sciences Data 1", profile: "REPETITIVE" },
  ];

  console.log("Creating students and enrollments...");
  const createdStudents = [];

  for (const p of studentProfiles) {
    const cls = classEntities[p.cls];
    const student = await prisma.student.upsert({
      where: { schoolId_matricule: { schoolId, matricule: p.mat } },
      update: { firstName: p.first, lastName: p.last, active: true },
      create: {
        schoolId,
        matricule: p.mat,
        firstName: p.first,
        lastName: p.last,
        dateOfBirth: new Date("2004-05-15"),
        gender: "M",
        active: true,
      },
    });

    // Enrollment
    await prisma.enrollment.upsert({
      where: { studentId_academicYearId: { studentId: student.id, academicYearId: currentYear.id } },
      update: { classId: cls.id },
      create: {
        schoolId,
        studentId: student.id,
        classId: cls.id,
        academicYearId: currentYear.id,
      },
    });

    createdStudents.push({ ...student, clsId: cls.id, profile: p.profile });
  }

  // 5. Generate Realistic Attendance Sessions across the last 30 days
  console.log("Generating attendance records...");
  const now = new Date();

  // Create 20 session days
  for (let d = 25; d >= 1; d--) {
    const sessionDate = new Date(now.getTime() - d * 86400000);
    // Skip weekends
    if (sessionDate.getDay() === 0 || sessionDate.getDay() === 6) continue;
    sessionDate.setHours(10, 0, 0, 0);

    for (const s of createdStudents) {
      // Determine status based on student profile
      let status: AttendanceStatus = AttendanceStatus.PRESENT;
      let justified = false;
      let justificationStatus = "NON_JUSTIFIE";
      let reason: string | null = null;
      let comment: string | null = null;

      if (s.profile === "CRITICAL") {
        // High absence rate (~25%)
        if (d % 3 === 0) {
          status = AttendanceStatus.ABSENT;
          reason = "Absence non signalée";
        } else if (d % 7 === 0) {
          status = AttendanceStatus.LATE;
        }
      } else if (s.profile === "VIGILANCE") {
        // Moderate absence rate (~12%)
        if (d % 7 === 0) {
          status = AttendanceStatus.ABSENT;
          reason = "Problème de transport";
        } else if (d % 11 === 0) {
          status = AttendanceStatus.LATE;
        }
      } else if (s.profile === "REPETITIVE") {
        // Absences grouped in Mathematics
        if (d % 4 === 0) {
          status = AttendanceStatus.ABSENT;
          reason = "Absence répétitive cours Magistral";
        }
      } else if (s.profile === "PENDING") {
        // Has pending justifications
        if (d === 2 || d === 5) {
          status = AttendanceStatus.ABSENT;
          justificationStatus = "EN_ATTENTE_VALIDATION";
          reason = "Certificat médical d'incapacité temporaire";
          comment = "Dossier médical déposé auprès du bureau de scolarité";
        }
      } else {
        // NORMAL profile: Mostly present, 1 justified absence
        if (d === 14) {
          status = AttendanceStatus.EXCUSED;
          justified = true;
          justificationStatus = "VALIDE";
          reason = "Raison familiale justifiée";
        } else if (d === 8) {
          status = AttendanceStatus.LATE;
        }
      }

      await prisma.attendance.upsert({
        where: {
          studentId_date_classId: {
            studentId: s.id,
            date: sessionDate,
            classId: s.clsId,
          },
        },
        update: {
          status,
          justified,
          justificationStatus,
          reason,
          justificationComment: comment,
        },
        create: {
          schoolId,
          studentId: s.id,
          classId: s.clsId,
          subjectId: mathSub?.id,
          teacherId: teacher1?.id,
          date: sessionDate,
          time: "08:30",
          status,
          justified,
          justificationStatus,
          reason,
          justificationComment: comment,
        },
      });
    }
  }

  // 6. Generate Realistic Grades and Report Cards
  console.log("Generating grades and report cards...");
  for (const s of createdStudents) {
    // Generate 3 grades
    const score1 = s.profile === "CRITICAL" ? 7.5 : s.profile === "VIGILANCE" ? 11.0 : 15.5;
    const score2 = s.profile === "CRITICAL" ? 9.0 : s.profile === "VIGILANCE" ? 12.5 : 16.0;
    const score3 = s.profile === "CRITICAL" ? 8.0 : s.profile === "VIGILANCE" ? 10.5 : 14.0;

    await prisma.grade.createMany({
      data: [
        {
          schoolId,
          studentId: s.id,
          subjectId: mathSub.id,
          termId: term1.id,
          type: GradeType.CONTROLE,
          title: "Contrôle Continu 1",
          score: score1,
          maxScore: 20,
          coefficient: 1.5,
        },
        {
          schoolId,
          studentId: s.id,
          subjectId: infoSub.id,
          termId: term1.id,
          type: GradeType.DEVOIR,
          title: "Projet Pratique",
          score: score2,
          maxScore: 20,
          coefficient: 2.0,
        },
        {
          schoolId,
          studentId: s.id,
          subjectId: frSub.id,
          termId: term1.id,
          type: GradeType.EXAMEN,
          title: "Examen Semestriel",
          score: score3,
          maxScore: 20,
          coefficient: 3.0,
        },
      ],
    });

    const average = Math.round(((score1 * 1.5 + score2 * 2 + score3 * 3) / 6.5) * 100) / 100;

    // Report Card
    await prisma.reportCard.upsert({
      where: { studentId_termId: { studentId: s.id, termId: term1.id } },
      update: { average, published: true },
      create: {
        schoolId,
        studentId: s.id,
        academicYearId: currentYear.id,
        termId: term1.id,
        average,
        published: true,
        signedByDirector: average >= 10,
        appreciation: average >= 14 ? "Excellent travail" : average >= 10 ? "Résultats satisfaisants" : "Avertissement travail",
      },
    });
  }

  console.log("Database successfully enriched with multi-filière academic & attendance dataset!");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
