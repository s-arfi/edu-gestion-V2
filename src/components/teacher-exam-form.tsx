"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveTeacherExam } from "@/app/actions/teacher-exams";
import { Button, Input, Select } from "@/components/ui";

const EVALUATION_PRESETS = [
  "Contrôle Continu 1",
  "Contrôle Continu 2",
  "Contrôle Continu 3",
  "Contrôle Continu 4",
  "Contrôle Continu 5",
  "Examen de synthèse",
  "Devoir surveillé",
];

type Student = { id: string; name: string; matricule: string | null; score: number | null };
export function TeacherExamForm({ schoolId, assignmentId, termId, title, maxScore, coefficient, students }: { schoolId: string; assignmentId: string; termId: string; title: string; maxScore: number; coefficient: number; students: Student[] }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();

  const isPreset = EVALUATION_PRESETS.includes(title);
  const [selectedType, setSelectedType] = useState<string>(
    title ? (isPreset ? title : "__custom__") : "Contrôle Continu 1"
  );
  const [customTitle, setCustomTitle] = useState<string>(
    title && !isPreset ? title : ""
  );

  const finalTitle = selectedType === "__custom__" ? customTitle.trim() : selectedType;
  return (
    <form
      className="space-y-6"
      action={form =>
        startTransition(async () => {
          setError("");
          setMessage("");
          const result = await saveTeacherExam(schoolId, assignmentId, form);
          if (result.error) setError(result.error);
          else {
            setMessage(result.success || "Notes enregistrées.");
            const url = new URL(location.href);
            url.searchParams.set("title", result.title || "");
            router.replace(url.pathname + url.search, { scroll: false });
            router.refresh();
          }
        })
      }
    >
      <input name="termId" type="hidden" value={termId} />
      <input name="title" type="hidden" value={finalTitle} />

      <div className="rounded-xl border border-line bg-surface p-5 shadow-xs space-y-4">
        <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-[#002b5b]">
              Type d&apos;évaluation (colonne du relevé)
              <Select
                className="mt-1.5"
                value={selectedType}
                onChange={(e) => {
                  setSelectedType(e.target.value);
                  if (e.target.value !== "__custom__") {
                    setCustomTitle("");
                  }
                }}
              >
                <optgroup label="Colonnes standard du relevé">
                  <option value="Contrôle Continu 1">Contrôle Continu 1 (CC1)</option>
                  <option value="Contrôle Continu 2">Contrôle Continu 2 (CC2)</option>
                  <option value="Contrôle Continu 3">Contrôle Continu 3 (CC3)</option>
                </optgroup>
                <optgroup label="Contrôles supplémentaires (nouvelle ligne sur le relevé)">
                  <option value="Contrôle Continu 4">Contrôle Continu 4 (CC4)</option>
                  <option value="Contrôle Continu 5">Contrôle Continu 5 (CC5)</option>
                  <option value="Examen de synthèse">Examen de synthèse</option>
                  <option value="Devoir surveillé">Devoir surveillé</option>
                </optgroup>
                <optgroup label="Personnalisé">
                  <option value="__custom__">✏️ Autre titre personnalisé...</option>
                </optgroup>
              </Select>
            </label>

            {/* Saisie manuelle si personnalisé */}
            {selectedType === "__custom__" && (
              <div className="pt-1.5">
                <label className="text-xs font-semibold text-[#002b5b]">
                  Nom personnalisé de l&apos;évaluation :
                  <Input
                    className="mt-1 text-xs"
                    required
                    maxLength={180}
                    placeholder="Ex: Contrôle Continu 6, TP Noté, Mini-projet..."
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                  />
                </label>
              </div>
            )}

            {/* Raccourcis 1-clic */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-medium text-[#4b6485]">Raccourcis :</span>
              {["CC1", "CC2", "CC3", "CC4", "CC5"].map((short, idx) => {
                const fullName = `Contrôle Continu ${idx + 1}`;
                const isActive = selectedType === fullName;
                return (
                  <button
                    key={short}
                    type="button"
                    onClick={() => {
                      setSelectedType(fullName);
                      setCustomTitle("");
                    }}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition ${
                      isActive
                        ? "bg-[#002b5b] text-white shadow-2xs"
                        : "bg-[#f4f8fc] border border-line text-[#002b5b] hover:bg-[#eaf2fb]"
                    }`}
                  >
                    {short}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="text-sm font-semibold text-[#002b5b]">
            Barème (note sur)
            <Input className="mt-1.5" name="maxScore" type="number" min="0.01" max="1000" step="any" required defaultValue={maxScore} />
          </label>
          <label className="text-sm font-semibold text-[#002b5b]">
            Coefficient
            <Input className="mt-1.5" name="coefficient" type="number" min="0.01" max="100" step="any" required defaultValue={coefficient} />
          </label>
        </fieldset>
        <p className="text-xs text-[#4b6485]">
          💡 <strong>CC1, CC2 et CC3</strong> s&apos;affichent dans les colonnes standard du relevé. Tout contrôle supplémentaire (<strong>CC4, CC5...</strong>) s&apos;ajoute automatiquement comme une nouvelle ligne d&apos;évaluation dédiée dans le relevé de l&apos;élève.
        </p>
      </div>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">{error}</p>}
      {message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-semibold text-emerald-800">{message}</p>}

      <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="bg-[#f8fafc] text-[#4b6485] border-b border-line">
            <tr>
              <th className="px-4 py-3 font-semibold text-xs uppercase tracking-wider">Étudiant</th>
              <th className="px-4 py-3 font-semibold text-xs uppercase tracking-wider">Matricule</th>
              <th className="w-44 px-4 py-3 font-semibold text-xs uppercase tracking-wider">Note</th>
            </tr>
          </thead>
          <tbody>
            {students.map(s => (
              <tr key={s.id} className="border-b border-line hover:bg-slate-50/60 transition">
                <td className="px-4 py-3.5 font-bold text-[#002b5b]">
                  <input type="hidden" name="studentId" value={s.id} />
                  {s.name}
                </td>
                <td className="px-4 py-3.5 text-xs text-[#4b6485]">{s.matricule || "—"}</td>
                <td className="px-4 py-3">
                  <Input
                    aria-label={`Note de ${s.name}`}
                    name={`score_${s.id}`}
                    type="number"
                    step="any"
                    min="0"
                    defaultValue={s.score ?? ""}
                    disabled={pending}
                    placeholder="—"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface/95 backdrop-blur-xs p-4 shadow-sm">
        <p className="text-xs font-medium text-[#4b6485]">
          {students.length} étudiants · Les notes enregistrées alimentent le suivi scolaire.
        </p>
        <Button type="submit" disabled={pending || !students.length}>
          {pending ? "Enregistrement…" : "Enregistrer les notes du groupe"}
        </Button>
      </div>
    </form>
  );
}
