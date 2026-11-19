"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { formatDate } from "@/lib/utils";

export interface CertificateData {
  schoolName: string;
  studentName: string;
  matricule: string;
  className: string;
  academicYear: string;
  dateOfBirth?: string | null;
  requestTitle: string;
  requestType: string;
  approvedDate?: string | Date;
}

export function ParentCertificateViewer({
  data,
}: {
  data: CertificateData;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Fermer la modal avec la touche Échap
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  // Bloquer le scroll d'arrière-plan quand la modal est ouverte
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  const handlePrint = () => {
    window.print();
  };

  const modalContent = isOpen && mounted ? (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) setIsOpen(false);
      }}
      className="fixed inset-0 z-50 overflow-y-auto bg-black/60 p-3 sm:p-6 backdrop-blur-xs animate-fade-in flex items-start sm:items-center justify-center print:p-0 print:bg-white print:static print:overflow-visible text-left whitespace-normal font-sans"
    >
      <div className="relative my-auto w-full max-w-2xl rounded-2xl border border-line bg-white p-4 sm:p-6 md:p-8 shadow-2xl print:border-none print:shadow-none print:p-0 text-left whitespace-normal font-sans">
        {/* Barre d'action supérieure */}
        <div className="mb-4 sm:mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3 sm:pb-4 print:hidden">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#002b5b] text-sm text-white font-bold">
              ✓
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#002b5b]">
                Attestation officielle
              </p>
              <p className="text-[11px] text-[#4b6485]">
                Certifiée conforme · Prête à imprimer
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#002b5b] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#003d80] transition"
            >
              <span>🖨️</span>
              <span>Imprimer / PDF</span>
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="inline-flex items-center gap-1 rounded-xl border border-line bg-slate-100 hover:bg-slate-200 px-3 py-2 text-xs font-bold text-slate-700 transition"
            >
              ✕ Fermer
            </button>
          </div>
        </div>

        {/* Document Officiel */}
        <div className="rounded-xl border-2 sm:border-4 sm:border-double border-[#002b5b] p-5 sm:p-8 text-[#002b5b] font-serif bg-[#fdfdfd] text-left whitespace-normal shadow-xs">
          {/* En-tête */}
          <div className="text-center border-b-2 border-[#002b5b] pb-4 mb-5">
            <p className="text-[10px] sm:text-[11px] font-sans font-bold tracking-widest uppercase text-[#4b6485]">
              RÉPUBLIQUE FRANÇAISE · MINISTÈRE DE L'ÉDUCATION NATIONALE
            </p>
            <h1 className="mt-1 sm:mt-2 text-xl sm:text-2xl font-bold tracking-wide uppercase text-[#002b5b]">
              {data.schoolName}
            </h1>
            <p className="text-[11px] sm:text-xs font-sans text-[#4b6485]">
              Établissement Scolaire d'Enseignement Général & Technique
            </p>
          </div>

          {/* Titre du document */}
          <div className="my-5 sm:my-7 text-center">
            <h2 className="inline-block border-y-2 border-[#002b5b] px-4 sm:px-8 py-1.5 sm:py-2 text-base sm:text-xl font-extrabold uppercase tracking-widest">
              {data.requestType === "ATTESTATION_PRESENCE"
                ? "ATTESTATION D'ASSIDUITÉ & PRÉSENCE"
                : data.requestType === "RELEVE_NOTES"
                  ? "RELEVÉ DE NOTES OFFICIEL"
                  : "CERTIFICAT DE SCOLARITÉ"}
            </h2>
            <p className="mt-1.5 text-xs font-sans italic text-[#4b6485]">
              Année scolaire {data.academicYear}
            </p>
          </div>

          {/* Corps de texte */}
          <div className="space-y-3.5 text-xs sm:text-sm leading-relaxed text-[#1e293b] text-left whitespace-normal">
            <p>
              Je soussigné(e), <strong>Direction de l'établissement {data.schoolName}</strong>, certifie par la présente que l'élève :
            </p>

            <div className="my-3 rounded-xl border border-line bg-[#f8fafc] p-3.5 sm:p-4 font-sans text-xs space-y-1.5 text-left whitespace-normal">
              <p>
                <span className="font-bold text-[#4b6485]">Nom et Prénom :</span>{" "}
                <span className="font-bold text-[#002b5b] uppercase text-xs sm:text-sm">
                  {data.studentName}
                </span>
              </p>
              <p>
                <span className="font-bold text-[#4b6485]">Identifiant / Matricule :</span>{" "}
                <span className="font-mono font-bold text-[#002b5b]">{data.matricule}</span>
              </p>
              <p>
                <span className="font-bold text-[#4b6485]">Classe fréquentée :</span>{" "}
                <span className="font-bold text-[#002b5b]">{data.className}</span>
              </p>
              {data.dateOfBirth && (
                <p>
                  <span className="font-bold text-[#4b6485]">Date de naissance :</span>{" "}
                  <span className="text-[#002b5b]">{formatDate(data.dateOfBirth)}</span>
                </p>
              )}
            </div>

            <p>
              est régulièrement inscrit(e) dans notre établissement et suit avec assiduité les cours et enseignements dispensés au titre de l'année scolaire en cours.
            </p>

            <p className="italic text-xs text-[#4b6485]">
              En foi de quoi, la présente attestation lui est délivrée sur demande de ses représentants légaux pour servir et valoir ce que de droit.
            </p>
          </div>

          {/* Bas de page / Signature & Sceau */}
          <div className="mt-6 sm:mt-8 flex flex-wrap items-end justify-between gap-4 pt-4 sm:pt-6 border-t border-[#002b5b]/30">
            <div className="font-sans text-[11px] text-[#64748b]">
              <p>Fait à Lyon, le {formatDate(new Date())}</p>
              <p className="font-mono text-[9px] mt-0.5">N° Réf : CERT-{data.matricule}-{new Date().getFullYear()}</p>
            </div>

            <div className="text-center font-sans">
              <p className="text-xs font-bold text-[#002b5b]">La Direction de l'Établissement</p>
              <div className="mt-1.5 inline-flex h-14 w-28 items-center justify-center rounded-xl border-2 border-dashed border-[#002b5b]/40 text-[10px] font-bold uppercase text-[#002b5b]/60">
                [ Cachet & Sceau ]
              </div>
            </div>
          </div>
        </div>

        {/* Bouton de fermeture supplémentaire en bas de modal */}
        <div className="mt-4 flex justify-end print:hidden">
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="rounded-xl border border-line bg-slate-100 hover:bg-slate-200 px-4 py-2 text-xs font-bold text-slate-700 transition"
          >
            Fermer l'attestation
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition shadow-2xs"
      >
        <span>📄</span>
        <span>Consulter l'attestation officielle</span>
      </button>

      {mounted && typeof document !== "undefined" && modalContent
        ? createPortal(modalContent, document.body)
        : null}
    </>
  );
}
