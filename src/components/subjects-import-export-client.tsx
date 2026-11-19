"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Card, Table, Td, Th, Badge } from "@/components/ui";
import {
  importSubjectsAction,
  type SubjectImportItem,
} from "@/app/actions/import-export";

interface Props {
  schoolId: string;
  currentSubjects: {
    id: string;
    name: string;
    code: string | null;
    coefficient: number;
  }[];
}

export function SubjectsImportExportClient({
  schoolId,
  currentSubjects,
}: Props) {
  const [tab, setTab] = useState<"import" | "export">("import");
  const [parsedItems, setParsedItems] = useState<SubjectImportItem[]>([]);
  const [fileName, setFileName] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    success: boolean;
    count?: number;
    errors?: string[];
  } | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setResult(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) return;

      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length <= 1) {
        alert("Le fichier semble vide ou ne contient que l'en-tête.");
        return;
      }

      const headerLine = lines[0];
      const sep = headerLine.includes(";") ? ";" : ",";
      const headers = headerLine
        .split(sep)
        .map((h) => h.trim().toLowerCase().replace(/"/g, ""));

      const nameIdx = headers.findIndex((h) => h.includes("nom") || h.includes("matiere") || h.includes("subject") || h.includes("title"));
      const codeIdx = headers.findIndex((h) => h.includes("code"));
      const coefIdx = headers.findIndex((h) => h.includes("coef"));

      const items: SubjectImportItem[] = [];

      for (let i = 1; i < lines.length; i++) {
        const row = lines[i].split(sep).map((val) => val.trim().replace(/^"|"$/g, ""));
        if (row.length < 1) continue;

        const name = nameIdx >= 0 ? row[nameIdx] : row[0] || "";
        const code = codeIdx >= 0 ? row[codeIdx] : (name.substring(0, 4).toUpperCase());
        const coefStr = coefIdx >= 0 ? row[coefIdx] : "1";
        const coefficient = parseFloat(coefStr.replace(",", ".")) || 1;

        if (name) {
          items.push({
            name,
            code,
            coefficient,
          });
        }
      }

      setParsedItems(items);
    };

    reader.readAsText(file, "UTF-8");
  };

  const handleDownloadTemplate = () => {
    const csvContent =
      "Matiere;Code;Coefficient\n" +
      "Mathématiques;MATH;4\n" +
      "Français;FRAN;3\n" +
      "Physique-Chimie;PHYS;3\n" +
      "Histoire-Géographie;HIST;2\n" +
      "Anglais;ANGL;2\n" +
      "Sciences de la Vie et de la Terre;SVT;2\n" +
      "Informatique & Technologie;INFO;1\n";

    const blob = new Blob(["\uFEFF" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "modele_import_matieres.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportCSV = () => {
    let csv = "Nom de la Matiere;Code;Coefficient\n";
    currentSubjects.forEach((s) => {
      csv += `"${s.name}";"${s.code || ""}";"${s.coefficient}"\n`;
    });

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `export_matieres_${schoolId}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExecuteImport = async () => {
    if (parsedItems.length === 0) return;
    setLoading(true);
    try {
      const res = await importSubjectsAction(schoolId, parsedItems);
      setResult(res);
      if (res.success) {
        setParsedItems([]);
        setFileName("");
      }
    } catch (err: any) {
      setResult({ success: false, errors: [err.message || "Erreur lors de l'importation."] });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab("import")}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 -mb-px transition-colors ${
            tab === "import"
              ? "border-[#002b5b] text-[#002b5b]"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          📥 Import en Masse (CSV / Excel)
        </button>
        <button
          type="button"
          onClick={() => setTab("export")}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 -mb-px transition-colors ${
            tab === "export"
              ? "border-[#002b5b] text-[#002b5b]"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          📤 Export du Catalogue Matières ({currentSubjects.length})
        </button>
      </div>

      {tab === "import" ? (
        <div className="space-y-6">
          <Card className="p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-[#002b5b] text-base">
                  Fichier d'importation des matières
                </h3>
                <p className="text-xs text-[#4b6485] mt-1">
                  Colonnes acceptées : <code>Matiere</code>, <code>Code</code> (ex: MATH), <code>Coefficient</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#002b5b] transition"
              >
                <span>📄 Télécharger le modèle CSV</span>
              </button>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row items-center gap-4">
              <label className="flex-1 w-full border-2 border-dashed border-slate-300 rounded-xl p-6 text-center hover:border-[#002b5b] transition cursor-pointer bg-slate-50/50">
                <input
                  type="file"
                  accept=".csv,.txt"
                  className="hidden"
                  onChange={handleFileUpload}
                />
                <div className="text-3xl mb-2">📚</div>
                <div className="text-xs font-bold text-[#002b5b]">
                  {fileName ? `Fichier sélectionné : ${fileName}` : "Cliquez pour sélectionner un fichier CSV"}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Format UTF-8, séparateur point-virgule (;) ou virgule (,)
                </div>
              </label>

              {parsedItems.length > 0 && (
                <div className="w-full sm:w-auto flex flex-col gap-2">
                  <div className="text-xs font-bold text-[#002b5b] text-center">
                    {parsedItems.length} matière(s) détectée(s)
                  </div>
                  <Button
                    variant="primary"
                    disabled={loading}
                    onClick={handleExecuteImport}
                    className="w-full"
                  >
                    {loading ? "Import en cours..." : `Confirmer l'import (${parsedItems.length})`}
                  </Button>
                </div>
              )}
            </div>

            {result && (
              <div
                className={`mt-4 p-4 rounded-xl text-xs ${
                  result.success
                    ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                    : "bg-rose-50 border border-rose-200 text-rose-800"
                }`}
              >
                {result.success ? (
                  <div className="font-bold">
                    ✅ Succès : {result.count} matières ont été créées avec succès !
                  </div>
                ) : (
                  <div>
                    <div className="font-bold">❌ Des erreurs sont survenues :</div>
                    <ul className="list-disc pl-4 mt-1 space-y-1">
                      {result.errors?.map((err, idx) => (
                        <li key={idx}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </Card>

          {parsedItems.length > 0 && (
            <Card>
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <h4 className="font-bold text-[#002b5b] text-sm">
                  Aperçu des matières à enregistrer
                </h4>
                <span className="text-xs text-slate-500">
                  {parsedItems.length} matière(s) au total
                </span>
              </div>
              <Table>
                <thead>
                  <tr>
                    <Th>Nom de la matière</Th>
                    <Th>Code mnémonique</Th>
                    <Th>Coefficient</Th>
                    <Th>Statut</Th>
                  </tr>
                </thead>
                <tbody>
                  {parsedItems.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/60 transition">
                      <Td className="font-bold text-[#002b5b]">{item.name}</Td>
                      <Td className="font-mono text-xs text-slate-700">{item.code}</Td>
                      <Td className="font-bold text-sky-800">{item.coefficient}</Td>
                      <Td>
                        <Badge tone="success">Conforme</Badge>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          )}
        </div>
      ) : (
        <Card className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-[#002b5b] text-base">
                Export du Catalogue des Matières
              </h3>
              <p className="text-xs text-[#4b6485] mt-1">
                Générez la liste complète des matières enseignées avec leurs codes et coefficients pour vos fiches pédagogiques ou exports ministériels.
              </p>
            </div>
            <Button
              variant="primary"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-2"
            >
              <span>📥 Télécharger l'export CSV ({currentSubjects.length})</span>
            </Button>
          </div>

          <div className="mt-6 border-t border-slate-100 pt-6">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-3">
              Matières enregistrées ({currentSubjects.length})
            </h4>
            <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200">
              <Table>
                <thead>
                  <tr>
                    <Th>Code</Th>
                    <Th>Intitulé de la matière</Th>
                    <Th>Coefficient</Th>
                  </tr>
                </thead>
                <tbody>
                  {currentSubjects.map((s) => (
                    <tr key={s.id}>
                      <Td className="font-mono text-xs text-slate-600">{s.code || "—"}</Td>
                      <Td className="font-bold text-[#002b5b]">{s.name}</Td>
                      <Td className="font-semibold text-sky-800">{s.coefficient}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
