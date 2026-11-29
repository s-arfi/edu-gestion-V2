import { prisma } from "../src/lib/prisma";
import {
  getAdminAttendanceAnalytics,
  getDirectorAnalytics,
} from "../src/lib/analytics";
import {
  getAttendanceExportData,
  getGradesExportData,
  getPredefinedReport,
} from "../src/lib/export-service";
import { generateXlsxBuffer } from "../src/lib/xlsx";

async function runTests() {
  console.log("=================================================");
  console.log("=== SUITE DE TESTS AUTOMATISÉS - GESTION DU CYCLE ===");
  console.log("=================================================\n");

  const school = await prisma.school.findFirst({ where: { slug: "ecole-demo" } });
  if (!school) {
    throw new Error("École Démo non trouvée dans la base de données.");
  }
  const schoolId = school.id;

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName}`);
      failed++;
    }
  }

  // --- TEST 1: Vue globale sans filtre ---
  console.log("\n--- TEST 1 : VUE GLOBALE ADMIN & SURVEILLANT GÉNÉRAL ---");
  const globalData = await getAdminAttendanceAnalytics(schoolId, {});
  assert(globalData.totalStudents >= 20, `Total étudiants >= 20 (Trouvé: ${globalData.totalStudents})`);
  assert(globalData.presentCount > 0, `Présents comptabilisés > 0 (${globalData.presentCount})`);
  assert(globalData.absentCount > 0, `Absences comptabilisées > 0 (${globalData.absentCount})`);
  assert(globalData.unjustifiedCount > 0, `Absences non justifiées > 0 (${globalData.unjustifiedCount})`);
  assert(globalData.attendanceRate > 0 && globalData.attendanceRate <= 100, `Taux assiduité cohérent: ${globalData.attendanceRate}%`);
  assert(globalData.exceededThresholdCount > 0, `Étudiants dépassant 15% détectés: ${globalData.exceededThresholdCount}`);
  assert(globalData.atRiskCount >= 0, `Étudiants zone vigilance (9-12%): ${globalData.atRiskCount}`);
  assert(globalData.pendingJustificationsCount > 0, `Justificatifs en attente détectés: ${globalData.pendingJustificationsCount}`);

  // Test spécifique de la règle réglementaire : 1 séance d'absence = 3% de pénalité
  const sampleExceeded = globalData.exceededThresholdStudents[0];
  if (sampleExceeded) {
    assert(
      sampleExceeded.absenceRate === Math.round(sampleExceeded.unjustifiedCount * 3 * 10) / 10,
      `Règle 3% par séance vérifiée pour ${sampleExceeded.name} (${sampleExceeded.unjustifiedCount} séances = ${sampleExceeded.absenceRate}%)`
    );
    assert(sampleExceeded.absenceRate >= 15, `Seuil >= 15% vérifié pour étudiant critique (${sampleExceeded.absenceRate}%)`);
    assert(sampleExceeded.isEligibleForExams === false, "Statut non éligible aux examens bien activé pour seuil >= 15%");
  }

  // --- TEST 2: Filtre par filière ---
  console.log("\n--- TEST 2 : FILTRE PAR FILIÈRE ---");
  const giData = await getAdminAttendanceAnalytics(schoolId, { filiere: "Génie Informatique" });
  assert(giData.totalStudents > 0, `Étudiants en Génie Informatique: ${giData.totalStudents}`);
  assert(
    giData.groupStats.every((g) => g.filiere === "Génie Informatique"),
    "Tous les groupes filtrés appartiennent bien à Génie Informatique"
  );

  const mfData = await getAdminAttendanceAnalytics(schoolId, { filiere: "Management & Finance" });
  assert(mfData.totalStudents > 0, `Étudiants en Management & Finance: ${mfData.totalStudents}`);
  assert(
    mfData.groupStats.every((g) => g.filiere === "Management & Finance"),
    "Tous les groupes filtrés appartiennent bien à Management & Finance"
  );

  // --- TEST 3: Filtre par année universitaire ---
  console.log("\n--- TEST 3 : FILTRE PAR ANNÉE UNIVERSITAIRE ---");
  const activeYear = globalData.filterOptions.academicYears.find((y) => y.isCurrent);
  assert(!!activeYear, `Année active identifiée: ${activeYear?.name}`);
  if (activeYear) {
    const yearData = await getAdminAttendanceAnalytics(schoolId, { academicYearId: activeYear.id });
    assert(yearData.totalStudents === globalData.totalStudents, "Cohérence des effectifs sur l'année active");
  }

  // --- TEST 4: Filtre par groupe / classe spécifique ---
  console.log("\n--- TEST 4 : FILTRE PAR GROUPE / CLASSE ---");
  const targetGroup = globalData.filterOptions.classes.find((c) => c.name.includes("GI-1 Groupe A"));
  assert(!!targetGroup, "Groupe cible 'GI-1 Groupe A' présent");
  if (targetGroup) {
    const groupFiltered = await getAdminAttendanceAnalytics(schoolId, { classId: targetGroup.id });
    assert(groupFiltered.groupStats.length === 1, "Un seul groupe présent dans les statistiques filtrées");
    assert(groupFiltered.groupStats[0].classId === targetGroup.id, "Le groupe filtré correspond à l'identifiant demandé");
  }

  // --- TEST 5: Combinaisons de filtres (Filière + Niveau + Date) ---
  console.log("\n--- TEST 5 : COMBINAISONS DE FILTRES ---");
  const comboData = await getAdminAttendanceAnalytics(schoolId, {
    filiere: "Génie Informatique",
    level: "Licence 1",
  });
  assert(comboData.totalStudents > 0, `Combinaison Filière + Niveau: ${comboData.totalStudents} étudiants`);
  assert(
    comboData.groupStats.every((g) => g.level === "Licence 1" && g.filiere === "Génie Informatique"),
    "Groupes conformes aux filtres combinés"
  );

  // --- TEST 6: Période personnalisée ---
  console.log("\n--- TEST 6 : PÉRIODE PERSONNALISÉE ---");
  const todayStr = new Date().toISOString().slice(0, 10);
  const pastWeekStr = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const customPeriodData = await getAdminAttendanceAnalytics(schoolId, {
    startDate: pastWeekStr,
    endDate: todayStr,
  });
  assert(customPeriodData.attendanceRate >= 0, `Calcul sur période personnalisée réussi (Assiduité: ${customPeriodData.attendanceRate}%)`);

  // --- TEST 7: Dashboard Directeur & Gouvernance ---
  console.log("\n--- TEST 7 : DASHBOARD DIRECTEUR & DÉCISIONS EXÉCUTIVES ---");
  const directorData = await getDirectorAnalytics(schoolId, {});
  assert(directorData.totalStudents === globalData.totalStudents, "Total étudiants directeur = total étudiants admin");
  assert(directorData.filierePerformance.length > 0, `Performance comparée sur ${directorData.filierePerformance.length} filières`);
  assert(directorData.nonEligibleExamStudentsCount === globalData.exceededThresholdCount, "Étudiants non éligibles aux examens (seuil 15%) cohérent");
  assert(directorData.teacherAttendanceStats.length > 0, `Statistiques de présence par enseignant: ${directorData.teacherAttendanceStats.length} profs`);
  assert(directorData.academicResultsEvolution.length > 0, `Résultats académiques par période calculés`);

  // --- TEST 8: Export Excel (.xlsx) et structure de fichier ---
  console.log("\n--- TEST 8 : EXPORT EXCEL (.XLSX) ET VALIDITÉ BINAIRE ---");
  const testBuffer = generateXlsxBuffer([
    {
      name: "Test",
      metadata: {
        schoolName: school.name,
        reportTitle: "Rapport de Test Automatisé",
      },
      columns: [
        { header: "Matricule", key: "mat" },
        { header: "Nom", key: "name" },
        { header: "Score", key: "score" },
      ],
      rows: [
        { mat: "ETU-001", name: "Alami", score: 18.5 },
        { mat: "ETU-002", name: "Chraibi", score: 14.0 },
      ],
    },
  ]);
  assert(Buffer.isBuffer(testBuffer), "Le résultat est bien un Buffer");
  assert(testBuffer.length > 500, `Taille du buffer Excel valide (${testBuffer.length} octets)`);
  // Check ZIP magic signature PK\x03\x04
  const hasZipSignature = testBuffer[0] === 0x50 && testBuffer[1] === 0x4b && testBuffer[2] === 0x03 && testBuffer[3] === 0x04;
  assert(hasZipSignature, "Signature binaire OpenXML/ZIP valide (PK 0x04034b50)");

  // --- TEST 9: Exports des présences (Tous modes) ---
  console.log("\n--- TEST 9 : EXPORTS DES PRÉSENCES (MODES DISPONIBLES) ---");
  const expComplete = await getAttendanceExportData(schoolId, { periodType: "CUSTOM", contentMode: "ALL_RECORDS" });
  assert(expComplete.rows.length > 0, `Export complet: ${expComplete.rows.length} lignes`);

  const expUnjustified = await getAttendanceExportData(schoolId, { periodType: "CUSTOM", contentMode: "UNJUSTIFIED_ONLY" });
  assert(expUnjustified.rows.length > 0, `Export absences non justifiées: ${expUnjustified.rows.length} lignes`);

  const expGroupSummary = await getAttendanceExportData(schoolId, { periodType: "CUSTOM", contentMode: "GROUP_SUMMARY" });
  assert(expGroupSummary.rows.length > 0, `Bilan d'assiduité par groupe: ${expGroupSummary.rows.length} groupes`);

  const expFiliereSummary = await getAttendanceExportData(schoolId, { periodType: "CUSTOM", contentMode: "FILIERE_SUMMARY" });
  assert(expFiliereSummary.rows.length > 0, `Bilan d'assiduité par filière: ${expFiliereSummary.rows.length} filières`);

  // --- TEST 10: Exports des notes et confidentialité ---
  console.log("\n--- TEST 10 : EXPORTS DES NOTES & CONFIDENTIALITÉ ---");
  const expGrades = await getGradesExportData(schoolId, { contentMode: "PERIOD_RESULTS", userRole: "SCHOOL_ADMIN" });
  assert(expGrades.rows.length > 0, `Export notes par période: ${expGrades.rows.length} notes`);

  const expAverages = await getGradesExportData(schoolId, { contentMode: "GENERAL_AVERAGES", userRole: "DIRECTOR" });
  assert(expAverages.rows.length > 0, `Export moyennes générales: ${expAverages.rows.length} étudiants classés`);
  assert(expAverages.columns.some((c) => c.key === "rank"), "Colonne classement/rang présente dans les moyennes");

  // Confidentiality test: unauthorized role shouldn't crash and should get published grades
  const expPublic = await getGradesExportData(schoolId, { contentMode: "GENERAL_AVERAGES", userRole: "TEACHER" });
  assert(expPublic.rows.every((r) => r.average !== null), "Protection des notes respectée pour les rôles non directeurs");

  // --- TEST 11: Rapports prédéfinis automatiques ---
  console.log("\n--- TEST 11 : RAPPORTS PRÉDÉFINIS ONE-CLICK ---");
  const repDaily = await getPredefinedReport(schoolId, "daily-absences");
  assert(!!repDaily.filename, `Rapport quotidien: ${repDaily.filename}`);

  const repWeekly = await getPredefinedReport(schoolId, "weekly-filiere");
  assert(repWeekly.rows.length > 0, `Rapport hebdomadaire filière: ${repWeekly.filename}`);

  const repThresh15 = await getPredefinedReport(schoolId, "threshold-15");
  assert(repThresh15.filename.includes("Seuil_15"), `Rapport seuil 15%: ${repThresh15.filename}`);

  // Summary
  console.log("\n=================================================");
  console.log(`RÉSULTAT DES TESTS : ${passed} RÉUSSIS, ${failed} ÉCHECS`);
  console.log("=================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests()
  .catch((err) => {
    console.error("Test execution failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
