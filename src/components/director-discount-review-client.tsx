"use client";

import { useState } from "react";
import { Button, Card, Table, Td, Th, Badge } from "@/components/ui";
import { reviewDiscountRequestAction } from "@/app/actions/director";
import { formatMoney, formatDate } from "@/lib/utils";

interface DiscountItem {
  id: string;
  studentName: string;
  studentMatricule: string;
  className: string;
  amount: number;
  reason: string;
  status: string;
  requestedBy: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
}

interface Props {
  schoolId: string;
  discounts: DiscountItem[];
}

export function DirectorDiscountReviewClient({ schoolId, discounts }: Props) {
  const [activeModalItem, setActiveModalItem] = useState<{
    item: DiscountItem;
    decision: "APPROVED" | "REJECTED";
  } | null>(null);
  const [note, setNote] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);

  const handleReview = async () => {
    if (!activeModalItem) return;
    setLoading(true);
    try {
      const res = await reviewDiscountRequestAction(
        schoolId,
        activeModalItem.item.id,
        activeModalItem.decision,
        note
      );
      if (res.success) {
        setActiveModalItem(null);
        setNote("");
      } else {
        alert(res.error || "Erreur lors du traitement de la demande.");
      }
    } catch (err: any) {
      alert(err.message || "Erreur inattendue.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-[#002b5b] text-sm">
              Demandes de Remises & Bourses Scolaires Exceptionnelles ({discounts.length})
            </h3>
            <p className="text-xs text-[#4b6485]">
              Toute réduction tarifaire requiert statutairement la décision expresse et motivée de la Direction.
            </p>
          </div>
        </div>

        {discounts.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Aucune demande de bourse ou remise en attente.
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Élève & Classe</Th>
                <Th>Montant Remise</Th>
                <Th>Motif exposé</Th>
                <Th>Demandeur</Th>
                <Th>Statut</Th>
                <Th><div className="text-right">Arbitrage Direction</div></Th>
              </tr>
            </thead>
            <tbody>
              {discounts.map((d) => {
                const isPending = d.status === "PENDING";
                const isApproved = d.status === "APPROVED";

                return (
                  <tr key={d.id} className="hover:bg-slate-50/60 transition">
                    <Td className="text-xs text-slate-500 whitespace-nowrap">
                      {formatDate(d.createdAt)}
                    </Td>
                    <Td>
                      <div className="font-bold text-xs text-slate-900">
                        {d.studentName}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {d.className} · {d.studentMatricule}
                      </div>
                    </Td>
                    <Td className="font-black text-rose-700 text-xs">
                      {formatMoney(d.amount)}
                    </Td>
                    <Td className="text-xs text-slate-700 max-w-xs">
                      {d.reason}
                    </Td>
                    <Td className="text-xs text-slate-500 font-mono">
                      {d.requestedBy || "Comptabilité"}
                    </Td>
                    <Td>
                      <Badge
                        tone={
                          isApproved
                            ? "success"
                            : isPending
                            ? "warning"
                            : "danger"
                        }
                      >
                        {isApproved
                          ? "Accordée"
                          : isPending
                          ? "En arbitrage"
                          : "Refusée"}
                      </Badge>
                    </Td>
                    <Td className="text-right">
                      {isPending ? (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setActiveModalItem({ item: d, decision: "APPROVED" })
                            }
                            className="px-2.5 py-1 text-xs font-bold rounded bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 transition"
                          >
                            ✓ Approuver
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setActiveModalItem({ item: d, decision: "REJECTED" })
                            }
                            className="px-2.5 py-1 text-xs font-semibold rounded bg-rose-50 text-rose-700 border border-rose-300 hover:bg-rose-100 transition"
                          >
                            ✕ Refuser
                          </button>
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-500">
                          {d.reviewedBy ? `Par ${d.reviewedBy}` : "Traité"}
                        </div>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      {/* MODAL D'ARBITRAGE DE REMISE */}
      {activeModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-sm text-[#002b5b]">
              {activeModalItem.decision === "APPROVED"
                ? "Valider l'Accord de Remise / Bourse"
                : "Refuser la Demande de Remise"}
            </h3>

            <p className="text-xs text-[#4b6485]">
              Élève : <strong>{activeModalItem.item.studentName}</strong> (
              {activeModalItem.item.className})<br />
              Montant de la réduction :{" "}
              <strong className="text-rose-700">
                {formatMoney(activeModalItem.item.amount)}
              </strong>
            </p>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Observation ou motif de la Direction :
              </label>
              <textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ex: Situation sociale attestée / Refus pour délai dépassé..."
                className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:border-[#002b5b] outline-hidden"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setActiveModalItem(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                Annuler
              </button>
              <Button
                variant="primary"
                disabled={loading}
                onClick={handleReview}
                className={
                  activeModalItem.decision === "APPROVED"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-rose-600 hover:bg-rose-700"
                }
              >
                {loading
                  ? "Enregistrement..."
                  : activeModalItem.decision === "APPROVED"
                  ? "Confirmer l'accord"
                  : "Confirmer le rejet"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
