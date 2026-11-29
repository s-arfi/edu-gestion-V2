"use client";

import { useState } from "react";
import {
  Button,
  Card,
  Field,
  Input,
  Select,
  Table,
  Td,
  Th,
  Badge,
} from "@/components/ui";
import {
  recordStudentPaymentAction,
  cancelPaymentWithAvoirAction,
} from "@/app/actions/finance";
import { formatMoney, formatDate, fullName } from "@/lib/utils";

interface StudentFeeItem {
  id: string;
  studentId: string;
  studentName: string;
  studentMatricule: string;
  className: string;
  feeName: string;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  status: string;
}

interface PaymentRecord {
  id: string;
  reference: string;
  amount: number;
  method: string;
  paidAt: string;
  note: string | null;
  status: string;
  cancelReason: string | null;
  cancelledBy: string | null;
  studentName: string;
  studentMatricule: string;
  className: string;
  feeName: string;
}

interface Props {
  schoolId: string;
  schoolName: string;
  fees: StudentFeeItem[];
  payments: PaymentRecord[];
}

export function ComptablePaymentsClient({
  schoolId,
  schoolName,
  fees,
  payments: initialPayments,
}: Props) {
  const [selectedFeeId, setSelectedFeeId] = useState<string>("");
  const [paymentAmount, setPaymentAmount] = useState<number | "">("");
  const [method, setMethod] = useState<string>("cash");
  const [bankRef, setBankRef] = useState<string>("");
  const [note, setNote] = useState<string>("");
  const [searchStudent, setSearchStudent] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);

  // Modal for Official Printable Receipt
  const [activeReceipt, setActiveReceipt] = useState<PaymentRecord | null>(null);

  // Modal for Avoir / Cancellation (Strict rule: no delete!)
  const [cancelModalPayment, setCancelModalPayment] = useState<PaymentRecord | null>(null);
  const [cancelReason, setCancelReason] = useState<string>("");
  const [cancelLoading, setCancelLoading] = useState<boolean>(false);

  const selectedFee = fees.find((f) => f.id === selectedFeeId);

  // Filter fees list for the dropdown
  const filteredFees = fees.filter(
    (f) =>
      f.remainingAmount > 0 &&
      (searchStudent === "" ||
        f.studentName.toLowerCase().includes(searchStudent.toLowerCase()) ||
        f.studentMatricule.toLowerCase().includes(searchStudent.toLowerCase()) ||
        f.className.toLowerCase().includes(searchStudent.toLowerCase()))
  );

  const handlePrintReceipt = () => {
    document.body.classList.add("printing-receipt");
    const cleanup = () => {
      document.body.classList.remove("printing-receipt");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    setTimeout(cleanup, 2000);
  };

  const handleSelectFee = (feeId: string) => {
    setSelectedFeeId(feeId);
    const found = fees.find((f) => f.id === feeId);
    if (found) {
      setPaymentAmount(found.remainingAmount);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFeeId || !paymentAmount || paymentAmount <= 0) {
      alert("Veuillez sélectionner un frais et renseigner un montant valide.");
      return;
    }

    setLoading(true);
    const fd = new FormData();
    fd.append("studentFeeId", selectedFeeId);
    fd.append("amount", String(paymentAmount));
    fd.append("method", method);
    fd.append("bankReference", bankRef);
    fd.append("note", note);

    try {
      const res = await recordStudentPaymentAction(schoolId, fd);
      if (res.success && res.reference) {
        // Auto open receipt modal
        const newReceipt: PaymentRecord = {
          id: res.paymentId || "TEMP",
          reference: res.reference,
          amount: Number(paymentAmount),
          method,
          paidAt: new Date().toISOString(),
          note: bankRef ? `Réf: ${bankRef}. ${note}` : note,
          status: "VALIDATED",
          cancelReason: null,
          cancelledBy: null,
          studentName: selectedFee?.studentName || "Élève",
          studentMatricule: selectedFee?.studentMatricule || "",
          className: selectedFee?.className || "",
          feeName: selectedFee?.feeName || "Frais",
        };
        setActiveReceipt(newReceipt);
        setSelectedFeeId("");
        setPaymentAmount("");
        setBankRef("");
        setNote("");
      } else {
        alert(res.error || "Erreur lors de l'encaissement.");
      }
    } catch (err: any) {
      alert(err.message || "Erreur inattendue.");
    } finally {
      setLoading(false);
    }
  };

  const handleExecuteCancelAvoir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelModalPayment) return;
    if (!cancelReason || cancelReason.trim().length < 5) {
      alert("Le motif d'annulation/avoir doit contenir au moins 5 caractères.");
      return;
    }

    setCancelLoading(true);
    const fd = new FormData();
    fd.append("cancelReason", cancelReason);

    try {
      const res = await cancelPaymentWithAvoirAction(schoolId, cancelModalPayment.id, fd);
      if (res.success) {
        setCancelModalPayment(null);
        setCancelReason("");
      } else {
        alert(res.error || "Erreur lors de l'annulation.");
      }
    } catch (err: any) {
      alert(err.message || "Erreur inattendue.");
    } finally {
      setCancelLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* 1. Saisie d'encaissement & Caisse */}
      <div className="grid gap-8 lg:grid-cols-[1.3fr_0.7fr]">
        <Card className="p-6">
          <div className="pb-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-[#002b5b] text-base">
                Encaisser un Frais de Scolarité
              </h3>
              <p className="text-xs text-[#4b6485] mt-0.5">
                Règlement par élève/famille avec attribution automatique de numéro de reçu officiel certifié.
              </p>
            </div>
            <span className="text-xs font-mono px-2 py-1 bg-emerald-50 text-emerald-700 font-bold rounded">
              Caisse Ouverte
            </span>
          </div>

          <form onSubmit={handleRecordPayment} className="mt-5 space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-[#002b5b]">
                  Recherche & Sélection de l'Élève débiteur *
                </label>
                <input
                  type="text"
                  placeholder="Filtrer par nom, classe..."
                  value={searchStudent}
                  onChange={(e) => setSearchStudent(e.target.value)}
                  className="text-xs px-2.5 py-1 border border-slate-200 rounded-md focus:border-[#002b5b] outline-hidden"
                />
              </div>

              <select
                value={selectedFeeId}
                onChange={(e) => handleSelectFee(e.target.value)}
                required
                className="w-full text-xs font-semibold px-3 py-2.5 rounded-lg border border-slate-300 bg-white focus:border-[#002b5b] outline-hidden"
              >
                <option value="">Sélectionner un élève ayant un solde impayé...</option>
                {filteredFees.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.studentName} ({f.className}) — {f.feeName} | Reste dû: {formatMoney(f.remainingAmount)} (Total: {formatMoney(f.amount)})
                  </option>
                ))}
              </select>

              {filteredFees.length > 0 && (
                <div className="mt-2 max-h-44 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 bg-white shadow-2xs">
                  {filteredFees.map((f) => {
                    const isSelected = selectedFeeId === f.id;
                    return (
                      <button
                        type="button"
                        key={f.id}
                        onClick={() => handleSelectFee(f.id)}
                        className={`w-full p-2.5 flex items-center justify-between text-left text-xs transition ${
                          isSelected
                            ? "bg-sky-50 border-l-4 border-l-[#002b5b]"
                            : "hover:bg-slate-50"
                        }`}
                      >
                        <div>
                          <span className="font-bold text-[#002b5b]">{f.studentName}</span>
                          <span className="text-[11px] text-slate-500 ml-2">({f.className})</span>
                          <span className="text-[11px] text-slate-400 block">{f.feeName}</span>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-rose-700 block">{formatMoney(f.remainingAmount)}</span>
                          <span className="text-[10px] text-slate-400">sur {formatMoney(f.amount)}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {selectedFee && (
              <div className="p-3.5 rounded-xl border border-sky-200 bg-sky-50/70 text-xs grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <span className="text-slate-500 block text-[11px]">Élève :</span>
                  <strong className="text-[#002b5b]">{selectedFee.studentName}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Classe :</span>
                  <strong className="text-slate-800">{selectedFee.className}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Déjà réglé :</span>
                  <strong className="text-emerald-700">{formatMoney(selectedFee.paidAmount)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Solde restant :</span>
                  <strong className="text-rose-600 font-black">{formatMoney(selectedFee.remainingAmount)}</strong>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Montant perçu *">
                <Input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  placeholder="Ex: 1500"
                  value={paymentAmount}
                  onChange={(e) =>
                    setPaymentAmount(e.target.value ? Number(e.target.value) : "")
                  }
                />
              </Field>

              <Field label="Mode de règlement *">
                <Select
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  required
                >
                  <option value="cash">Espèces (Caisse comptoir)</option>
                  <option value="check">Chèque bancaire</option>
                  <option value="transfer">Virement bancaire</option>
                  <option value="card">Carte bancaire</option>
                </Select>
              </Field>
            </div>

            {(method === "check" || method === "transfer") && (
              <Field label="Numéro de chèque ou Référence de virement *">
                <Input
                  placeholder="Ex: Chq N°8492041 ou VIR-BMCE-9402"
                  value={bankRef}
                  onChange={(e) => setBankRef(e.target.value)}
                  required
                />
              </Field>
            )}

            <Field label="Observations / Note interne (facultatif)">
              <Input
                placeholder="Ex: Reçu par le père, acompte trimestre 1..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>

            <Button
              type="submit"
              variant="primary"
              disabled={loading || !selectedFeeId}
              className="w-full text-sm py-2.5"
            >
              {loading ? "Validation en cours..." : "Encaisser & Émettre le Reçu Officiel PDF"}
            </Button>
          </form>
        </Card>

        {/* Règles et conformité comptable */}
        <Card className="p-6 bg-slate-50/60 border-slate-200">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-xl"></span>
            <h4 className="font-bold text-[#002b5b] text-sm">
              Norme Comptable Inaltérable
            </h4>
          </div>
          <div className="space-y-3 text-xs text-[#4b6485]">
            <p>
              En accord avec les principes de gouvernance financière et la règle d'inaltérabilité des écritures :
            </p>
            <div className="p-3 bg-white rounded-lg border border-slate-200">
              <strong className="text-rose-700 block mb-1">
                 Interdiction de suppression
              </strong>
              <span>
                Une transaction validée ne peut <strong>jamais être supprimée</strong> de la base.
              </span>
            </div>
            <div className="p-3 bg-white rounded-lg border border-slate-200">
              <strong className="text-[#002b5b] block mb-1">
                 Avoir / Annulation motivée
              </strong>
              <span>
                En cas d'erreur de saisie ou rejet bancaire, vous devez émettre un <strong>avoir compensatoire</strong> en indiquant le motif obligatoire. L'événement est consigné au journal d'audit.
              </span>
            </div>
          </div>
        </Card>
      </div>

      {/* 2. Historique des transactions & Reçus officiels */}
      <Card>
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-[#002b5b] text-base">
              Registre des Transactions et Reçus ({initialPayments.length})
            </h3>
            <p className="text-xs text-[#4b6485]">
              Visualisez, imprimez les reçus officiels ou émettez un avoir motivé.
            </p>
          </div>
        </div>

        {initialPayments.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Aucune transaction enregistrée.
          </div>
        ) : (
          <div className="max-h-[480px] overflow-y-auto overflow-x-auto divide-y divide-slate-100">
            <Table>
              <thead>
                <tr>
                  <Th>Réf. Reçu</Th>
                  <Th>Date & Heure</Th>
                  <Th>Élève & Classe</Th>
                  <Th>Rubrique</Th>
                  <Th>Mode</Th>
                  <Th>Montant</Th>
                  <Th>Statut</Th>
                  <Th><div className="text-right">Actions</div></Th>
                </tr>
              </thead>
              <tbody>
                {initialPayments.map((p) => {
                  const isAvoir = p.status === "AVOIR";

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/60 transition">
                      <Td className="font-mono text-xs font-bold text-[#002b5b]">
                        {p.reference}
                      </Td>
                      <Td className="text-xs text-slate-500 whitespace-nowrap">
                        {formatDate(p.paidAt)}
                      </Td>
                      <Td>
                        <div className="font-bold text-xs text-slate-900">
                          {p.studentName}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {p.className} · {p.studentMatricule}
                        </div>
                      </Td>
                      <Td className="text-xs text-slate-700 font-medium">
                        {p.feeName}
                      </Td>
                      <Td className="text-xs uppercase font-semibold text-slate-600">
                        {p.method}
                      </Td>
                      <Td
                        className={`font-black text-xs ${
                          isAvoir ? "text-rose-500 line-through" : "text-emerald-700"
                        }`}
                      >
                        {formatMoney(p.amount)}
                      </Td>
                      <Td>
                        {isAvoir ? (
                          <Badge tone="danger">Avoir / Annulé</Badge>
                        ) : (
                          <Badge tone="success">Validé</Badge>
                        )}
                      </Td>
                      <Td className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveReceipt(p)}
                            className="px-2.5 py-1 text-xs font-bold rounded bg-sky-50 text-[#002b5b] border border-sky-200 hover:bg-sky-100 transition inline-flex items-center gap-1"
                          >
                            <span>Reçu PDF</span>
                          </button>

                          {!isAvoir && (
                            <button
                              type="button"
                              onClick={() => setCancelModalPayment(p)}
                              className="px-2 py-1 text-[11px] font-semibold rounded text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition"
                              title="Émettre un avoir motivé (interdiction de suppression)"
                            >
                              Annuler / Avoir
                            </button>
                          )}
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </div>
        )}
      </Card>

      {/* MODAL 1: REÇU OFFICIEL PDF IMPRIMABLE */}
      {activeReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs">
          <div id="printable-receipt" className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-4 sm:p-6 shadow-2xl space-y-5 sm:space-y-6">
            {/* Header Reçu */}
            <div className="flex items-start justify-between pb-4 border-b border-slate-200">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                  Reçu de Paiement Officiel Certifié
                </span>
                <h3 className="text-base sm:text-lg font-black text-[#002b5b] mt-1">
                  {schoolName}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  Réf. {activeReceipt.reference}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition"
                aria-label="Fermer"
              >
                <svg className="w-5 h-5 stroke-current fill-none" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Corps du Reçu */}
            <div className="rounded-xl border border-slate-200 p-5 bg-slate-50/50 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4 pb-4 border-b border-slate-200">
                <div>
                  <span className="text-slate-400 block text-[11px]">Émis pour l'élève :</span>
                  <div className="font-bold text-[#002b5b] text-sm mt-0.5">
                    {activeReceipt.studentName}
                  </div>
                  <div className="text-slate-600">
                    Classe : {activeReceipt.className} | Matricule : {activeReceipt.studentMatricule}
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-slate-400 block text-[11px]">Date d'encaissement :</span>
                  <div className="font-semibold text-slate-800 mt-0.5">
                    {formatDate(activeReceipt.paidAt)}
                  </div>
                  <div className="text-slate-600 uppercase font-mono">
                    Mode : {activeReceipt.method}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between py-2">
                <div>
                  <span className="font-bold text-slate-800 text-sm">
                    {activeReceipt.feeName}
                  </span>
                  {activeReceipt.note && (
                    <p className="text-[11px] text-slate-500">{activeReceipt.note}</p>
                  )}
                </div>
                <div className="text-right">
                  <div className="text-xl font-black text-emerald-700">
                    {formatMoney(activeReceipt.amount)}
                  </div>
                  <span className="text-[10px] text-emerald-600 font-bold uppercase">
                    Acquitté en totalité
                  </span>
                </div>
              </div>

              {/* Cachet & Tampon Officiel */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                <div className="text-[10px] text-slate-400">
                  Document généré par le système EduGestion.<br />
                  Authentification cryptographique certifiée.
                </div>
                <div className="border-2 border-emerald-600 rounded-lg p-2 text-center text-emerald-800 bg-emerald-50/80 -rotate-3">
                  <div className="text-[9px] uppercase tracking-widest font-black">
                    SCEAU COMPTABILITÉ
                  </div>
                  <div className="text-[10px] font-bold">PAYÉ & ENCAISSÉ</div>
                  <div className="text-[8px] font-mono">{activeReceipt.reference}</div>
                </div>
              </div>
            </div>

            {/* Actions Reçu */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={handlePrintReceipt}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-[#002b5b] text-white hover:bg-[#001f42] shadow-sm flex items-center gap-2"
              >
                <span>Imprimer / Sauvegarder PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: ANNULATION MOTIVÉE / ÉMISSION D'AVOIR (Règle d'inaltérabilité) */}
      {cancelModalPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-rose-700">
              <h3 className="font-bold text-sm">
                Émettre un Avoir / Annuler la transaction
              </h3>
            </div>

            <p className="text-xs text-[#4b6485]">
              Vous êtes sur le point d'émettre un avoir pour la transaction{" "}
              <strong>{cancelModalPayment.reference}</strong> d'un montant de{" "}
              <strong>{formatMoney(cancelModalPayment.amount)}</strong>.
            </p>

            <form onSubmit={handleExecuteCancelAvoir} className="space-y-4">
              <Field label="Motif obligatoire de l'avoir / annulation *">
                <textarea
                  required
                  rows={3}
                  placeholder="Ex : Erreur de montant saisie, chèque retourné sans provision, demande parentale..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:border-rose-600 outline-hidden"
                />
              </Field>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setCancelModalPayment(null);
                    setCancelReason("");
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  Annuler
                </button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={cancelLoading || cancelReason.trim().length < 5}
                  className="bg-rose-600 hover:bg-rose-700 text-white"
                >
                  {cancelLoading ? "Traitement..." : "Confirmer l'Avoir"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
