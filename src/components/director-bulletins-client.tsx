"use client";

import { useState } from "react";
import { Button, Card, Table, Td, Th, Badge } from "@/components/ui";
import {
  signReportCardAction,
  bulkSignClassBulletinsAction,
  bulkSignSelectedReportCardsAction,
} from "@/app/actions/director";
import { formatDate } from "@/lib/utils";

interface BulletinItem {
  id: string;
  studentId: string;
  studentName: string;
  studentMatricule: string;
  className: string;
  classId: string;
  termId: string;
  termName: string;
  average: number | null;
  signedByDirector: boolean;
  signedAt: string | null;
  directorSignature: string | null;
  published: boolean;
}

interface ClassItem {
  id: string;
  name: string;
}

interface TermItem {
  id: string;
  name: string;
}

interface Props {
  schoolId: string;
  bulletins: BulletinItem[];
  classes: ClassItem[];
  terms: TermItem[];
  directorName: string;
}

export function DirectorBulletinsClient({
  schoolId,
  bulletins: initialBulletins,
  classes,
  terms,
  directorName,
}: Props) {
  const [bulletins, setBulletins] = useState<BulletinItem[]>(initialBulletins);
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [selectedTermId, setSelectedTermId] = useState<string>(
    terms[0]?.id || ""
  );
  const [signingId, setSigningId] = useState<string | null>(null);
  const [bulkLoading, setBulkLoading] = useState<boolean>(false);
  const [signatureModalCard, setSignatureModalCard] = useState<BulletinItem | null>(null);
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);

  const filtered = bulletins.filter((b) => {
    const matchClass =
      selectedClassId === "" || b.classId === selectedClassId;
    const matchTerm = selectedTermId === "" || b.termId === selectedTermId;
    return matchClass && matchTerm;
  });

  const unsignedInSelection = filtered.filter((b) => !b.signedByDirector);

  const handleToggleSelectAll = () => {
    const unsignedIds = unsignedInSelection.map((b) => b.id);
    if (selectedCardIds.length === unsignedIds.length && unsignedIds.length > 0) {
      setSelectedCardIds([]);
    } else {
      setSelectedCardIds(unsignedIds);
    }
  };

  const handleToggleSelectOne = (id: string) => {
    setSelectedCardIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkSignSelected = async () => {
    const idsToSign =
      selectedCardIds.length > 0
        ? selectedCardIds
        : unsignedInSelection.map((b) => b.id);

    if (idsToSign.length === 0) {
      alert("Aucun bulletin non visé à signer.");
      return;
    }

    if (
      !confirm(
        `Voulez-vous apposer votre visa électronique officiel sur les ${idsToSign.length} bulletins sélectionnés et les publier aux familles ?`
      )
    ) {
      return;
    }

    setBulkLoading(true);
    try {
      const res = await bulkSignSelectedReportCardsAction(schoolId, idsToSign);
      if (res.success) {
        setBulletins((prev) =>
          prev.map((b) =>
            idsToSign.includes(b.id)
              ? {
                  ...b,
                  signedByDirector: true,
                  signedAt: new Date().toISOString(),
                  directorSignature: `Direction Générale - Visa électronique par ${directorName}`,
                  published: true,
                }
              : b
          )
        );
        setSelectedCardIds([]);
      } else {
        alert(res.error || "Erreur lors de la signature groupée.");
      }
    } catch (err: any) {
      alert(err.message || "Erreur inattendue.");
    } finally {
      setBulkLoading(false);
    }
  };

  const handleSignSingle = async (cardId: string) => {
    setSigningId(cardId);
    try {
      const res = await signReportCardAction(schoolId, cardId, directorName);
      if (res.success) {
        setBulletins((prev) =>
          prev.map((b) =>
            b.id === cardId
              ? {
                  ...b,
                  signedByDirector: true,
                  signedAt: new Date().toISOString(),
                  directorSignature: `Direction Générale - Certifié par ${directorName}`,
                  published: true,
                }
              : b
          )
        );
        setSignatureModalCard(null);
      } else {
        alert(res.error || "Erreur lors de la signature.");
      }
    } catch (err: any) {
      alert(err.message || "Erreur inattendue.");
    } finally {
      setSigningId(null);
    }
  };

  const handleBulkSignClass = async () => {
    if (!selectedClassId || !selectedTermId) {
      alert("Veuillez sélectionner une classe et un trimestre spécifiques.");
      return;
    }

    if (
      !confirm(
        `Voulez-vous apposer votre visa électronique officiel sur les ${unsignedInSelection.length} bulletins de cette classe et les publier aux familles ?`
      )
    ) {
      return;
    }

    setBulkLoading(true);
    try {
      const res = await bulkSignClassBulletinsAction(
        schoolId,
        selectedClassId,
        selectedTermId
      );
      if (res.success) {
        setBulletins((prev) =>
          prev.map((b) =>
            b.classId === selectedClassId && b.termId === selectedTermId
              ? {
                  ...b,
                  signedByDirector: true,
                  signedAt: new Date().toISOString(),
                  directorSignature: `Direction Générale - Visa collectif par ${directorName}`,
                  published: true,
                }
              : b
          )
        );
      } else {
        alert(res.error || "Erreur lors de la signature groupée.");
      }
    } catch (err: any) {
      alert(err.message || "Erreur inattendue.");
    } finally {
      setBulkLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Barre de filtrage & action de signature collective */}
      <Card className="p-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <label className="text-[11px] font-bold text-[#002b5b] block mb-1">
                Classe :
              </label>
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:border-[#002b5b] outline-hidden font-semibold"
              >
                <option value="">Toutes les classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-[#002b5b] block mb-1">
                Trimestre :
              </label>
              <select
                value={selectedTermId}
                onChange={(e) => setSelectedTermId(e.target.value)}
                className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 focus:border-[#002b5b] outline-hidden font-semibold"
              >
                {terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {unsignedInSelection.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition"
                >
                  {selectedCardIds.length === unsignedInSelection.length && unsignedInSelection.length > 0
                    ? "Tout décocher"
                    : `Tout cocher (${unsignedInSelection.length})`}
                </button>

                <Button
                  variant="primary"
                  disabled={bulkLoading || (selectedCardIds.length === 0 && unsignedInSelection.length === 0)}
                  onClick={handleBulkSignSelected}
                  className="text-xs py-2 px-3.5 shadow-sm inline-flex items-center gap-1.5"
                >
                  <span>
                    {bulkLoading
                      ? "Signature en cours..."
                      : selectedCardIds.length > 0
                      ? `Signer la sélection (${selectedCardIds.length})`
                      : `Tout cocher et signer (${unsignedInSelection.length})`}
                  </span>
                </Button>
              </>
            )}

            <div className="text-right pl-3 border-l border-slate-200">
              <span className="text-[11px] text-slate-400 block">
                Statut des visas
              </span>
              <span className="text-xs font-bold text-[#002b5b]">
                {filtered.length - unsignedInSelection.length} / {filtered.length} visés
              </span>
            </div>
          </div>
        </div>
      </Card>

      {/* Tableau des bulletins */}
      <Card>
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-[#002b5b] text-sm">
              Bulletins Trimestriels ({filtered.length})
            </h3>
            <p className="text-xs text-[#4b6485]">
              Le visa de la Direction est juridiquement requis pour débloquer la consultation dans l'espace Parent et Élève.
            </p>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Aucun bulletin trouvé pour cette sélection.
          </div>
        ) : (
          <div className="max-h-[520px] overflow-y-auto overflow-x-auto divide-y divide-slate-100">
            <Table>
              <thead>
                <tr>
                  <Th className="w-10 text-center">
                    <input
                      type="checkbox"
                      aria-label="Tout cocher"
                      title="Tout cocher les bulletins non visés"
                      disabled={unsignedInSelection.length === 0}
                      checked={
                        selectedCardIds.length === unsignedInSelection.length &&
                        unsignedInSelection.length > 0
                      }
                      onChange={handleToggleSelectAll}
                      className="rounded border-slate-300 text-[#002b5b] focus:ring-[#002b5b] cursor-pointer"
                    />
                  </Th>
                  <Th>Élève</Th>
                  <Th>Classe</Th>
                  <Th>Période</Th>
                  <Th>Moyenne Générale</Th>
                  <Th>État Visa Direction</Th>
                  <Th>Certification Électronique</Th>
                  <Th><div className="text-right">Action</div></Th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => {
                  const isSigned = b.signedByDirector;
                  const isSigning = signingId === b.id;
                  const isChecked = selectedCardIds.includes(b.id);

                  return (
                    <tr key={b.id} className="hover:bg-slate-50/60 transition">
                      <Td className="text-center">
                        <input
                          type="checkbox"
                          disabled={isSigned}
                          checked={isChecked}
                          onChange={() => handleToggleSelectOne(b.id)}
                          className="rounded border-slate-300 text-[#002b5b] focus:ring-[#002b5b] cursor-pointer disabled:opacity-30"
                        />
                      </Td>
                      <Td>
                        <div className="font-bold text-xs text-slate-900">
                          {b.studentName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {b.studentMatricule}
                        </div>
                      </Td>
                      <Td className="text-xs text-slate-600 font-semibold">
                        {b.className}
                      </Td>
                      <Td className="text-xs text-slate-500">{b.termName}</Td>
                      <Td className="font-black text-xs text-slate-900">
                        {b.average !== null ? `${b.average.toFixed(2)} / 20` : "En attente"}
                      </Td>
                      <Td>
                        {isSigned ? (
                          <Badge tone="success">Visé & Publié</Badge>
                        ) : (
                          <Badge tone="warning">En attente de visa</Badge>
                        )}
                      </Td>
                      <Td className="text-xs text-slate-600 max-w-xs truncate">
                        {isSigned ? (
                          <div className="text-emerald-700 font-mono text-[11px]">
                            <span title={b.directorSignature || ""}>
                              {b.directorSignature || "Certifié par la Direction"}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Non certifié</span>
                        )}
                      </Td>
                      <Td className="text-right">
                        {isSigned ? (
                          <span className="text-xs font-bold text-emerald-700">
                            Signé
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isSigning}
                            onClick={() => setSignatureModalCard(b)}
                            className="px-2.5 py-1 text-xs font-bold rounded-lg bg-sky-50 text-[#002b5b] border border-sky-200 hover:bg-sky-100 transition inline-flex items-center"
                          >
                            <span>{isSigning ? "Signature..." : "Viser & Signer"}</span>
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

      {/* MODAL VISA ÉLECTRONIQUE DU DIRECTEUR */}
      {signatureModalCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-[#002b5b]">
              <h3 className="font-bold text-base">
                Visa Électronique Officiel du Directeur
              </h3>
            </div>

            <p className="text-xs text-[#4b6485]">
              En apposant votre signature, vous certifiez l'exactitude des notes et observations pour l'élève{" "}
              <strong>{signatureModalCard.studentName}</strong> ({signatureModalCard.className}) au titre du{" "}
              <strong>{signatureModalCard.termName}</strong>.
            </p>

            <div className="rounded-xl border border-slate-200 p-4 bg-slate-50 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Moyenne calculée :</span>
                <strong className="text-slate-900 font-mono">
                  {signatureModalCard.average !== null
                    ? `${signatureModalCard.average.toFixed(2)} / 20`
                    : "—"}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Signataire :</span>
                <strong className="text-[#002b5b]">{directorName}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date du visa :</span>
                <span className="font-mono">{new Date().toLocaleDateString("fr-FR")}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSignatureModalCard(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                Annuler
              </button>
              <Button
                variant="primary"
                disabled={signingId === signatureModalCard.id}
                onClick={() => handleSignSingle(signatureModalCard.id)}
                className="inline-flex items-center gap-1.5"
              >
                <span>Apposer le Visa & Publier</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
