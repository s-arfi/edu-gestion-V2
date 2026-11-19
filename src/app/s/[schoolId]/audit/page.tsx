import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Badge,
  Card,
  Field,
  Input,
  PageHeader,
  Select,
  Table,
  Td,
  Th,
  EmptyState,
} from "@/components/ui";
import { schoolTrail } from "@/components/breadcrumbs";
import { AutoFilterForm } from "@/components/auto-filter-form";
import { PaginationBar } from "@/components/pagination-bar";
import { parsePage } from "@/lib/list-query";
import { formatDate } from "@/lib/utils";

// Granular Permission Matrix Definitions
const ROLE_PERMISSIONS = [
  {
    module: "1. Administration & Configuration",
    permissions: [
      { name: "Création / Clôture Années scolaires", director: "Validation", admin: "Écriture", comptable: "Aucun", teacher: "Aucun", parent: "Aucun", student: "Aucun" },
      { name: "Gestion des classes et attributions", director: "Lecture", admin: "Écriture", comptable: "Aucun", teacher: "Lecture", parent: "Aucun", student: "Aucun" },
      { name: "Import / Export massif élèves et matières", director: "Lecture", admin: "Écriture", comptable: "Aucun", teacher: "Aucun", parent: "Aucun", student: "Aucun" },
    ],
  },
  {
    module: "2. Pédagogie & Évaluations",
    permissions: [
      { name: "Saisie des notes et devoirs", director: "Lecture", admin: "Lecture", comptable: "Aucun", teacher: "Écriture", parent: "Aucun", student: "Aucun" },
      { name: "Signature officielle bulletins", director: "Validation (Exclusif)", admin: "Aucun", comptable: "Aucun", teacher: "Aucun", parent: "Aucun", student: "Aucun" },
      { name: "Consultation bulletins certifiés", director: "Lecture", admin: "Lecture", comptable: "Aucun", teacher: "Lecture", parent: "Lecture", student: "Lecture" },
      { name: "Suivi avancement du programme", director: "Supervision", admin: "Supervision", comptable: "Aucun", teacher: "Écriture", parent: "Aucun", student: "Lecture" },
    ],
  },
  {
    module: "3. Finances & Comptabilité",
    permissions: [
      { name: "Encaissement frais de scolarité & Reçus", director: "Lecture", admin: "Lecture", comptable: "Écriture", teacher: "Aucun", parent: "Aucun", student: "Aucun" },
      { name: "Gestion des charges & Journal de caisse", director: "Supervision", admin: "Lecture", comptable: "Écriture", teacher: "Aucun", parent: "Aucun", student: "Aucun" },
      { name: "Avoir / Annulation motivée de transaction", director: "Validation", admin: "Validation", comptable: "Écriture motivée", teacher: "Aucun", parent: "Aucun", student: "Aucun" },
      { name: "Validation bourses & remises exceptionnelles", director: "Validation (Obligatoire)", admin: "Lecture", comptable: "Demande", teacher: "Aucun", parent: "Aucun", student: "Aucun" },
      { name: "Relance impayés vers parents", director: "Lecture", admin: "Lecture", comptable: "Écriture", teacher: "Aucun", parent: "Réception", student: "Aucun" },
    ],
  },
  {
    module: "4. Sécurité & Traçabilité",
    permissions: [
      { name: "Consultation intégrale Audit Logs", director: "Accès total", admin: "Accès total", comptable: "Lecture", teacher: "Aucun", parent: "Aucun", student: "Aucun" },
      { name: "Gestion des utilisateurs & rôles", director: "Supervision", admin: "Écriture", comptable: "Aucun", teacher: "Aucun", parent: "Aucun", student: "Aucun" },
    ],
  },
];

function permBadge(level: string) {
  if (level.includes("Exclusif") || level.includes("Obligatoire")) {
    return <Badge tone="danger">{level}</Badge>;
  }
  if (level.includes("Validation") || level.includes("Accès total")) {
    return <Badge tone="info">{level}</Badge>;
  }
  if (level.includes("Écriture")) {
    return <Badge tone="success">{level}</Badge>;
  }
  if (level.includes("Lecture") || level.includes("Supervision")) {
    return <Badge tone="neutral">{level}</Badge>;
  }
  return <span className="text-slate-300 text-xs font-mono">—</span>;
}

export default async function AuditPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{
    action?: string;
    role?: string;
    q?: string;
    page?: string;
    tab?: string;
  }>;
}) {
  const { schoolId } = await params;
  const sp = await searchParams;
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN", "DIRECTOR"]);

  const actionFilter = sp.action || "";
  const roleFilter = sp.role || "";
  const q = (sp.q || "").trim();
  const page = parsePage(sp.page);
  const pageSize = 25;
  const tab = sp.tab || "logs";
  const basePath = `/s/${schoolId}/audit`;

  const where = {
    schoolId,
    ...(actionFilter ? { action: { contains: actionFilter } } : {}),
    ...(roleFilter ? { userRole: roleFilter } : {}),
    ...(q
      ? {
          OR: [
            { userName: { contains: q } },
            { details: { contains: q } },
            { action: { contains: q } },
          ],
        }
      : {}),
  };

  const [totalLogs, logs] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return (
    <div>
      <PageHeader
        title="Audit Logs & Sécurité des Permissions"
        description="Traçabilité en temps réel de toutes les opérations sensibles et matrice granulaire des droits d'accès."
        breadcrumbs={schoolTrail(
          schoolId,
          { label: "Administration", path: "/payments" },
          "Audit & Sécurité"
        )}
      />

      {/* Onglets */}
      <div className="mb-6 flex gap-2 border-b border-slate-200">
        <a
          href={`${basePath}?tab=logs`}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 -mb-px transition-colors ${
            tab === "logs"
              ? "border-[#002b5b] text-[#002b5b]"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          📋 Journal d'Audit Temps Réel ({totalLogs})
        </a>
        <a
          href={`${basePath}?tab=matrix`}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 -mb-px transition-colors ${
            tab === "matrix"
              ? "border-[#002b5b] text-[#002b5b]"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          🛡️ Matrice Granulaire des Permissions
        </a>
      </div>

      {tab === "logs" ? (
        <Card>
          <div className="p-4 border-b border-slate-100">
            <AutoFilterForm className="grid gap-3 sm:grid-cols-3">
              <input type="hidden" name="tab" value="logs" />
              <Field label="Filtrer par Rôle">
                <Select name="role" defaultValue={roleFilter}>
                  <option value="">Tous les rôles</option>
                  <option value="DIRECTOR">Directeur</option>
                  <option value="SCHOOL_ADMIN">Admin</option>
                  <option value="COMPTABLE">Comptable</option>
                  <option value="TEACHER">Enseignant</option>
                  <option value="PARENT">Parent</option>
                </Select>
              </Field>

              <Field label="Filtrer par Action">
                <Select name="action" defaultValue={actionFilter}>
                  <option value="">Toutes les actions</option>
                  <option value="RECORD_FEE_PAYMENT">Encaissement</option>
                  <option value="CANCEL_PAYMENT_AVOIR">Avoir / Annulation</option>
                  <option value="RECORD_EXPENSE">Charge école</option>
                  <option value="SIGN_REPORT_CARD">Signature bulletin</option>
                  <option value="BULK_SIGN_REPORT_CARDS">Signature groupée</option>
                  <option value="APPROVE_DISCOUNT_REQUEST">Approbation remise</option>
                  <option value="CLOSE_ACADEMIC_YEAR">Clôture d'année</option>
                  <option value="ARCHIVE_ACADEMIC_YEAR">Archivage d'année</option>
                  <option value="IMPORT_MASS">Imports massifs</option>
                </Select>
              </Field>

              <Field label="Recherche textuelle">
                <Input
                  name="q"
                  type="search"
                  defaultValue={q}
                  placeholder="Utilisateur, détail, référence..."
                />
              </Field>
            </AutoFilterForm>
          </div>

          {logs.length === 0 ? (
            <div className="p-6">
              <EmptyState message="Aucun événement d'audit ne correspond aux filtres." />
            </div>
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <Th>Horodatage</Th>
                    <Th>Utilisateur</Th>
                    <Th>Rôle</Th>
                    <Th>Action</Th>
                    <Th>Ressource</Th>
                    <Th>Détails de l'événement</Th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/60 transition">
                      <Td className="text-xs text-slate-500 whitespace-nowrap font-mono">
                        {formatDate(log.createdAt)} {new Date(log.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                      </Td>
                      <Td className="font-bold text-[#002b5b] text-xs">
                        {log.userName || "Système"}
                      </Td>
                      <Td>
                        <Badge tone="neutral">{log.userRole || "SYSTÈME"}</Badge>
                      </Td>
                      <Td className="font-mono text-xs font-semibold text-slate-800">
                        {log.action}
                      </Td>
                      <Td className="text-xs text-slate-500 font-mono">
                        {log.resourceType}
                      </Td>
                      <Td className="text-xs text-slate-700 max-w-md">
                        {log.details || "—"}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <div className="p-4 border-t border-slate-100">
                <PaginationBar
                  basePath={basePath}
                  page={page}
                  pageSize={pageSize}
                  total={totalLogs}
                  query={{ action: actionFilter || undefined, role: roleFilter || undefined, q: q || undefined, tab }}
                />
              </div>
            </>
          )}
        </Card>
      ) : (
        <div className="space-y-6">
          <Card className="p-6">
            <h3 className="font-bold text-[#002b5b] text-base mb-1">
              Matrice de Contrôle d'Accès Granulaire (RBAC)
            </h3>
            <p className="text-xs text-[#4b6485] mb-6">
              Politique stricte de séparation des responsabilités entre la Direction Générale, l'Administration, la Comptabilité et le corps professoral.
            </p>

            <div className="space-y-8">
              {ROLE_PERMISSIONS.map((group, gIdx) => (
                <div key={gIdx} className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="bg-slate-50 px-4 py-2.5 font-bold text-xs text-[#002b5b] border-b border-slate-200 uppercase tracking-wide">
                    {group.module}
                  </div>
                  <Table>
                    <thead>
                      <tr>
                        <Th>Fonctionnalité / Action</Th>
                        <Th>Directeur</Th>
                        <Th>Admin</Th>
                        <Th>Comptable</Th>
                        <Th>Enseignant</Th>
                        <Th>Parent</Th>
                        <Th>Élève</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.permissions.map((p, pIdx) => (
                        <tr key={pIdx} className="hover:bg-slate-50/50 transition">
                          <Td className="font-medium text-slate-900 text-xs">{p.name}</Td>
                          <Td>{permBadge(p.director)}</Td>
                          <Td>{permBadge(p.admin)}</Td>
                          <Td>{permBadge(p.comptable)}</Td>
                          <Td>{permBadge(p.teacher)}</Td>
                          <Td>{permBadge(p.parent)}</Td>
                          <Td>{permBadge(p.student)}</Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
