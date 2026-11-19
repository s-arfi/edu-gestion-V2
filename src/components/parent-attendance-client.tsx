"use client";

import { useState, useTransition, useRef } from "react";
import { Badge, Button, Card, Table, Td, Th } from "@/components/ui";
import { formatDate, fullName } from "@/lib/utils";
import {
  parentJustifyAttendanceAction,
  parentDeclareFutureAbsenceAction,
} from "@/app/actions/parent-actions";

export interface ParentAttendanceItem {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  date: string | Date;
  time?: string | null;
  status: "ABSENT" | "LATE" | "EXCUSED";
  subjectName: string;
  reason?: string | null;
  justified: boolean;
  justificationStatus: string;
  justificationType?: string | null;
  justificationComment?: string | null;
  justificationFile?: string | null;
  rejectionReason?: string | null;
}

export interface ParentChildInfo {
  id: string;
  firstName: string;
  lastName: string;
  className: string;
}

async function compressImageIfNeeded(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 800 * 1024) {
    return file;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1920;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(file);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) return resolve(file);
          const compressed = new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), {
            type: "image/jpeg",
          });
          resolve(compressed);
        },
        "image/jpeg",
        0.82
      );
    };
    img.onerror = () => resolve(file);
    img.src = url;
  });
}

export function ParentAttendanceClient({
  schoolId,
  initialRows,
  childrenList,
}: {
  schoolId: string;
  initialRows: ParentAttendanceItem[];
  childrenList: ParentChildInfo[];
}) {
  const [rows, setRows] = useState<ParentAttendanceItem[]>(initialRows);
  const [selectedChildId, setSelectedChildId] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "UNJUSTIFIED" | "PENDING" | "JUSTIFIED"
  >("ALL");

  // État du modal de justification
  const [justifyingItem, setJustifyingItem] = useState<ParentAttendanceItem | null>(null);
  const [reasonType, setReasonType] = useState("Certificat médical");
  const [comment, setComment] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isCameraActive, setIsCameraActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  // État du modal de déclaration d'absence future
  const [isDeclareOpen, setIsDeclareOpen] = useState(false);
  const [declareStudentId, setDeclareStudentId] = useState(childrenList[0]?.id || "");
  const [declareDate, setDeclareDate] = useState("");
  const [declareReason, setDeclareReason] = useState("Rendez-vous médical");
  const [declareComment, setDeclareComment] = useState("");

  const [isPending, startTransition] = useTransition();
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Filtrage
  const childFiltered = rows.filter((r) =>
    selectedChildId === "ALL" ? true : r.studentId === selectedChildId
  );

  const displayedRows = childFiltered.filter((r) => {
    const isJustified =
      r.justified ||
      r.status === "EXCUSED" ||
      r.justificationStatus === "JUSTIFIE_VALIDE";
    const isPendingStatus = r.justificationStatus === "EN_ATTENTE_VALIDATION";

    if (statusFilter === "UNJUSTIFIED") {
      return !isJustified && !isPendingStatus;
    }
    if (statusFilter === "PENDING") {
      return isPendingStatus;
    }
    if (statusFilter === "JUSTIFIED") {
      return isJustified;
    }
    return true;
  });

  // Statistiques calculées
  const totalCount = childFiltered.length;
  const unjustifiedCount = childFiltered.filter(
    (r) =>
      !r.justified &&
      r.status !== "EXCUSED" &&
      r.justificationStatus !== "JUSTIFIE_VALIDE" &&
      r.justificationStatus !== "EN_ATTENTE_VALIDATION"
  ).length;
  const pendingCount = childFiltered.filter(
    (r) => r.justificationStatus === "EN_ATTENTE_VALIDATION"
  ).length;
  const justifiedCount = childFiltered.filter(
    (r) =>
      r.justified ||
      r.status === "EXCUSED" ||
      r.justificationStatus === "JUSTIFIE_VALIDE"
  ).length;

  const handleFileChange = async (newFile: File | null) => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    if (!newFile) {
      setFile(null);
      setPreviewUrl(null);
      return;
    }
    if (newFile.size > 20 * 1024 * 1024) {
      setErrorMessage("Le fichier dépasse 20 Mo. Veuillez sélectionner un document plus léger.");
      return;
    }
    setErrorMessage(null);
    const processed = await compressImageIfNeeded(newFile);
    setFile(processed);
    if (processed.type.startsWith("image/")) {
      setPreviewUrl(URL.createObjectURL(processed));
    } else {
      setPreviewUrl(null);
    }
  };

  const startCamera = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        cameraInputRef.current?.click();
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      setIsCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
      }, 100);
    } catch {
      cameraInputRef.current?.click();
    }
  };

  const takeSnapshot = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement("canvas");
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (blob) {
            const capturedFile = new File(
              [blob],
              `photo_justificatif_${Date.now()}.jpg`,
              { type: "image/jpeg" }
            );
            handleFileChange(capturedFile);
          }
        },
        "image/jpeg",
        0.88
      );
    }
    stopCamera();
  };

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  };

  const closeJustifyModal = () => {
    stopCamera();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setJustifyingItem(null);
    setFile(null);
    setPreviewUrl(null);
    setErrorMessage(null);
  };

  const handleOpenJustifyModal = (item: ParentAttendanceItem) => {
    stopCamera();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setJustifyingItem(item);
    setReasonType(item.justificationType || "Certificat médical");
    setComment(item.justificationComment || "");
    setFile(null);
    setPreviewUrl(null);
    setIsCameraActive(false);
    setErrorMessage(null);
  };

  const handleSubmitJustification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!justifyingItem) return;

    setErrorMessage(null);
    const fd = new FormData();
    fd.append("reasonType", reasonType);
    fd.append("comment", comment);
    if (file) {
      fd.append("certificateFile", file);
    }

    startTransition(async () => {
      try {
        const res = await parentJustifyAttendanceAction(
          schoolId,
          justifyingItem.id,
          fd
        );

        if (res.success) {
          setRows((prev) =>
            prev.map((r) =>
              r.id === justifyingItem.id
                ? {
                    ...r,
                    justificationStatus: "EN_ATTENTE_VALIDATION",
                    justificationType: reasonType,
                    justificationComment: comment || null,
                    justificationFile: file ? file.name : r.justificationFile,
                    reason: `${reasonType}${comment ? ` : ${comment}` : ""} (En attente de validation scolarité)`,
                  }
                : r
            )
          );
          closeJustifyModal();
          setToastMessage("Le justificatif a bien été transmis au secrétariat.");
          setTimeout(() => setToastMessage(null), 5000);
        } else {
          setErrorMessage(res.error || "Une erreur est survenue.");
        }
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Une erreur est survenue lors de l'envoi du fichier."
        );
      }
    });
  };

  const handleSubmitDeclareFuture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!declareStudentId || !declareDate) {
      setErrorMessage("Veuillez remplir la date de l'absence.");
      return;
    }

    setErrorMessage(null);
    const fd = new FormData();
    fd.append("studentId", declareStudentId);
    fd.append("date", declareDate);
    fd.append("reasonType", declareReason);
    fd.append("comment", declareComment);

    startTransition(async () => {
      const res = await parentDeclareFutureAbsenceAction(schoolId, fd);
      if (res.success) {
        setIsDeclareOpen(false);
        setToastMessage("L'absence préventive a bien été enregistrée pour le secrétariat.");
        setTimeout(() => setToastMessage(null), 5000);
        // Rechargement léger de la page
        window.location.reload();
      } else {
        setErrorMessage(res.error || "Erreur lors de l'enregistrement.");
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 shadow-sm animate-fade-in">
          <span>✓ {toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="text-emerald-700 hover:text-emerald-900 font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* Barre d'action supérieure */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Sélecteur d'enfant */}
        {childrenList.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-white p-1.5 shadow-2xs">
            <span className="px-2.5 text-xs font-bold text-[#4b6485]">Élève :</span>
            <button
              type="button"
              onClick={() => setSelectedChildId("ALL")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                selectedChildId === "ALL"
                  ? "bg-[#002b5b] text-white"
                  : "bg-transparent text-[#002b5b] hover:bg-[#f4f8fc]"
              }`}
            >
              Tous ({childrenList.length})
            </button>
            {childrenList.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedChildId(c.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  selectedChildId === c.id
                    ? "bg-[#002b5b] text-white"
                    : "bg-transparent text-[#002b5b] hover:bg-[#f4f8fc]"
                }`}
              >
                {c.firstName} ({c.className})
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setIsDeclareOpen(true);
            setErrorMessage(null);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-[#002b5b] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#003d80]"
        >
          <span>📅</span>
          <span>Signaler une absence prévue</span>
        </button>
      </div>

      {/* Indicateurs statistiques */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-line bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#4b6485]">
            Total signalées
          </p>
          <p className="mt-1 text-2xl font-black text-[#002b5b]">{totalCount}</p>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-rose-800">
            À justifier
          </p>
          <p className="mt-1 text-2xl font-black text-rose-600">{unjustifiedCount}</p>
          <p className="text-[10px] text-rose-700 font-medium">Action requise</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
            En attente validation
          </p>
          <p className="mt-1 text-2xl font-black text-amber-600">{pendingCount}</p>
          <p className="text-[10px] text-amber-800 font-medium">Traitement scolarité</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            Validées / Excusées
          </p>
          <p className="mt-1 text-2xl font-black text-emerald-600">{justifiedCount}</p>
          <p className="text-[10px] text-emerald-700 font-medium">Régularisées</p>
        </div>
      </div>

      {/* Onglets de filtrage par état */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line pb-3">
        <button
          type="button"
          onClick={() => setStatusFilter("ALL")}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            statusFilter === "ALL"
              ? "bg-[#002b5b] text-white"
              : "bg-[#f4f8fc] text-[#4b6485] hover:bg-[#eaf2fb]"
          }`}
        >
          Toutes ({totalCount})
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter("UNJUSTIFIED")}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            statusFilter === "UNJUSTIFIED"
              ? "bg-rose-600 text-white shadow-xs"
              : "bg-rose-50 text-rose-700 hover:bg-rose-100/70 border border-rose-200"
          }`}
        >
          ⚠️ À justifier ({unjustifiedCount})
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter("PENDING")}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            statusFilter === "PENDING"
              ? "bg-amber-500 text-white shadow-xs"
              : "bg-amber-50 text-amber-800 hover:bg-amber-100/70 border border-amber-200"
          }`}
        >
          ⏳ En cours de vérification ({pendingCount})
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter("JUSTIFIED")}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            statusFilter === "JUSTIFIED"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100/70 border border-emerald-200"
          }`}
        >
          ✓ Régularisées ({justifiedCount})
        </button>
      </div>

      {/* Tableau des absences */}
      <Card className="overflow-hidden border border-line bg-surface p-0 shadow-sm">
        {displayedRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#4b6485]">
            <p className="text-base font-bold text-[#002b5b]">
              Aucune absence dans cette catégorie.
            </p>
            <p className="mt-1 text-xs text-[#64748b]">
              L'assiduité est parfaitement à jour pour les filtres sélectionnés.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <thead>
                <tr>
                  <Th>Date & Créneau</Th>
                  <Th>Élève</Th>
                  <Th>Matière</Th>
                  <Th>Statut</Th>
                  <Th>Justification & Motif</Th>
                  <Th>Action</Th>
                </tr>
              </thead>
              <tbody>
                {displayedRows.map((a) => {
                  const isJustified =
                    a.justified ||
                    a.status === "EXCUSED" ||
                    a.justificationStatus === "JUSTIFIE_VALIDE";
                  const isPendingStatus =
                    a.justificationStatus === "EN_ATTENTE_VALIDATION";
                  const isRejected =
                    a.justificationStatus === "JUSTIFIE_REFUSE";

                  return (
                    <tr key={a.id} className="hover:bg-slate-50/70 transition">
                      <Td className="whitespace-nowrap">
                        <p className="font-bold text-[#002b5b] text-xs">
                          {formatDate(a.date)}
                        </p>
                        <p className="text-[11px] text-[#4b6485]">
                          {a.time ? `🕐 ${a.time}` : "Journée / Session"}
                        </p>
                      </Td>
                      <Td>
                        <p className="font-bold text-[#002b5b] text-sm">
                          {a.studentName}
                        </p>
                        <p className="text-[11px] font-semibold text-[#4b6485]">
                          {a.className}
                        </p>
                      </Td>
                      <Td className="text-xs font-semibold text-[#002b5b]">
                        {a.subjectName}
                      </Td>
                      <Td>
                        <Badge
                          tone={
                            a.status === "ABSENT"
                              ? "danger"
                              : a.status === "LATE"
                                ? "warning"
                                : "success"
                          }
                        >
                          {a.status === "ABSENT"
                            ? "Absent"
                            : a.status === "LATE"
                              ? "Retard"
                              : "Excusé"}
                        </Badge>
                      </Td>
                      <Td className="max-w-[280px]">
                        {isJustified ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                              ✓ Justifiée & Validée
                            </span>
                            <p className="text-xs text-[#4b6485] truncate">
                              {a.reason || "Validé par l'administration"}
                            </p>
                          </div>
                        ) : isPendingStatus ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 border border-amber-200">
                              ⏳ En cours de vérification
                            </span>
                            <p className="text-xs text-[#4b6485] truncate">
                              {a.justificationType || "Justificatif déposé"}
                              {a.justificationFile ? ` (${a.justificationFile})` : ""}
                            </p>
                          </div>
                        ) : isRejected ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 border border-rose-200">
                              ✕ Justificatif refusé
                            </span>
                            <p className="text-xs text-rose-600 truncate">
                              Motif : {a.rejectionReason || "Non recevable"}
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 border border-rose-200">
                              ⚠️ Non justifiée
                            </span>
                            <p className="text-[11px] text-[#64748b]">
                              Veuillez transmettre un justificatif
                            </p>
                          </div>
                        )}
                      </Td>
                      <Td className="text-right whitespace-nowrap">
                        {!isJustified ? (
                          <button
                            type="button"
                            onClick={() => handleOpenJustifyModal(a)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#002b5b] bg-white px-3.5 py-1.5 text-xs font-bold text-[#002b5b] shadow-2xs hover:bg-[#002b5b] hover:text-white transition"
                          >
                            <span>📝</span>
                            <span>{isPendingStatus ? "Modifier" : "Justifier"}</span>
                          </button>
                        ) : (
                          <span className="text-xs font-bold text-emerald-600">
                            En règle ✓
                          </span>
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

      {/* Modal Justifier une absence */}
      {justifyingItem && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) closeJustifyModal();
          }}
          className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-4 backdrop-blur-xs animate-fade-in flex items-start sm:items-center justify-center text-left whitespace-normal font-sans"
        >
          <div className="relative my-auto w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-line bg-white p-6 shadow-2xl text-left whitespace-normal font-sans">
            <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#002b5b]">
                  Justifier une absence
                </h3>
                <p className="text-xs text-[#4b6485]">
                  Pour {justifyingItem.studentName} · Le {formatDate(justifyingItem.date)} ({justifyingItem.subjectName})
                </p>
              </div>
              <button
                type="button"
                onClick={closeJustifyModal}
                className="rounded-lg p-1 text-[#4b6485] hover:bg-slate-100 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {errorMessage && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
                ⚠️ {errorMessage}
              </div>
            )}

            <form onSubmit={handleSubmitJustification} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#4b6485] mb-1.5">
                  Motif de l'absence *
                </label>
                <select
                  value={reasonType}
                  onChange={(e) => setReasonType(e.target.value)}
                  className="w-full rounded-xl border border-line bg-[#f8fafc] px-3.5 py-2.5 text-sm font-semibold text-[#002b5b] focus:border-[#002b5b] focus:outline-hidden"
                  required
                >
                  <option value="Certificat médical">🩺 Certificat médical / Maladie</option>
                  <option value="Rendez-vous médical">🏥 Rendez-vous médical spécialiste</option>
                  <option value="Raison familiale impérieuse">👨‍👩‍👧 Raison familiale impérieuse</option>
                  <option value="Événement imprévu / Transport">🚌 Événement imprévu / Problème de transport</option>
                  <option value="Mot d'absence des parents">✉️ Mot d'absence des parents</option>
                  <option value="Autre motif">Autre motif légitime</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#4b6485] mb-1.5">
                  Explications / Remarques pour la scolarité
                </label>
                <textarea
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Ex : Lucas a consulté le médecin ce matin pour une grippe. Repos prescrit jusqu'à jeudi."
                  className="w-full rounded-xl border border-line bg-[#f8fafc] p-3 text-xs text-[#002b5b] placeholder:text-[#94a3b8] focus:border-[#002b5b] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#4b6485] mb-1.5">
                  Pièce justificative (Certificat médical, photo ou document PDF)
                </label>

                {/* Inputs cachés déclenchés par la liste déroulante */}
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    handleFileChange(e.target.files?.[0] || null);
                    e.target.value = "";
                  }}
                  className="hidden"
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/heic,image/*"
                  onChange={(e) => {
                    handleFileChange(e.target.files?.[0] || null);
                    e.target.value = "";
                  }}
                  className="hidden"
                />
                <input
                  ref={docInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={(e) => {
                    handleFileChange(e.target.files?.[0] || null);
                    e.target.value = "";
                  }}
                  className="hidden"
                />

                {/* Flux webcam direct si activé */}
                {isCameraActive && (
                  <div className="mb-3 overflow-hidden rounded-2xl border-2 border-[#002b5b] bg-black p-3 text-center space-y-2.5">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      className="w-full max-h-52 rounded-xl object-cover mx-auto"
                    />
                    <div className="flex items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={takeSnapshot}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 shadow-md transition"
                      >
                        📸 Prendre la photo
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="inline-flex items-center gap-1 rounded-xl bg-slate-700 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-600 transition"
                      >
                        ✕ Annuler
                      </button>
                    </div>
                  </div>
                )}

                {/* Ligne avec liste déroulante et état du fichier à côté */}
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-[#f8fafc] p-2.5">
                  <div className="w-full sm:w-auto min-w-[220px]">
                    <select
                      value=""
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "CAMERA") startCamera();
                        else if (val === "GALLERY") galleryInputRef.current?.click();
                        else if (val === "FILE") docInputRef.current?.click();
                      }}
                      className="w-full rounded-lg border border-line bg-white px-3 py-2 text-xs font-semibold text-[#002b5b] focus:border-[#002b5b] focus:outline-hidden shadow-2xs"
                    >
                      <option value="" disabled>
                        Choisir une source...
                      </option>
                      <option value="CAMERA">📷 Prendre une photo</option>
                      <option value="GALLERY">🖼️ Galerie photos / Image</option>
                      <option value="FILE">📁 Importer un document / PDF</option>
                    </select>
                  </div>

                  <div className="flex flex-1 items-center justify-between gap-2 min-w-0">
                    {file ? (
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-100 border border-emerald-300 px-2.5 py-1 text-xs font-bold text-emerald-800 shadow-2xs">
                          <span>✓</span>
                          <span>1 fichier uploadé</span>
                        </span>
                        <span className="text-xs text-[#4b6485] font-medium truncate max-w-[150px]">
                          ({file.name})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleFileChange(null)}
                          className="text-xs text-rose-600 hover:text-rose-800 font-bold p-1 ml-1"
                          title="Supprimer le fichier"
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs font-medium text-[#64748b]">
                        Aucun fichier uploadé
                      </span>
                    )}
                  </div>
                </div>

                <p className="mt-1.5 text-[11px] text-[#64748b]">
                  Sélectionnez une option dans la liste déroulante pour prendre une photo ou ajouter un fichier (max 5 Mo).
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-line">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={closeJustifyModal}
                  disabled={isPending}
                >
                  Annuler
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? "Transmission en cours..." : "Transmettre le justificatif"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Déclarer une absence future */}
      {isDeclareOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsDeclareOpen(false);
          }}
          className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-4 backdrop-blur-xs animate-fade-in flex items-start sm:items-center justify-center text-left whitespace-normal font-sans"
        >
          <div className="relative my-auto w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-line bg-white p-6 shadow-2xl text-left whitespace-normal font-sans">
            <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#002b5b]">
                  Signaler une absence à venir
                </h3>
                <p className="text-xs text-[#4b6485]">
                  Prévenez le secrétariat et les enseignants à l'avance
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDeclareOpen(false)}
                className="rounded-lg p-1 text-[#4b6485] hover:bg-slate-100 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {errorMessage && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
                ⚠️ {errorMessage}
              </div>
            )}

            <form onSubmit={handleSubmitDeclareFuture} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#4b6485] mb-1.5">
                  Enfant concerné *
                </label>
                <select
                  value={declareStudentId}
                  onChange={(e) => setDeclareStudentId(e.target.value)}
                  className="w-full rounded-xl border border-line bg-[#f8fafc] px-3.5 py-2.5 text-sm font-semibold text-[#002b5b] focus:border-[#002b5b] focus:outline-hidden"
                  required
                >
                  {childrenList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.firstName} {c.lastName} ({c.className})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#4b6485] mb-1.5">
                  Date de l'absence prévue *
                </label>
                <input
                  type="date"
                  value={declareDate}
                  onChange={(e) => setDeclareDate(e.target.value)}
                  min={new Date().toISOString().slice(0, 10)}
                  className="w-full rounded-xl border border-line bg-[#f8fafc] px-3.5 py-2 text-sm font-semibold text-[#002b5b] focus:border-[#002b5b] focus:outline-hidden"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#4b6485] mb-1.5">
                  Motif prévisible *
                </label>
                <select
                  value={declareReason}
                  onChange={(e) => setDeclareReason(e.target.value)}
                  className="w-full rounded-xl border border-line bg-[#f8fafc] px-3.5 py-2.5 text-sm font-semibold text-[#002b5b] focus:border-[#002b5b] focus:outline-hidden"
                  required
                >
                  <option value="Rendez-vous médical planifié">🏥 Rendez-vous médical planifié</option>
                  <option value="Événement familial prévu">👨‍👩‍👧 Événement familial prévu</option>
                  <option value="Convocation officielle">🏛️ Convocation administrative / officielle</option>
                  <option value="Autre empêchement">Autre empêchement prévisible</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#4b6485] mb-1.5">
                  Commentaire / Précisions
                </label>
                <textarea
                  rows={3}
                  value={declareComment}
                  onChange={(e) => setDeclareComment(e.target.value)}
                  placeholder="Ex : Examen orthodontique à 14h, l'élève manquera le cours de l'après-midi."
                  className="w-full rounded-xl border border-line bg-[#f8fafc] p-3 text-xs text-[#002b5b] placeholder:text-[#94a3b8] focus:border-[#002b5b] focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-line">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setIsDeclareOpen(false)}
                  disabled={isPending}
                >
                  Annuler
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? "Enregistrement..." : "Confirmer le signalement"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
