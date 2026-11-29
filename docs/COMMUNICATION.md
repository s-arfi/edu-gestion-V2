# Module Communication & Notifications

## Vue d'ensemble

Module centralisé pour :

- Répertoire contacts (étudiants + parents)
- Envois e-mail (SMTP / Nodemailer) et WhatsApp (Cloud API Meta)
- Templates avec variables dynamiques
- Automatisations (absences, seuil 15 %, notes, justificatifs)
- Historique, file d'attente Postgres, audit

Le broadcast **in-app** existant est conservé sur la page Communication.

## Prérequis

1. PostgreSQL (Docker fourni) :

```bash
docker compose up -d
```

Par défaut : `postgresql://edu:edu@localhost:5433/edu_gestion` (port **5433** pour éviter les conflits avec d'autres Postgres locaux).

2. Variables d'environnement : copier `.env.example` → `.env`.

3. Migrations + seed :

```bash
npx prisma migrate deploy
npm run db:seed
npm run dev
```

## Variables d'environnement

| Variable | Rôle |
|----------|------|
| `DATABASE_URL` | PostgreSQL |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | E-mail Nodemailer |
| `WHATSAPP_TOKEN` | Token Graph API Meta |
| `WHATSAPP_PHONE_NUMBER_ID` | ID du numéro Business |
| `WHATSAPP_API_VERSION` | ex. `v21.0` |
| `COMMS_WORKER_SECRET` | Auth Bearer du worker |
| `APP_BASE_URL` | URL publique pour déclencher le worker |
| `COMMS_DEFAULT_PHONE_COUNTRY` | Indicatif (défaut `212`) |

**Sans SMTP / WhatsApp configurés**, les messages passent en `PENDING_CONFIG` ou `FAILED`. Aucun succès simulé.

### SMTP Gmail (gratuit)

1. Activer la validation en 2 étapes sur le compte Google
2. Créer un [mot de passe d'application](https://myaccount.google.com/apppasswords)
3. `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER=...`, `SMTP_PASS=...`

### WhatsApp Cloud API

Créer une app Meta Business, activer WhatsApp, récupérer le token et le Phone Number ID. Les templates Meta approuvés se renseignent dans `MessageTemplate.whatsappTemplateName`.

## UI admin

Sous `/s/[schoolId]/…` (rôle `SCHOOL_ADMIN` / `ADMIN`) :

| Route | Fonction |
|-------|----------|
| `/communication` | Hub + broadcast in-app |
| `/communication/contacts` | Répertoire + filtres |
| `/communication/send` | Campagnes |
| `/communication/templates` | Bibliothèque |
| `/communication/history` | Suivi / relances (`DIRECTOR` en lecture) |
| `/tracks` | CRUD filières + affectation classes |

Les **enseignants** n'ont pas accès aux coordonnées parents via ce module.

## API / événements pour les autres modules

### Hooks automatisation (`src/lib/comms/automation.ts`)

| Fonction | Quand l'appeler |
|----------|-----------------|
| `onAbsenceRecorded({ schoolId, studentId, attendanceId, date, status, … })` | Après enregistrement ABSENT/LATE |
| `maybeNotifyAbsenceThreshold({ schoolId, studentId })` | Après validation/refus justificatif |
| `onGradesPublished({ schoolId, studentId, termName, resourceId })` | Publication bulletin / notes |
| `onJustificatifPendingOrMissing({ …, kind })` | Justificatif en attente ou manquant |
| `getStudentExamBlockStatus(studentId)` | Lire `examBlocked` + taux pour examens |

Règle seuil : **1 absence non justifiée = 3 %** ; dès **≥ 15 %** (5 séances) → notification étudiant + parent et `Student.examBlocked = true`.

### Worker file d'attente

```http
POST /api/internal/comms-worker
Authorization: Bearer $COMMS_WORKER_SECRET
Content-Type: application/json

{ "limit": 25 }
```

Les campagnes appellent aussi ce endpoint en fire-and-forget après enqueue.

Jobs Postgres : table `OutboundMessageJob` avec `FOR UPDATE SKIP LOCKED`.

### Envoi programmatique

```ts
import { enqueueCampaignMessages } from "@/lib/comms";

await enqueueCampaignMessages({
  schoolId,
  channel: "EMAIL",
  subject: "…",
  body: "Bonjour {{nom_etudiant}}",
  targets: [{ kind: "STUDENT", studentId, channels: ["EMAIL"] }],
  audienceMeta: { source: "custom" },
  idempotencyPrefix: "custom:event:123",
});
```

## Modèles Prisma ajoutés

- `Track` (filière), `Class.trackId?`
- `Student` / `Parent` : `commsOptOut`, `phoneInvalid`, `whatsappOptIn` (parent), `examBlocked` (étudiant)
- `MessageTemplate`, `CommunicationCampaign`, `CommunicationLog`, `OutboundMessageJob`

## Tests

```bash
npm test
```

Couvre templates, seuil absences, validation téléphone/e-mail, sélection destinataires, providers sans credentials, contrat d'autorisations, idempotence.

## Audit

Les campagnes et relances journalisent `COMMS_SEND` via `logAuditEvent`.
