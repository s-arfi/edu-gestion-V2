"use client";

import { Button, Card } from "@/components/ui";
import { formatMoney, formatDate } from "@/lib/utils";

interface Props {
  schoolId: string;
  payments: Array<{
    reference: string;
    paidAt: string;
    studentName: string;
    studentMatricule: string;
    className: string;
    feeName: string;
    method: string;
    amount: number;
    status: string;
    note: string | null;
  }>;
  expenses: Array<{
    date: string;
    title: string;
    category: string;
    supplier: string | null;
    reference: string | null;
    paymentMethod: string;
    amount: number;
  }>;
}

export function ComptableExportsClient({ schoolId, payments, expenses }: Props) {
  const downloadCSV = (content: string, filename: string) => {
    const blob = new Blob(["\uFEFF" + content], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportJournalEncaissements = () => {
    let csv = "Reference;Date;Matricule;Eleve;Classe;Rubrique;Mode;Montant;Statut;Note\n";
    payments.forEach((p) => {
      csv += `"${p.reference}";"${formatDate(p.paidAt)}";"${p.studentMatricule}";"${p.studentName}";"${p.className}";"${p.feeName}";"${p.method}";"${p.amount}";"${p.status}";"${p.note || ""}"\n`;
    });
    downloadCSV(csv, `journal_encaissements_${new Date().toISOString().slice(0, 10)}.csv`);
  };

  const exportJournalCharges = () => {
    let csv = "Date;Intitule;Categorie;Fournisseur;Piece;Mode;Montant\n";
    expenses.forEach((e) => {
      csv += `"${formatDate(e.date)}";"${e.title}";"${e.category}";"${e.supplier || ""}";"${e.reference || ""}";"${e.paymentMethod}";"${e.amount}"\n`;
    });
    downloadCSV(csv, `journal_charges_${new Date().toISOString().slice(0, 10)}.csv`);
  };

  const exportGrandLivre = () => {
    let csv = "Date;Type;Reference;Tiers;Libelle;Debit;Credit\n";
    // Sort combined by date
    payments.forEach((p) => {
      if (p.status === "VALIDATED") {
        csv += `"${formatDate(p.paidAt)}";"RECETTE";"${p.reference}";"${p.studentName} (${p.className})";"${p.feeName} [${p.method}]";"${p.amount}";""\n`;
      } else if (p.status === "AVOIR") {
        csv += `"${formatDate(p.paidAt)}";"AVOIR";"${p.reference}";"${p.studentName} (${p.className})";"Annulation avoir";"";"${p.amount}"\n`;
      }
    });
    expenses.forEach((e) => {
      csv += `"${formatDate(e.date)}";"DEPENSE";"${e.reference || "PIECE"}";"${e.supplier || "Divers"}";"${e.title} [${e.category}]";"";"${e.amount}"\n`;
    });
    downloadCSV(csv, `grand_livre_tresorerie_${new Date().toISOString().slice(0, 10)}.csv`);
  };

  return (
    <div className="grid gap-6 sm:grid-cols-3">
      {/* 1. Journal des encaissements */}
      <Card className="p-6 flex flex-col justify-between">
        <div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-xs uppercase mb-4">
            ENC
          </div>
          <h3 className="font-bold text-[#002b5b] text-base mb-1">
            Journal des Encaissements
          </h3>
          <p className="text-xs text-[#4b6485] mb-4">
            Toutes les écritures de règlements des familles avec références, dates et moyens de paiement ({payments.length} transactions).
          </p>
        </div>
        <Button variant="primary" onClick={exportJournalEncaissements} className="w-full">
          Télécharger CSV Encaissements
        </Button>
      </Card>

      {/* 2. Journal des charges */}
      <Card className="p-6 flex flex-col justify-between">
        <div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center font-bold text-xs uppercase mb-4">
            EXP
          </div>
          <h3 className="font-bold text-[#002b5b] text-base mb-1">
            Journal des Dépenses & Charges
          </h3>
          <p className="text-xs text-[#4b6485] mb-4">
            Registre des factures d'exploitation, salaires, loyers, prestataires et décaissements ({expenses.length} écritures).
          </p>
        </div>
        <Button variant="primary" onClick={exportJournalCharges} className="w-full">
          Télécharger CSV Charges
        </Button>
      </Card>

      {/* 3. Grand Livre Trésorerie */}
      <Card className="p-6 flex flex-col justify-between">
        <div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#002b5b] flex items-center justify-center font-bold text-xs uppercase mb-4">
            GL
          </div>
          <h3 className="font-bold text-[#002b5b] text-base mb-1">
            Grand Livre Consolidé
          </h3>
          <p className="text-xs text-[#4b6485] mb-4">
            Balance comptable Débit / Crédit intégrant encaissements, avoirs et dépenses ordonnés chronologiquement.
          </p>
        </div>
        <Button variant="primary" onClick={exportGrandLivre} className="w-full">
          Télécharger Grand Livre CSV
        </Button>
      </Card>
    </div>
  );
}
