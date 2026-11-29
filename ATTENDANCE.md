# Suivi des présences et des absences

La pénalité cumulée de l’année scolaire ajoute 3 points par absence sans justificatif validé et hors dossier en cours de traitement. Les seuils préventifs sont 9 %, 12 % et 15 %. L’étudiant reste éligible à 15 % et dépasse la limite à 18 %. Le déploiement peut régler `ATTENDANCE_POINTS_PER_ABSENCE`, `ATTENDANCE_EXAM_LIMIT` et `ATTENDANCE_WARNING_THRESHOLDS` (liste séparée par des virgules).

Le moteur reconnaît les créneaux hebdomadaires à partir de la classe, de la matière, de l’enseignant, du jour et de l’heure. Il signale aussi trois absences consécutives, trois absences dans la même matière en quatre semaines, et une hausse d’au moins deux absences avec au moins trois absences dans la fenêtre récente de deux semaines.

## Événements d’assiduité

La table `AttendanceEvent` porte les événements `ATTENDANCE_THRESHOLD`, `EXAM_INELIGIBLE` et `ATTENDANCE_PATTERN`. Chaque événement expose `id`, `schoolId`, `academicYearId`, `studentId`, `key`, `type`, `label`, `occurredAt`, `createdAt` et `resolvedAt`. Le consommateur Communication peut lire les événements nouvellement créés dans l’ordre `createdAt, id` et dédupliquer sur `id`. Un événement résolu porte une date de résolution. Une réactivation conserve l’identifiant de l’incident. Les destinataires se déduisent du dossier de l’élève et de ses liens parentaux dans l’école concernée.

Les événements `JUSTIFICATION_APPROVED` et `JUSTIFICATION_REJECTED` sont créés pour chaque décision effective. Leur clé suit le format `justification:<attendanceId>:<auditLogId>`. Le journal d’audit renseigne la transition et le motif du refus.

Les calculs sont effectués pendant la transaction de modification pour l’appel enseignant, l’appel par classe, le dépôt d’un justificatif, sa décision et la correction administrative. Exécuter `npx tsx scripts/rebuild-attendance-alerts.ts <schoolId>` pour initialiser les alertes des dossiers historiques après la migration ou les recalculer après un changement de configuration.

L’API `GET /api/s/{schoolId}/attendance/students/{studentId}` renvoie les enregistrements de l’année courante, leurs statuts de justification, les alertes et le calcul d’éligibilité. L’élève accède à son dossier, le parent aux enfants liés à son compte et l’administration aux dossiers de son école. Pour l’enseignant, le résultat est limité à ses propres appels. Les modifications passent par les actions serveur des interfaces.

## Vérification locale

```sh
npx prisma migrate deploy
npx prisma generate
npx tsx scripts/verify-absence-policy.ts
npx tsx scripts/verify-attendance-policy.ts
npx tsx scripts/verify-attendance-events.mjs
npx tsc --noEmit
```

Le test d’intégration utilise Node.js 22.13 ou une version ultérieure et une base SQLite éphémère. La migration suppose une base gérée par les migrations versionnées. Pour une base précédemment synchronisée avec `prisma db push`, vérifier les colonnes déjà présentes avant d’appliquer la migration.
