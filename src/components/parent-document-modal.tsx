"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui";
import { createParentDocumentRequestAction } from "@/app/actions/parent-actions";

export interface ParentChildDocInfo {
  id: string;
  firstName: string;
  lastName: string;
  className: string;
  matricule: string;
  dateOfBirth?: string | null;
}

const DOCUMENT_TYPES = [
  {
    code: "CERTIFICAT_SCOLARITE",
    label: "🎓 Certificat de scolarité",
    defaultTitle: "Certificat de scolarité",
    description: "Atteste de l'inscription et de la fréquentation régulière de l'élève (CAF, Mutuelle, Employeur).",
  },
  {
    code: "ATTESTATION_PRESENCE",
    label: "📋 Attestation d'assiduité & présence",
    defaultTitle: "Attestation d'assiduité scolaire",
    description: "Confirme la régularité des présences de l'élève sur la période en cours.",
  },
  {
    code: "RELEVE_NOTES",
    label: "📊 Relevé de notes officiel certifié",
    defaultTitle: "Relevé de notes certifié conforme",
    description: "Document officiel signé par la direction récapitulant les évaluations.",
  },
  {
    code: "ATTESTATION_INSCRIPTION",
    label: "📝 Attestation d'inscription scolaire",
    defaultTitle: "Attestation d'inscription",
    description: "Justifie de l'inscription ferme de l'enfant pour l'année académique active.",
  },
  {
    code: "CERTIFICAT_RADIATION",
    label: "🚪 Certificat de radiation (Exeat)",
    defaultTitle: "Certificat de radiation (Exeat)",
    description: "Requis pour le changement d'établissement scolaire.",
  },
  {
    code: "AUTRE",
    label: "✍️ Autre demande sur mesure",
    defaultTitle: "Demande de document spécifique",
    description: "Toute autre pièce justificative demandée par un organisme extérieur.",
  },
];

export function ParentDocumentRequestModal({
  schoolId,
  childrenList,
}: {
  schoolId: string;
  childrenList: ParentChildDocInfo[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState(childrenList[0]?.id || "");
  const [docType, setDocType] = useState("CERTIFICAT_SCOLARITE");
  const [title, setTitle] = useState(DOCUMENT_TYPES[0].defaultTitle);
  const [description, setDescription] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState<"NUMERIQUE" | "PAPIER">("NUMERIQUE");

  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleTypeChange = (newType: string) => {
    setDocType(newType);
    const preset = DOCUMENT_TYPES.find((d) => d.code === newType);
    if (preset) setTitle(preset.defaultTitle);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || !title.trim()) {
      setErrorMessage("Veuillez renseigner l'élève et l'intitulé.");
      return;
    }

    setErrorMessage(null);
    const fd = new FormData();
    fd.append("studentId", selectedStudentId);
    fd.append("type", docType);
    fd.append("title", title);
    fd.append("description", description);
    fd.append("deliveryMethod", deliveryMethod);

    startTransition(async () => {
      const res = await createParentDocumentRequestAction(schoolId, fd);
      if (res.success) {
        setIsOpen(false);
        setDescription("");
        window.location.reload();
      } else {
        setErrorMessage(res.error || "Erreur lors de la création de la demande.");
      }
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
          setErrorMessage(null);
        }}
        className="inline-flex items-center gap-2 rounded-xl bg-[#002b5b] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#003d80]"
      >
        <span>+</span>
        <span>Nouvelle demande de document</span>
      </button>

      {isOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsOpen(false);
          }}
          className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-4 backdrop-blur-xs animate-fade-in flex items-start sm:items-center justify-center text-left whitespace-normal font-sans"
        >
          <div className="relative my-auto w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-line bg-white p-6 shadow-2xl text-left whitespace-normal font-sans">
            <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#002b5b]">
                  Demande de document administratif
                </h3>
                <p className="text-xs text-[#4b6485]">
                  Transmission immédiate de votre demande au secrétariat de l'école
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1 text-[#4b6485] hover:bg-slate-100 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {errorMessage && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
                ⚠️ {errorMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#4b6485] mb-1.5">
                  Enfant concerné *
                </label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full rounded-xl border border-line bg-[#f8fafc] px-3.5 py-2.5 text-sm font-semibold text-[#002b5b] focus:border-[#002b5b] focus:outline-hidden"
                  required
                >
                  {childrenList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.firstName} {c.lastName} ({c.className} · Matricule {c.matricule})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#4b6485] mb-1.5">
                  Type de document souhaité *
                </label>
                <select
                  value={docType}
                  onChange={(e) => handleTypeChange(e.target.value)}
                  className="w-full rounded-xl border border-line bg-[#f8fafc] px-3.5 py-2.5 text-sm font-semibold text-[#002b5b] focus:border-[#002b5b] focus:outline-hidden"
                  required
                >
                  {DOCUMENT_TYPES.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-[#64748b]">
                  {DOCUMENT_TYPES.find((d) => d.code === docType)?.description}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#4b6485] mb-1.5">
                  Objet / Intitulé *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-line bg-[#f8fafc] px-3.5 py-2 text-sm font-semibold text-[#002b5b] focus:border-[#002b5b] focus:outline-hidden"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#4b6485] mb-1.5">
                  Motif & Organisme destinataire (Optionnel)
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex : Pour dossier CAF / Mutuelle de rentrée, ou inscription club de football."
                  className="w-full rounded-xl border border-line bg-[#f8fafc] p-3 text-xs text-[#002b5b] placeholder:text-[#94a3b8] focus:border-[#002b5b] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#4b6485] mb-1.5">
                  Mode de délivrance souhaité *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label
                    className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-xs font-semibold transition ${
                      deliveryMethod === "NUMERIQUE"
                        ? "border-[#002b5b] bg-[#f4f8fc] text-[#002b5b]"
                        : "border-line bg-white text-[#4b6485]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="deliveryMethod"
                      value="NUMERIQUE"
                      checked={deliveryMethod === "NUMERIQUE"}
                      onChange={() => setDeliveryMethod("NUMERIQUE")}
                      className="text-[#002b5b]"
                    />
                    <div>
                      <p className="font-bold">📱 Numérique (PDF)</p>
                      <p className="text-[10px] text-[#64748b]">Téléchargement direct</p>
                    </div>
                  </label>

                  <label
                    className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-xs font-semibold transition ${
                      deliveryMethod === "PAPIER"
                        ? "border-[#002b5b] bg-[#f4f8fc] text-[#002b5b]"
                        : "border-line bg-white text-[#4b6485]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="deliveryMethod"
                      value="PAPIER"
                      checked={deliveryMethod === "PAPIER"}
                      onChange={() => setDeliveryMethod("PAPIER")}
                      className="text-[#002b5b]"
                    />
                    <div>
                      <p className="font-bold">📄 Copie papier</p>
                      <p className="text-[10px] text-[#64748b]">À retirer à l'accueil</p>
                    </div>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-line">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setIsOpen(false)}
                  disabled={isPending}
                >
                  Annuler
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? "Transmission..." : "Envoyer la demande"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
