"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Card, Table, Td, Th, Badge } from "@/components/ui";
import {
  importStudentsAction,
  type StudentImportItem,
} from "@/app/actions/import-export";

interface Props {
  schoolId: string;
  classes: { id: string; name: string }[];
  currentStudents: {
    id: string;
    matricule: string;
    firstName: string;
    lastName: string;
    email: string | null;
    className: string;
    active: boolean;
  }[];
}

export function StudentsImportExportClient({
  schoolId,
  classes,
  currentStudents,
}: Props) {
  const [tab, setTab] = useState<"import" | "export">("import");
  const [parsedItems, setParsedItems] = useState<StudentImportItem[]>([]);
  const [fileName, setFileName] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    success: boolean;
    count?: number;
    errors?: string[];
  } | null>(null);

  // Parse CSV file in browser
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

      // Check separator (comma or semicolon)
      const headerLine = lines[0];
      const sep = headerLine.includes(";") ? ";" : ",";
      const headers = headerLine
        .split(sep)
        .map((h) => h.trim().toLowerCase().replace(/"/g, ""));

      const fNameIdx = headers.findIndex(
        (h) => h.includes("prenom") || h.includes("first")
      );
      const lNameIdx = headers.findIndex(
        (h) => h.includes("nom") || h.includes("last")
      );
      const matIdx = headers.findIndex((h) => h.includes("matr") || h.includes("id"));
      const emailIdx = headers.findIndex((h) => h.includes("mail"));
      const classIdx = headers.findIndex((h) => h.includes("class"));
      const birthIdx = headers.findIndex((h) => h.includes("naiss") || h.includes("birth"));
      const genderIdx = headers.findIndex((h) => h.includes("genre") || h.includes("sexe"));

      const items: StudentImportItem[] = [];

      for (let i = 1; i < lines.length; i++) {
        const row = lines[i].split(sep).map((val) => val.trim().replace(/^"|"$/g, ""));
        if (row.length < 2) continue;

        const firstName = fNameIdx >= 0 ? row[fNameIdx] : row[0] || "";
        const lastName = lNameIdx >= 0 ? row[lNameIdx] : row[1] || "";
        const matricule = matIdx >= 0 ? row[matIdx] : "";
        const email = emailIdx >= 0 ? row[emailIdx] : "";
        const className = classIdx >= 0 ? row[classIdx] : "";
        const birthDate = birthIdx >= 0 ? row[birthIdx] : "";
        const gender = genderIdx >= 0 ? row[genderIdx] : "";

        if (firstName || lastName) {
          items.push({
            firstName,
            lastName,
            matricule,
            email,
            className,
            birthDate,
            gender,
          });
        }
      }

      setParsedItems(items);
    };

    reader.readAsText(file, "UTF-8");
  };

  const handleDownloadTemplate = () => {
    const csvContent =
      "Prenom;Nom;Matricule;Email;Classe;DateNaissance;Genre\n" +
      "Yasmine;Alami;ETU-2026-001;yasmine.alami@ecole.net;6ème A;2012-05-14;F\n" +
      "Karim;Benjelloun;ETU-2026-002;karim.b@ecole.net;6ème A;2012-09-21;M\n" +
      "Ines;Tazi;ETU-2026-003;ines.tazi@ecole.net;5ème B;2011-03-10;F\n";

    const blob = new Blob(["\uFEFF" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "modele_import_eleves.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportCSV = () => {
    let csv = "Matricule;Nom;Prenom;Classe;Email;Statut\n";
    currentStudents.forEach((s) => {
      csv += `"${s.matricule}";"${s.lastName}";"${s.firstName}";"${s.className}";"${s.email || ""}";"${s.active ? "Actif" : "Inactif"}"\n`;
    });

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `export_eleves_${schoolId}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExecuteImport = async () => {
    if (parsedItems.length === 0) return;
    setLoading(true);
    try {
      const res = await importStudentsAction(schoolId, parsedItems);
      setResult(res);
      if (res.success) {
        setParsedItems([]);
        setFileName("");
      }
    } catch (err: any) {
      setResult({ success: false, errors: [err.message || "Erreur de traitement."] });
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
          📤 Export de la Base Élèves ({currentStudents.length})
        </button>
      </div>

      {tab === "import" ? (
        <div className="space-y-6">
          <Card className="p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-[#002b5b] text-base">
                  Fichier d'importation CSV
                </h3>
                <p className="text-xs text-[#4b6485] mt-1">
                  Colonnes acceptées : <code>Prenom</code>, <code>Nom</code>, <code>Matricule</code>, <code>Email</code>, <code>Classe</code>, <code>DateNaissance</code>.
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
                <div className="text-3xl mb-2">📁</div>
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
                    {parsedItems.length} élève(s) détecté(s)
                  </div>
                  <Button
                    variant="primary"
                    disabled={loading}
                    onClick={handleExecuteImport}
                    className="w-full"
                  >
                    {loading ? "Importation en cours..." : `Confirmer l'import (${parsedItems.length})`}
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
                    ✅ Succès : {result.count} élèves ont été importés et inscrits avec succès !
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
                  Aperçu des données à insérer
                </h4>
                <span className="text-xs text-slate-500">
                  Vérifiez la conformité avant d'importer
                </span>
              </div>
              <Table>
                <thead>
                  <tr>
                    <Th>Prénom</Th>
                    <Th>Nom</Th>
                    <Th>Matricule</Th>
                    <Th>Classe cible</Th>
                    <Th>Email</Th>
                    <Th>Statut</Th>
                  </tr>
                </thead>
                <tbody>
                  {parsedItems.slice(0, 15).map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/60 transition">
                      <Td className="font-medium text-slate-900">{item.firstName}</Td>
                      <Td className="font-bold text-[#002b5b]">{item.lastName}</Td>
                      <Td className="text-xs font-mono text-slate-600">
                        {item.matricule || "Généré auto"}
                      </Td>
                      <Td className="text-xs font-semibold text-sky-800">
                        {item.className || "Sans classe"}
                      </Td>
                      <Td className="text-xs text-slate-500">{item.email || "—"}</Td>
                      <Td>
                        <Badge tone="success">Prêt</Badge>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              {parsedItems.length > 15 && (
                <div className="p-3 text-center text-xs text-slate-400 border-t border-slate-100">
                  ... et {parsedItems.length - 15} autres lignes
                </div>
              )}
            </Card>
          )}
        </div>
      ) : (
        <Card className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-[#002b5b] text-base">
                Export Complet des Élèves
              </h3>
              <p className="text-xs text-[#4b6485] mt-1">
                Générez un fichier tabulaire CSV compatible Excel avec tous les élèves enregistrés, leurs matricules, classes et coordonnées.
              </p>
            </div>
            <Button
              variant="primary"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-2"
            >
              <span>📥 Télécharger l'export CSV ({currentStudents.length})</span>
            </Button>
          </div>

          <div className="mt-6 border-t border-slate-100 pt-6">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-3">
              Échantillon des élèves prêts pour l'export ({currentStudents.length})
            </h4>
            <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200">
              <Table>
                <thead>
                  <tr>
                    <Th>Matricule</Th>
                    <Th>Nom complet</Th>
                    <Th>Classe</Th>
                    <Th>Email</Th>
                    <Th>Statut</Th>
                  </tr>
                </thead>
                <tbody>
                  {currentStudents.slice(0, 25).map((s) => (
                    <tr key={s.id}>
                      <Td className="font-mono text-xs">{s.matricule}</Td>
                      <Td className="font-bold text-[#002b5b]">
                        {s.firstName} {s.lastName}
                      </Td>
                      <Td className="text-xs text-slate-600">{s.className}</Td>
                      <Td className="text-xs text-slate-500">{s.email || "—"}</Td>
                      <Td>
                        <Badge tone={s.active ? "success" : "neutral"}>
                          {s.active ? "Actif" : "Archivé"}
                        </Badge>
                      </Td>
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
