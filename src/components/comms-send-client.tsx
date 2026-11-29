"use client";

import { useMemo, useState, useTransition } from "react";
import { Button, Card, Field, Input, Select } from "@/components/ui";
import { sendCampaignAction } from "@/app/actions/communication";

type ContactRow = {
  key: string;
  kind: "STUDENT" | "PARENT";
  label: string;
  studentName: string;
  studentId: string;
  parentId: string | null;
  classId: string | null;
  trackId: string | null;
  academicYearId: string | null;
  hasEmail: boolean;
  hasWhatsApp: boolean;
  optOut: boolean;
};

export function CommsSendClient({
  schoolId,
  contacts,
  templates,
  years,
  tracks,
  classes,
}: {
  schoolId: string;
  contacts: ContactRow[];
  templates: { id: string; name: string; subject: string | null; body: string }[];
  years: { id: string; name: string }[];
  tracks: { id: string; name: string }[];
  classes: { id: string; name: string; trackId: string | null }[];
}) {
  const [channel, setChannel] = useState("EMAIL");
  const [channelFilter, setChannelFilter] = useState("any");
  const [targetKinds, setTargetKinds] = useState("STUDENT,PARENT");
  const [academicYearId, setAcademicYearId] = useState("");
  const [trackId, setTrackId] = useState("");
  const [classId, setClassId] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmGroup, setConfirmGroup] = useState(false);
  const [preview, setPreview] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const filteredClasses = useMemo(() => {
    if (!trackId) return classes;
    return classes.filter((c) => c.trackId === trackId);
  }, [classes, trackId]);

  const filtered = useMemo(() => {
    return contacts.filter((c) => {
      if (targetKinds === "STUDENT" && c.kind !== "STUDENT") return false;
      if (targetKinds === "PARENT" && c.kind !== "PARENT") return false;
      if (channelFilter === "email" && !c.hasEmail) return false;
      if (channelFilter === "whatsapp" && !c.hasWhatsApp) return false;
      if (channelFilter === "both" && !(c.hasEmail && c.hasWhatsApp)) return false;
      if (c.optOut) return false;
      if (academicYearId && c.academicYearId !== academicYearId) return false;
      if (trackId && c.trackId !== trackId) return false;
      if (classId && c.classId !== classId) return false;
      return true;
    });
  }, [contacts, channelFilter, targetKinds, academicYearId, trackId, classId]);

  function applyTemplate(id: string) {
    setTemplateId(id);
    const t = templates.find((x) => x.id === id);
    if (t) {
      setSubject(t.subject || "");
      setBody(t.body);
    }
  }

  function toggle(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function selectAllFiltered() {
    setSelected(new Set(filtered.map((c) => c.key)));
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setResult(null);

    const ids = selected.size
      ? [...selected]
      : filtered.map((c) => c.key);

    if (!ids.length) {
      setResult("Sélectionnez au moins un destinataire.");
      return;
    }
    if (ids.length > 1 && !confirmGroup) {
      setResult("Cochez la confirmation pour un envoi groupé.");
      return;
    }

    const fd = new FormData(e.currentTarget);
    fd.set("confirm", "yes");
    fd.set("recipientIds", ids.join(","));
    fd.set("academicYearId", academicYearId);
    fd.set("trackId", trackId);
    fd.set("classId", classId);
    fd.set("channelFilter", channelFilter);
    fd.set("targetKinds", targetKinds);

    startTransition(async () => {
      const res = await sendCampaignAction(schoolId, fd);
      if (!res.ok) setResult(res.error || "Échec");
      else
        setResult(
          `Campagne ${res.campaignId} : ${res.queued} message(s) enfilé(s), ${res.skipped} ignoré(s). Consultez l'historique.`
        );
    });
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-6 xl:grid-cols-[1fr_1fr]">
      <Card className="space-y-3">
        <h2 className="text-lg font-semibold text-[#002b5b]">Destinataires</h2>
        <Field label="Année">
          <Select
            name="academicYearId"
            value={academicYearId}
            onChange={(e) => {
              setAcademicYearId(e.target.value);
              setSelected(new Set());
            }}
          >
            <option value="">Toutes</option>
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Filière">
          <Select
            name="trackId"
            value={trackId}
            onChange={(e) => {
              setTrackId(e.target.value);
              setClassId("");
              setSelected(new Set());
            }}
          >
            <option value="">Toutes</option>
            {tracks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Classe / groupe">
          <Select
            name="classId"
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setSelected(new Set());
            }}
          >
            <option value="">Toutes</option>
            {filteredClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Population">
          <Select
            name="targetKinds"
            value={targetKinds}
            onChange={(e) => {
              setTargetKinds(e.target.value);
              setSelected(new Set());
            }}
          >
            <option value="STUDENT,PARENT">Étudiants + parents</option>
            <option value="STUDENT">Étudiants seulement</option>
            <option value="PARENT">Parents seulement</option>
          </Select>
        </Field>
        <Field label="Canal disponible">
          <Select
            name="channelFilter"
            value={channelFilter}
            onChange={(e) => {
              setChannelFilter(e.target.value);
              setSelected(new Set());
            }}
          >
            <option value="any">Tous</option>
            <option value="email">Avec e-mail</option>
            <option value="whatsapp">Avec WhatsApp</option>
            <option value="both">Les deux</option>
          </Select>
        </Field>

        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={selectAllFiltered}>
            Tout sélectionner ({filtered.length})
          </Button>
          <Button type="button" variant="secondary" onClick={() => setSelected(new Set())}>
            Vider
          </Button>
        </div>

        <div className="max-h-72 overflow-auto rounded-xl border border-line">
          {filtered.length === 0 ? (
            <p className="p-3 text-sm text-[#4b6485]">
              Aucun contact pour ces filtres.
            </p>
          ) : (
            filtered.slice(0, 200).map((c) => (
              <label
                key={c.key}
                className="flex cursor-pointer items-start gap-2 border-b border-line px-3 py-2 text-sm last:border-0 hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  checked={selected.has(c.key)}
                  onChange={() => toggle(c.key)}
                  className="mt-1"
                />
                <span>
                  <span className="font-semibold text-[#002b5b]">{c.label}</span>
                  <span className="block text-xs text-[#4b6485]">
                    {c.kind === "PARENT" ? `Parent de ${c.studentName}` : "Étudiant"} ·{" "}
                    {c.hasEmail ? "e-mail" : "sans e-mail"} ·{" "}
                    {c.hasWhatsApp ? "WhatsApp" : "sans WA"}
                  </span>
                </span>
              </label>
            ))
          )}
          {filtered.length > 200 && (
            <p className="p-2 text-xs text-[#4b6485]">
              Affichage limité à 200 contacts — affinez les filtres.
            </p>
          )}
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold text-[#002b5b]">Message</h2>
        <Field label="Canal d'envoi">
          <Select
            name="channel"
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
          >
            <option value="EMAIL">E-mail</option>
            <option value="WHATSAPP">WhatsApp</option>
            <option value="IN_APP">In-app</option>
            <option value="MULTI">E-mail + WhatsApp</option>
          </Select>
        </Field>
        <Field label="Template">
          <Select
            name="templateId"
            value={templateId}
            onChange={(e) => applyTemplate(e.target.value)}
          >
            <option value="">Libre</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Objet">
          <Input
            name="subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Objet du message"
          />
        </Field>
        <Field label="Corps">
          <textarea
            name="body"
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={8}
            className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-[#002b5b]"
            placeholder="Variables: {{nom_etudiant}}, {{nom_parent}}, {{matiere}}, {{date}}, {{heure}}, {{taux_absence}}, {{nom_etablissement}}"
          />
        </Field>

        <label className="flex items-center gap-2 text-sm text-[#002b5b]">
          <input
            type="checkbox"
            checked={preview}
            onChange={(e) => setPreview(e.target.checked)}
          />
          Afficher l&apos;aperçu
        </label>

        {preview && (
          <div className="rounded-xl border border-dashed border-line bg-[#f8fbfd] p-3 text-sm">
            <div className="font-semibold">{subject || "(sans objet)"}</div>
            <pre className="mt-2 whitespace-pre-wrap text-xs text-[#4b6485]">{body}</pre>
            <p className="mt-2 text-xs text-[#4b6485]">
              Destinataires sélectionnés : {selected.size || filtered.length}
            </p>
          </div>
        )}

        <label className="flex items-center gap-2 text-sm font-semibold text-[#002b5b]">
          <input
            type="checkbox"
            checked={confirmGroup}
            onChange={(e) => setConfirmGroup(e.target.checked)}
          />
          Je confirme l&apos;envoi groupé
        </label>

        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Envoi en cours…" : "Mettre en file d'attente"}
        </Button>

        {result && (
          <p className="rounded-xl border border-line bg-[#f4f8fc] p-3 text-sm text-[#002b5b]">
            {result}
          </p>
        )}
      </Card>
    </form>
  );
}
