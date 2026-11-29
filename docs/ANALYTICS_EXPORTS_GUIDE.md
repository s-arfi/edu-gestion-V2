# Guide Technique & Utilisateur : Module d'Assiduité, Tableaux de Bord & Exports

Ce document détaille l'architecture, le fonctionnement et l'utilisation du module d'assiduité, des tableaux de bord analytiques et du système d'exportation certifié d'EduGestion.

---

## 1. Architecture Générale et Modèles de Données

Le module s'appuie sur le schéma relationnel Prisma (SQLite en développement/production) et le design system moderne d'EduGestion :

- **`AcademicYear` & `Term`** : Gestion des années universitaires (active, clôturée, archivée) et découpage en trimestres/semestres.
- **`Class`** : Représente les groupes d'étudiants avec intégration native de la **Filière** (`filiere`), du **Niveau d'étude** (`level`) et de la capacité d'accueil.
- **`Student` & `Enrollment`** : Inscription annuelle des étudiants avec matricule certifié, historique et données d'identité.
- **`Teacher` & `TeacherAssignment`** : Enseignants en exercice, affectations par matière et volume horaire prévisionnel.
- **`Subject`** : Matières, codes et coefficients.
- **`Attendance`** : Pointages d'assiduité avec horodatage, statut (`PRESENT`, `ABSENT`, `LATE`, `EXCUSED`), indicateurs de justification (`justified`, `justificationStatus`), et pièces jointes.
- **`Grade` & `ReportCard`** : Notes d'évaluation (contrôles, devoirs, examens) et bulletins officiels.
- **`AuditLog`** : Journalisation inaltérable des exports et actions sensibles.

---

## 2. Dashboard Administrateur / Surveillant Général

Accessible via le tableau de bord principal de l'établissement (`/s/[schoolId]`) pour le rôle `SCHOOL_ADMIN` (et `ADMIN`).

### A. Les 10 Indicateurs Clés en Temps Réel
1. **Total Étudiants** : Effectif actif filtré selon les critères.
2. **Étudiants Présents** : Séances pointées conformes.
3. **Total Absences** : Cumul des absences justifiées et non justifiées.
4. **Absences Justifiées** : Absences régularisées avec certificat médical ou motif parental validé.
5. **Absences Non Justifiées** : Absences pénalisantes impactant directement le dossier étudiant.
6. **Retards Enregistrés** : Suivi de la ponctualité aux cours.
7. **Taux Global d'Assiduité** : Ratio `(Présences + Justifiées) / Total des Séances`.
8. **Dépassant Seuil 15%** : Étudiants ayant franchi le seuil d'élimination légale et devenus **non éligibles aux examens**.
9. **Justificatifs en Attente** : Demandes soumises par les familles/étudiants en attente de visa par la Vie Scolaire.
10. **Étudiants à Risque (Zone Vigilance)** : Étudiants se situant entre 10% et 14.9% d'absence.

### B. Filtres Dynamiques Multicritères
- **Filière** : Génie Informatique, Management & Finance, Sciences Appliquées, etc.
- **Année Universitaire** : Filtrage historique ou sur l'année en cours.
- **Niveau d'Étude** : Licence 1, Licence 2, Master 1, Collège, etc.
- **Groupe / Classe** : Sélection ciblée d'un groupe spécifique.
- **Matière** : Filtrage par discipline.
- **Enseignant** : Suivi par professeur responsable.
- **Période Personnalisée** : Plage de dates libre (date de début et date de fin).
- **Raccourci "Vue globale sans filtre"** : Réinitialise instantanément tous les paramètres.

### C. Visualisations Analytiques
- **Évolution Chronologique** : Histogrammes hebdomadaires et mensuels des absences et de l'assiduité.
- **Comparaison des Filières** : Taux d'absentéisme comparé par filière d'études.
- **Répartition Disciplinaire** : Ventilation graphique des absences justifiées, non justifiées et en attente.
- **Pyramide de Vigilance** : Proportion d'étudiants en statut Normal, Vigilance et Critique.
- **Comparaison Inter-Annuelle** : Suivi historique de l'assiduité sur plusieurs promotions.

### D. Tableaux Administratifs Interactifs
- **Top Absences** : Classement des étudiants ayant le volume d'absence le plus élevé.
- **Dépassant 15%** : Liste d'alerte des étudiants non éligibles aux examens.
- **Approchant le Seuil** : Liste préventive des étudiants en zone d'alerte.
- **Absences Répétitives** : Détection des étudiants ayant 3 absences ou plus dans la même matière.
- **Justificatifs en Attente** : Gestion et validation directe des certificats médicaux.
- **Groupes les Plus Absents** : Suivi des classes nécessitant un recadrage pédagogique.

---

## 3. Dashboard Directeur (Gouvernance & Décisions Exécutives)

Accessible via `/s/[schoolId]/director` pour les rôles `DIRECTOR` et `SCHOOL_ADMIN`.

- **Supervision Exécutive** : Taux d'assiduité institutionnel et effectif total.
- **Non-Éligibilité aux Examens** : Alerte institutionnelle sur les étudiants disqualifiés par le seuil des 15%.
- **Benchmarks par Filière** : Comparatif croisé des taux d'assiduité et des volumes de séances par filière.
- **Moyennes Générales par Groupe** : Comparatif des résultats académiques et taux de réussite par classe.
- **Évolution des Résultats Académiques** : Progression trimestre par trimestre.
- **Suivi des Enseignants** : Séances planifiées vs tenues et assiduité moyenne des étudiants par cours.

---

## 4. Système d'Exportation des Présences et Absences

Accessible via le menu latéral ou l'URL `/s/[schoolId]/attendance/export`.

### Périodes Disponibles
- **Journalier** : Date du jour ou date sélectionnée.
- **Hebdomadaire** : Semaine calendaire complète (du lundi au dimanche).
- **Mensuel** : Mois complet de référence.
- **Période Personnalisée** : Plage libre avec sélecteur de date début et fin.

### Types de Contenus Exportables
1. Liste complète des présences et absences.
2. Liste de toutes les absences (justifiées et non justifiées).
3. Liste exclusive des absences justifiées.
4. Liste exclusive des absences non justifiées.
5. Liste des retards.
6. Historique individuel d'un étudiant sélectionné.
7. Bilan d'assiduité consolidé par groupe / classe.
8. Bilan d'assiduité consolidé par filière.

---

## 5. Système d'Exportation des Notes & Résultats Académiques

Accessible via le menu latéral ou l'URL `/s/[schoolId]/grades/export`.

- **Types de Procès-Verbaux** :
  - Résultats détaillés d'une période d'évaluation.
  - Export des moyennes générales avec **classement / rang** des étudiants.
  - Export des notes par groupe / classe.
  - Export des notes par filière.
  - Export annuel consolidé.
- **Confidentialité & Règle Métier** :
  - Les notes et bulletins non validés ou non publiés sont automatiquement masqués pour les profils non directoriaux.

---

## 6. Formats d'Export et Qualité

### Format Excel (.xlsx)
- Généré par le moteur OpenXML pur TypeScript (`src/lib/xlsx.ts`) sans dépendance tierce.
- En-tête institutionnel complet (Nom de l'école, Titre du rapport, Période, Filtres appliqués, Date de génération).
- Palette institutionnelle EduGestion : en-têtes bleu nuit (`#002B5B`), texte blanc gras, alternance de lignes zébrées subtiles.
- Largeurs de colonnes ajustées dynamiquement selon le contenu.
- Nommage automatique normalisé, ex : `Absences_Genie_Informatique_2026.xlsx`, `Bilan_Assiduite_Groupes_2026.xlsx`.

### Format PDF & Aperçu Imprimable
- Accessible via `/s/[schoolId]/export/pdf`.
- Mise en page conforme aux standards administratifs A4 paysage / portrait.
- Intègre le logo, le titre, la période, les filtres appliqués, la pagination automatique et le **sceau officiel de visa électronique**.

### Rapports Prédéfinis Automatiques (Téléchargement 1 Clic)
1. `daily-absences` : Rapport quotidien des absences du jour.
2. `weekly-filiere` : Bilan hebdomadaire par filière.
3. `monthly-group` : Bilan mensuel par groupe / classe.
4. `threshold-15` : Rapport des étudiants dépassant les 15% (non éligibles aux examens).
5. `unjustified-absences` : Rapport des absences non justifiées (pénalités).
6. `results-filiere` : Rapport des résultats académiques par filière.
7. `averages-group` : Rapport des moyennes et classements par groupe.

---

## 7. Sécurité & Performance

- **Requêtes optimisées** : Pagination serveur, indexation sur les clés étrangères (`schoolId`, `studentId`, `date`, `classId`).
- **Contrôle d'accès strict** : `requireSchoolAccess(schoolId, ["SCHOOL_ADMIN", "DIRECTOR"])`.
- **Traçabilité** : Chaque export Excel ou PDF est automatiquement consigné dans le registre inaltérable `AuditLog` avec l'identité de l'opérateur, son rôle, la ressource exportée et l'horodatage.
- **Règle Zéro Émoji** : Vérifiée à 100% sur l'ensemble des fichiers sources (`0 émoji` détecté).

---

## 8. Exécution des Tests Automatisés

Pour valider l'ensemble des fonctionnalités et la cohérence de la base de données :

```bash
npx tsx tests/analytics-and-exports.test.ts
```

Résultat attendu : **39 tests réussis, 0 échecs**, couvrant l'ensemble des filtres, calculs de seuils, exports Excel, PDF, et permissions.
