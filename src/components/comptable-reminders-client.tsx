"use client";

import { useState } from "react";
import { Button, Card, Table, Td, Th, Badge } from "@/components/ui";
import { sendFeeReminderNotificationAction } from "@/app/actions/finance";
import { formatMoney, formatDate } from "@/lib/utils";

interface UnpaidFeeItem {
  id: string;
  studentId: string;
  studentName: string;
  studentMatricule: string;
  className: string;
  feeName: string;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  dueDate: string | null;
  status: string;
}

interface Props {
  schoolId: string;
  fees: UnpaidFeeItem[];
}

export function ComptableRemindersClient({ schoolId, fees }: Props) {
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [successMap, setSuccessMap] = useState<Record<string, boolean>>({});
  const [filterClass, setFilterClass] = useState<string>("");
  const [search, setSearch] = useState<string>("");

  const classes = Array.from(new Set(fees.map((f) => f.className))).sort();

  const filtered = fees.filter((f) => {
    const matchClass = filterClass === "" || f.className === filterClass;
    const matchSearch =
      search === "" ||
      f.studentName.toLowerCase().includes(search.toLowerCase()) ||
      f.studentMatricule.toLowerCase().includes(search.toLowerCase());
    return matchClass && matchSearch;
  });

  const totalRemaining = filtered.reduce((s, f) => s + f.remainingAmount, 0);

  const handleSendReminder = async (studentFeeId: string) => {
    setLoadingId(studentFeeId);
    try {
      const res = await sendFeeReminderNotificationAction(schoolId, studentFeeId);
      if (res.success) {
        setSuccessMap((prev) => ({ ...prev, [studentFeeId]: true }));
      } else {
        alert(res.error || "Erreur lors de l'envoi du rappel.");
      }
    } catch (err: any) {
      alert(err.message || "Erreur inattendue.");
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Filtres et récapitulatif */}
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              placeholder="Rechercher élève ou matricule..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:border-[#002b5b] outline-hidden min-w-[200px]"
            />
            <select
              value={filterClass}
              onChange={(e) => setFilterClass(e.target.value)}
              className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:border-[#002b5b] outline-hidden"
            >
              <option value="">Toutes les classes</option>
              {classes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="text-right">
            <span className="text-xs text-slate-500">Total impayé filtré :</span>
            <div className="text-lg font-black text-rose-700">
              {formatMoney(totalRemaining)}
            </div>
          </div>
        </div>
      </Card>

      {/* Table des impayés */}
      <Card>
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-[#002b5b] text-sm">
            Dossiers en Attente de Règlement ({filtered.length})
          </h3>
          <span className="text-xs text-slate-500">
            Notification instantanée vers le portail Parent
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Aucun impayé trouvé pour ces critères.
          </div>
        ) : (
          <div className="max-h-[480px] overflow-y-auto overflow-x-auto divide-y divide-slate-100">
            <Table>
              <thead>
                <tr>
                  <Th>Élève</Th>
                  <Th>Classe</Th>
                  <Th>Rubrique de frais</Th>
                  <Th>Échéance</Th>
                  <Th>Total Frais</Th>
                  <Th>Déjà payé</Th>
                  <Th>Reste dû</Th>
                  <Th>Statut</Th>
                  <Th><div className="text-right">Action Parent</div></Th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((f) => {
                  const isSent = successMap[f.id];
                  const isLoading = loadingId === f.id;

                  return (
                    <tr key={f.id} className="hover:bg-slate-50/60 transition">
                      <Td>
                        <div className="font-bold text-xs text-slate-900">
                          {f.studentName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {f.studentMatricule}
                        </div>
                      </Td>
                      <Td className="text-xs text-slate-600 font-semibold">
                        {f.className}
                      </Td>
                      <Td className="text-xs text-slate-800 font-medium">
                        {f.feeName}
                      </Td>
                      <Td className="text-xs text-slate-500 whitespace-nowrap">
                        {f.dueDate ? formatDate(f.dueDate) : "—"}
                      </Td>
                      <Td className="text-xs font-semibold text-slate-800">
                        {formatMoney(f.amount)}
                      </Td>
                      <Td className="text-xs font-bold text-emerald-700">
                        {formatMoney(f.paidAmount)}
                      </Td>
                      <Td className="text-xs font-black text-rose-600">
                        {formatMoney(f.remainingAmount)}
                      </Td>
                      <Td>
                        <Badge tone={f.status === "OVERDUE" ? "danger" : "warning"}>
                          {f.status === "OVERDUE" ? "En retard" : "En attente"}
                        </Badge>
                      </Td>
                      <Td className="text-right">
                        {isSent ? (
                          <span className="inline-flex items-center text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-1 rounded">
                            Relance envoyée
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isLoading}
                            onClick={() => handleSendReminder(f.id)}
                            className="px-2.5 py-1 text-xs font-bold rounded-lg bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100 transition inline-flex items-center"
                          >
                            <span>{isLoading ? "Envoi..." : "Relancer Parent"}</span>
                          </button>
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
