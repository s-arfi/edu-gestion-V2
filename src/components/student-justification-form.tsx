"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { justifyAttendanceAction } from "@/app/actions/attendance";

type AbsenceOption = {
  id: string;
  label: string;
  rejectionReason?: string | null;
};

export function StudentJustificationForm({ schoolId, absences }: {
  schoolId: string;
  absences: AbsenceOption[];
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [selectedId, setSelectedId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [comment, setComment] = useState("");
  const [fileError, setFileError] = useState("");
  const [message, setMessage] = useState<{ error?: string; success?: string }>({});
  const [submittedIds, setSubmittedIds] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const available = absences.filter(absence => !submittedIds.includes(absence.id));
  const selected = available.find(absence => absence.id === selectedId) ?? available[0];

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  function chooseFile(value: File | null) {
    setFileError("");
    setPreview("");
    if (value && (!/\.(pdf|png|jpe?g|webp)$/i.test(value.name) || value.size === 0 || value.size > 5 * 1024 * 1024)) {
      if (input.current) input.current.value = "";
      setFile(null);
      setFileError("Choisissez un fichier PDF, JPG, PNG ou WebP de 5 Mo maximum.");
      return;
    }
    if (!value && input.current) input.current.value = "";
    setFile(value);
    if (value) setPreview(URL.createObjectURL(value));
  }

  if (!selected && !message.success) return null;

  return (
    <section id="depot-justificatif" className="scroll-mt-6 overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
      <header className="border-b border-line bg-[#f2f7fc] px-5 py-5 sm:px-7">
        <h2 className="text-lg font-bold text-[#002b5b]">Déposer un justificatif</h2>
        <p className="mt-1 text-sm text-[#4b6485]">Choisis l’absence à justifier et transmets ton dossier à la scolarité.</p>
      </header>
      <div className="space-y-4 p-5 sm:p-7">
        {message.success && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{message.success}</p>}
        {selected && <form onSubmit={event => {
          event.preventDefault();
          if (pending || fileError) return;
          const element = event.currentTarget;
          const form = new FormData(element);
          const absence = selected;
          setMessage({});
          if (file) form.set("certificateFile", file);
          startTransition(async () => {
            try {
              const result = await justifyAttendanceAction(schoolId, absence.id, form);
              if (!result.success) {
                setMessage({ error: result.error });
                return;
              }
              setSubmittedIds(ids => [...ids, absence.id]);
              element.reset();
              setComment("");
              chooseFile(null);
              setMessage({ success: "Justificatif transmis. Son statut est en attente de validation." });
              router.refresh();
            } catch {
              setMessage({ error: "L’envoi a échoué. Réessaie ou actualise la page pour vérifier le statut du dépôt." });
            }
          });
        }}>
          <fieldset disabled={pending} className="grid gap-5 md:grid-cols-2">
            <div className="space-y-4">
              <label className="grid gap-1.5 text-sm font-semibold text-[#002b5b]">
                Absence concernée
                <select value={selected.id} onChange={event => {
                  setSelectedId(event.target.value);
                  setMessage({});
                }} className="w-full rounded-lg border border-line bg-white px-3 py-2.5">
                  {available.map(absence => <option key={absence.id} value={absence.id}>{absence.label}</option>)}
                </select>
              </label>
              {selected.rejectionReason && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Motif du refus précédent&nbsp;: {selected.rejectionReason}</p>}
              <label className="grid gap-1.5 text-sm font-semibold text-[#002b5b]">
                Motif
                <select name="reasonType" required defaultValue="" className="rounded-lg border border-line bg-white px-3 py-2.5">
                  <option value="" disabled>Sélectionne un motif</option>
                  <option>Certificat médical</option>
                  <option>Motif familial</option>
                  <option>Convocation officielle</option>
                  <option>Autre motif</option>
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-semibold text-[#002b5b]">
                Commentaire <span className="text-xs font-normal text-[#4b6485]">Facultatif</span>
                <textarea name="comment" value={comment} onChange={event => setComment(event.target.value)}
                  maxLength={1000} rows={3} placeholder="Ajoute une précision pour la scolarité"
                  className="rounded-lg border border-line px-3 py-2.5 font-normal" />
              </label>
            </div>
            <div className="min-w-0 space-y-3">
              <label className="grid cursor-pointer gap-2 rounded-xl border border-dashed border-[#8ba7c2] bg-[#f6f9fc] p-4 text-sm">
                <span className="font-semibold text-[#002b5b]">Pièce justificative <span className="font-normal">· facultative</span></span>
                <span className="text-[#4b6485]">PDF, JPG, PNG ou WebP · 5 Mo maximum</span>
                <input ref={input} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp"
                  onChange={event => chooseFile(event.target.files?.[0] ?? null)}
                  className="w-full text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-[#dceafa] file:px-3 file:py-2 file:font-semibold file:text-[#002b5b]" />
              </label>
              {fileError && <p role="alert" className="text-sm text-rose-700">{fileError}</p>}
              {file && preview && <div className="space-y-2 rounded-xl border border-line p-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="truncate text-sm font-semibold" title={file.name}>{file.name}</span>
                  <button type="button" onClick={() => chooseFile(null)} className="text-sm text-rose-700 underline">Retirer</button>
                </div>
                {/\.pdf$/i.test(file.name)
                  ? <a href={preview} target="_blank" rel="noreferrer" className="text-sm text-[#264c93] underline">Aperçu du PDF</a>
                  : <div className="relative h-32"><Image src={preview} alt="Aperçu de la pièce justificative" fill unoptimized className="object-contain" /></div>}
              </div>}
            </div>
            <div className="flex flex-wrap items-center gap-3 md:col-span-2">
              <button type="submit" disabled={Boolean(fileError)} className="rounded-lg bg-[#002b5b] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                {pending ? "Envoi en cours…" : "Transmettre à la scolarité"}
              </button>
              {message.error && <p role="alert" className="text-sm text-rose-700">{message.error}</p>}
            </div>
          </fieldset>
        </form>}
      </div>
    </section>
  );
}
