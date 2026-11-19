import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  Table,
  Td,
  Th,
} from "@/components/ui";
import { formatDate, fullName } from "@/lib/utils";
import {
  ParentDocumentRequestModal,
  type ParentChildDocInfo,
} from "@/components/parent-document-modal";
import { ParentCertificateViewer } from "@/components/parent-certificate-viewer";

export default async function ParentDocumentsPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  const { user, school } = await requireSchoolAccess(schoolId, [
    "PARENT",
    "SCHOOL_ADMIN",
  ]);

  const parent = await prisma.parent.findFirst({
    where: { schoolId, userId: user.id },
    include: {
      children: {
        include: {
          student: {
            include: {
              enrollments: {
                include: { class: true, academicYear: true },
                orderBy: { createdAt: "desc" },
                take: 1,
              },
            },
          },
        },
      },
    },
  });

  if (!parent || parent.children.length === 0) {
    return <EmptyState message="Aucun enfant rattaché à ce compte parent." />;
  }

  const children = parent.children.map((c) => c.student);
  const studentIds = children.map((s) => s.id);

  const childrenList: ParentChildDocInfo[] = children.map((c) => ({
    id: c.id,
    firstName: c.firstName,
    lastName: c.lastName,
    className: c.enrollments[0]?.class.name || "Classe",
    matricule: c.matricule || "N/A",
    dateOfBirth: c.dateOfBirth?.toISOString() || null,
  }));

  const requests = await prisma.administrativeRequest.findMany({
    where: {
      schoolId,
      studentId: { in: studentIds },
    },
    include: {
      student: {
        include: {
          enrollments: {
            include: { class: true, academicYear: true },
            take: 1,
            orderBy: { createdAt: "desc" },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents administratifs & Scolarité"
        description="Commandez vos certificats de scolarité, attestations de présence et relevés officiels pour vos démarches."
        actions={
          <ParentDocumentRequestModal
            schoolId={schoolId}
            childrenList={childrenList}
          />
        }
      />

      {/* Bandeau d'information réglementaire */}
      <div className="rounded-2xl border border-sky-200 bg-gradient-to-r from-sky-50 to-indigo-50/50 p-5 shadow-xs">
        <div className="flex items-start gap-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#002b5b] text-lg text-white shadow-xs">
            📑
          </span>
          <div className="space-y-1 text-xs">
            <h3 className="font-bold text-[#002b5b] text-sm">
              Délivrance officielle des attestations & certificats
            </h3>
            <p className="text-[#4b6485] leading-relaxed">
              Toutes les demandes sont traitées sous <strong>24h à 48h ouvrées</strong> par le secrétariat de l'établissement. Dès validation par l'administration, vos documents numériques certifiés conformes sont téléchargeables immédiatement en format PDF avec signature et sceau officiel.
            </p>
            <p className="text-[11px] text-[#4b6485]">
              Pour les versions papier à retirer à l'accueil, une notification vous informe dès que l'enveloppe est prête.
            </p>
          </div>
        </div>
      </div>

      {/* Cartes d'accès rapide pour chaque enfant */}
      <div className="grid gap-4 sm:grid-cols-2">
        {children.map((child) => {
          const enrollment = child.enrollments[0];
          return (
            <Card key={child.id} className="p-5 border border-line bg-surface shadow-xs">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#002b5b] font-bold text-white text-sm">
                    {child.firstName[0]}
                    {child.lastName[0]}
                  </div>
                  <div>
                    <h4 className="font-bold text-[#002b5b] text-sm">
                      {fullName(child.firstName, child.lastName)}
                    </h4>
                    <p className="text-xs text-[#4b6485]">
                      {enrollment ? enrollment.class.name : "Classe"} · Matricule {child.matricule}
                    </p>
                  </div>
                </div>

                <ParentCertificateViewer
                  data={{
                    schoolName: school.name,
                    studentName: fullName(child.firstName, child.lastName),
                    matricule: child.matricule || "N/A",
                    className: enrollment ? enrollment.class.name : "Classe",
                    academicYear: enrollment ? enrollment.academicYear.name : "2024-2025",
                    dateOfBirth: child.dateOfBirth?.toISOString() || null,
                    requestTitle: "Certificat de scolarité officiel",
                    requestType: "CERTIFICAT_SCOLARITE",
                  }}
                />
              </div>
            </Card>
          );
        })}
      </div>

      {/* Tableau d'historique des demandes */}
      <Card className="overflow-hidden border border-line bg-surface p-0 shadow-sm">
        <div className="border-b border-line bg-[#f8fafc] px-6 py-4">
          <h3 className="text-base font-bold text-[#002b5b]">
            Historique de vos demandes administratives
          </h3>
          <p className="text-xs text-[#4b6485]">
            Suivez l'état d'instruction de vos certificats et attestations
          </p>
        </div>

        {requests.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#4b6485]">
            <p className="text-base font-bold text-[#002b5b]">
              Aucune demande de document enregistrée.
            </p>
            <p className="mt-1 text-xs text-[#64748b]">
              Cliquez sur le bouton "+ Nouvelle demande de document" en haut à droite pour commander un certificat.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Élève</Th>
                  <Th>Document demandé</Th>
                  <Th>Détails / Motif</Th>
                  <Th>Statut</Th>
                  <Th>Action</Th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => {
                  const enrollment = r.student.enrollments[0];
                  const isValidated = r.status === "VALIDEE" || r.status === "TRAITE";
                  const isRejected = r.status === "REJETEE" || r.status === "REFUSE";

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition">
                      <Td className="whitespace-nowrap text-xs font-semibold text-[#4b6485]">
                        {formatDate(r.createdAt)}
                      </Td>
                      <Td>
                        <p className="font-bold text-[#002b5b] text-sm">
                          {fullName(r.student.firstName, r.student.lastName)}
                        </p>
                        <p className="text-[11px] text-[#4b6485]">
                          {enrollment ? enrollment.class.name : "Classe"}
                        </p>
                      </Td>
                      <Td>
                        <span className="font-bold text-[#002b5b] text-xs">
                          {r.title}
                        </span>
                      </Td>
                      <Td className="text-xs text-[#4b6485] max-w-[220px]">
                        <p className="truncate">{r.description || "—"}</p>
                        {r.responseNote && (
                          <p className="text-[11px] font-semibold text-rose-600 mt-0.5">
                            Note secrétariat : {r.responseNote}
                          </p>
                        )}
                      </Td>
                      <Td>
                        <Badge
                          tone={
                            isValidated
                              ? "success"
                              : isRejected
                                ? "danger"
                                : "warning"
                          }
                        >
                          {isValidated
                            ? "✓ Validée & Disponible"
                            : isRejected
                              ? "Refusée"
                              : "En cours d'instruction"}
                        </Badge>
                      </Td>
                      <Td className="text-right whitespace-nowrap">
                        {isValidated ? (
                          <ParentCertificateViewer
                            data={{
                              schoolName: school.name,
                              studentName: fullName(r.student.firstName, r.student.lastName),
                              matricule: r.student.matricule || "N/A",
                              className: enrollment ? enrollment.class.name : "Classe",
                              academicYear: enrollment ? enrollment.academicYear.name : "2024-2025",
                              dateOfBirth: r.student.dateOfBirth?.toISOString() || null,
                              requestTitle: r.title,
                              requestType: r.type,
                              approvedDate: r.updatedAt,
                            }}
                          />
                        ) : (
                          <span className="text-xs text-[#64748b]">
                            {isRejected ? "Non délivré" : "Traitement sous 48h"}
                          </span>
                        )}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </div>
        )}
      </Card>
    </div>
  );
}
