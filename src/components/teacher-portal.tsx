"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Badge, Button, EmptyState, Input, PageHeader, Select } from "@/components/ui";
import {
  getTeacherSession,
  saveTeacherSession,
  saveCourseContent,
  setCourseTarget,
  saveTeacherExam,
  deleteTeacherExam,
  saveTeacherHomework,
  deleteTeacherHomework,
  saveTeacherCourseMaterial,
  deleteTeacherCourseMaterial,
} from "@/app/actions/teacher";

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-line bg-surface p-6 shadow-sm ${className}`}>{children}</section>;
}

export type TeacherEvalItem = {
  id: string;
  title: string;
  type: string;
  date: string;
  startTime: string | null;
  durationMin: number;
  coefficient: number;
  room: string | null;
  instructions: string | null;
  topics: string | null;
};

export type TeacherHomeworkItem = {
  id: string;
  title: string;
  description: string | null;
  dueDate: string;
  fileUrl: string | null;
  fileName: string | null;
  submissionsCount: number;
};

export type TeacherMaterialItem = {
  id: string;
  title: string;
  chapter: string | null;
  description: string | null;
  fileUrl: string | null;
  fileName: string | null;
  createdAt: string;
};

type Content = { id: string; kind: string; title: string; body: string; url: string | null; date: string };
type Course = {
  id: string;
  classId: string;
  className: string;
  level: string | null;
  subjectId: string;
  subject: string;
  planned: number;
  contents: Content[];
  evaluations: TeacherEvalItem[];
  homeworks: TeacherHomeworkItem[];
  courseMaterials: TeacherMaterialItem[];
};
type Student = { id: string; firstName: string; lastName: string; classId: string; className: string; email: string | null; matricule: string | null };
type Entry = { id: string; classId: string; className: string; subjectId: string; subject: string; day: number; start: string; end: string; room: string };
type Lesson = { entryId: string; date: string };
type Year = { name: string; start: string; end: string } | null;
type Props = { schoolId: string; section: string; assignmentId?: string; today: string; teacherName: string; courses: Course[]; students: Student[]; entries: Entry[]; lessons: Lesson[]; year: Year };
const parse = (day: string) => new Date(`${day}T12:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const add = (day: string, amount: number) => { const d = parse(day); d.setUTCDate(d.getUTCDate() + amount); return iso(d); };
const format = (day: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" }) => parse(day).toLocaleDateString("fr-FR", { ...options, timeZone: "UTC" });
const weekStart = (day: string) => add(day, -((parse(day).getUTCDay() + 6) % 7));
const minutes = (time: string) => Number(time.slice(0,2)) * 60 + Number(time.slice(3,5));
const tabs = [
  { id: "overview", label: "Vue d’ensemble" },
  { id: "lecture", label: "Séances" },
  { id: "exam", label: "Examens" },
  { id: "announcement", label: "Annonces" },
  { id: "resource", label: "Cours & Ressources" },
  { id: "assignment", label: "Devoirs" },
];

function occurrences(entries: Entry[], start: string, end: string) {
  const result: { entry: Entry; date: string }[] = [];
  if (start > end) return result;
  for (let day = start, guard = 0; day <= end && guard < 370; day = add(day, 1), guard++) {
    for (const entry of entries) if (entry.day === parse(day).getUTCDay()) result.push({ entry, date: day });
  }
  return result.sort((a,b) => `${a.date}${a.entry.start}`.localeCompare(`${b.date}${b.entry.start}`));
}

export function TeacherPortal(props: Props) {
  const { schoolId, section, courses, students, entries, lessons, today, year } = props;
  const base = `/s/${schoolId}/teacher`;
  const [selected, setSelected] = useState<{ entry: Entry; date: string } | null>(null);
  const course = courses.find(c => c.id === props.assignmentId);
  const completed = (c: Course) => lessons.filter(l => l.date <= today && entries.some(e => e.id === l.entryId && e.classId === c.classId && e.subjectId === c.subjectId)).length;
  const totalPast = year ? occurrences(entries, year.start, add(today, -1) < year.end ? add(today, -1) : year.end) : [];
  const pastKeys = new Set(totalPast.map(o => `${o.entry.id}:${o.date}`));
  const donePast = lessons.filter(l => pastKeys.has(`${l.entryId}:${l.date}`)).length;
  const rate = totalPast.length ? Math.round(donePast / totalPast.length * 100) : null;
  const next = year ? occurrences(entries, today > year.start ? today : year.start, year.end < add(today, 13) ? year.end : add(today,13)).slice(0,5) : [];
  const uniqueStudents = [...new Map(students.map(s => [s.id, s])).values()];
  return <div className="mx-auto max-w-7xl space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4 text-xs text-[#4b6485]">
      <span className="font-semibold uppercase tracking-wider text-[#002b5b]">Espace Professeur</span>
      <span>{year?.name || "Aucune année courante"} · {format(today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span>
    </div>
    {section === "dashboard" && <>
      <header className="flex flex-col gap-4 rounded-xl bg-gradient-to-r from-[#002b5b] to-[#1a4a82] p-6 text-white shadow-md border border-[#002b5b]/20 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#8fe3cf]">
            Une nouvelle journée, de nouvelles perspectives
          </p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl text-white">
            Bonjour, {props.teacherName.split(" ")[0]}
          </h1>
          <p className="text-sm font-medium text-[#d7e6fb]">
            Le plaisir de transmettre commence ici.
          </p>
          <div className="pt-2">
            <Link
              className="inline-flex items-center gap-2 rounded-lg bg-[#8fe3cf] px-4 py-2 text-xs font-bold text-[#002b5b] shadow-xs hover:bg-[#7ed1be] transition"
              href={`${base}/calendar`}
            >
              Consulter mon calendrier <span aria-hidden="true">&rarr;</span>
            </Link>
          </div>
        </div>
        <div className="hidden sm:block shrink-0">
          <Image
            src="/school-courtyard.svg"
            alt=""
            width={240}
            height={140}
            className="rounded-lg object-contain opacity-90"
          />
        </div>
      </header>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Étudiants enseignés" value={String(uniqueStudents.length)} note="Étudiants uniques, tous groupes confondus" accent="border-l-[#002b5b]" />
        <Stat label="Votre taux de présence" value={rate === null ? "—" : `${rate} %`} note={`${donePast} séances confirmées / ${totalPast.length} séances passées`} accent="border-l-[#8fe3cf]" />
        <Stat label="Mes groupes" value={String(new Set(courses.map(c => c.classId)).size)} note={`${courses.length} modules enseignés`} accent="border-l-[#002b5b]" />
        <Stat label="Séances réalisées" value={String(lessons.filter(l => l.date <= today).length)} note="Confirmées par la prise de présence" accent="border-l-emerald-500" />
      </div>
      <p className="text-xs text-[#4b6485]">Votre présence est calculée sur les séances planifiées avant aujourd’hui, depuis le début de l’année scolaire. Une séance est confirmée lorsque vous enregistrez l’appel.</p>
      <div className="grid gap-6 xl:grid-cols-[1.25fr_1fr]">
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#002b5b]">Prochaines séances</h2>
            <Link className="text-xs font-semibold text-[#002b5b] hover:underline" href={`${base}/calendar`}>Tout voir &rarr;</Link>
          </div>
          {next.length ? (
            <div className="space-y-2.5">
              {next.map(({ entry, date }) => (
                <button
                  key={`${entry.id}${date}`}
                  onClick={() => setSelected({ entry, date })}
                  className="flex w-full items-center justify-between rounded-xl border border-line bg-[#f8fafc] p-3 text-left transition hover:border-[#8fe3cf] hover:bg-white"
                >
                  <div className="flex items-center gap-3">
                    <span className="rounded-lg bg-[#e5f8f3] border border-[#8fe3cf]/40 px-2.5 py-1 text-xs font-bold text-[#002b5b]">
                      {format(date, { day: "2-digit", month: "short" })}
                    </span>
                    <div>
                      <strong className="block text-sm font-semibold text-[#002b5b]">{entry.subject}</strong>
                      <span className="text-xs text-[#4b6485]">{entry.className} · {entry.room}</span>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[#002b5b]">{entry.start}–{entry.end}</span>
                </button>
              ))}
            </div>
          ) : (
            <EmptyState message="Aucune séance prévue dans les deux prochaines semaines." />
          )}
        </Card>
        <Card>
          <h2 className="mb-4 text-base font-bold text-[#002b5b]">Avancement des cours</h2>
          <div className="space-y-5">
            {courses.slice(0, 5).map(c => (
              <Link className="block group" key={c.id} href={`${base}/courses/${c.id}`}>
                <div className="mb-1.5 flex justify-between gap-3 text-sm">
                  <span className="font-semibold text-[#002b5b] group-hover:underline">
                    {c.subject} <span className="font-normal text-[#4b6485]">· {c.className}</span>
                  </span>
                  <span className="text-xs font-bold text-[#002b5b]">{completed(c)}/{c.planned}</span>
                </div>
                <Progress done={completed(c)} total={c.planned} />
              </Link>
            ))}
            {!courses.length && <EmptyState message="Aucun cours ne vous a encore été affecté." />}
          </div>
        </Card>
      </div>
    </>}
    {section === "calendar" && <><PageHeader title="Mon calendrier" description="Sélectionnez une séance pour consulter la classe et faire l’appel." /><Calendar entries={entries} lessons={lessons} today={today} year={year} onSelect={(entry,date) => setSelected({entry,date})}/></>}
    {section === "courses" && !course && <>
      <PageHeader title="Mes cours" description="Groupes et modules de l’année scolaire." />
      <div className="rounded-xl border border-line bg-surface overflow-hidden shadow-sm">
        <div className="hidden sm:grid grid-cols-[2fr_1fr_1fr_auto] gap-4 border-b border-line bg-brand-soft/60 px-5 py-3 text-xs font-semibold text-[#002b5b] uppercase tracking-wider">
          <span>Classe et matière</span><span>Effectif</span><span>Progression</span><span></span>
        </div>
        <div className="divide-y divide-line">
          {courses.map(c => (
            <Link
              className="flex flex-col sm:grid sm:grid-cols-[2fr_1fr_1fr_auto] gap-3 sm:gap-4 sm:items-center px-5 py-4 text-sm hover:bg-slate-50/60 transition"
              key={c.id}
              href={`${base}/courses/${c.id}`}
            >
              <div>
                <h3 className="font-bold text-[#002b5b] text-base">{c.className}</h3>
                <p className="text-xs text-[#4b6485]">{c.subject}{c.level ? ` · ${c.level}` : ""}</p>
              </div>
              <span className="text-xs font-medium text-[#4b6485]">
                {students.filter(s => s.classId === c.classId).length} étudiants
              </span>
              <div>
                <Progress done={completed(c)} total={c.planned} />
                <p className="mt-1 text-[11px] text-[#4b6485]">{completed(c)} / {c.planned} séances</p>
              </div>
              <span className="text-xs font-bold text-[#002b5b] hover:underline">Consulter &rarr;</span>
            </Link>
          ))}
        </div>
      </div>
      {!courses.length && <EmptyState message="Aucun cours affecté. Contactez votre administration." />}
    </>}
    {section === "courses" && course && <CourseDetail key={course.id} course={course} students={students.filter(s => s.classId === course.classId)} entries={entries.filter(e => e.classId === course.classId && e.subjectId === course.subjectId)} lessons={lessons} done={completed(course)} schoolId={schoolId} base={base} onSelect={(entry,date) => setSelected({entry,date})}/>}
    {section === "students" && <><PageHeader title="Mes étudiants" description={`${uniqueStudents.length} étudiants dans l’ensemble de vos groupes de l’année courante.`}/><StudentList students={uniqueStudents}/></>}
    {selected && <SessionDialog key={`${selected.entry.id}${selected.date}`} schoolId={schoolId} entry={selected.entry} date={selected.date} today={today} students={students.filter(s => s.classId === selected.entry.classId)} onClose={() => setSelected(null)}/>}
  </div>;
}

function Stat({ label, value, note, accent = "border-l-[#002b5b]" }: { label: string; value: string; note: string; accent?: string }) {
  return (
    <div className={`rounded-xl border border-line bg-surface p-5 shadow-xs border-l-4 ${accent}`}>
      <p className="text-xs font-semibold uppercase tracking-wider text-[#4b6485]">{label}</p>
      <p className="my-2 text-3xl font-extrabold text-[#002b5b]">{value}</p>
      <p className="text-xs text-[#4b6485]">{note}</p>
    </div>
  );
}

function Progress({ done, total }: { done: number; total: number }) {
  return (
    <div role="progressbar" aria-label="Avancement du cours" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(done, total)} className="h-2 overflow-hidden rounded-full bg-[#e5f8f3]">
      <div className="h-full rounded-full bg-[#8fe3cf]" style={{ width: `${Math.min(100, (done / total) * 100)}%` }} />
    </div>
  );
}

function Calendar({ entries, lessons, today, year, onSelect }: { entries: Entry[]; lessons: Lesson[]; today: string; year: Year; onSelect: (e: Entry, d: string) => void }) {
  const [view, setView] = useState("week");
  const [cursor, setCursor] = useState(today);
  const move = (direction: number) => {
    if (view === "month") { const d = parse(cursor); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + direction); setCursor(iso(d)); }
    else setCursor(add(cursor, direction * (view === "day" ? 1 : 7)));
  };
  const first = view === "month" ? weekStart(`${cursor.slice(0, 7)}-01`) : view === "day" ? cursor : weekStart(cursor);
  const days = Array.from({ length: view === "month" ? 42 : view === "day" ? 1 : 7 }, (_, i) => add(first, i));
  const inYear = (d: string) => !!year && d >= year.start && d <= year.end;
  const outsideYear = !year || days[days.length - 1] < year.start || days[0] > year.end;
  const times = [...new Set(entries.map(e => e.start))].sort();
  const eventButton = (e: Entry, d: string) => {
    const locked = lessons.some(l => l.entryId === e.id && l.date === d);
    return (
      <button
        key={e.id}
        onClick={() => onSelect(e, d)}
        className="mb-2 block w-full rounded-xl border border-line border-l-4 border-l-[#002b5b] bg-white p-2.5 text-left text-xs text-[#002b5b] shadow-xs transition hover:bg-[#f4f8fc] hover:border-l-[#8fe3cf]"
      >
        <span className="block font-bold">{e.start}–{e.end}</span>
        <span className="mt-1 block font-semibold">{e.subject}</span>
        <span className="block text-[#4b6485]">{e.className}</span>
        {view !== "month" && <span className="mt-0.5 block text-[11px] text-[#64748b]">{e.room}</span>}
        <span className={`mt-2 block font-semibold text-[11px] ${locked ? "text-emerald-700" : "text-[#002b5b]"}`}>
          {locked ? " Appel validé · Consulter" : "Ouvrir l’appel →"}
        </span>
      </button>
    );
  };
  return <Card>
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button aria-label="Période précédente" variant="secondary" onClick={() => move(-1)}>‹</Button>
        <Button variant="secondary" onClick={() => setCursor(today)}>Aujourd’hui</Button>
        <Button aria-label="Période suivante" variant="secondary" onClick={() => move(1)}>›</Button>
        <h2 className="ml-2 font-bold text-[#002b5b] capitalize">{format(cursor, { month: "long", year: "numeric", ...(view === "day" ? { day: "numeric" } : {}) })}</h2>
      </div>
      <div className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-[#f4f8fc] p-1">
        {[["month", "Mois"], ["week", "Semaine"], ["day", "Jour"], ["agenda", "Agenda"]].map(([id, label]) => (
          <button key={id} aria-pressed={view === id} onClick={() => setView(id)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${view === id ? "bg-white text-[#002b5b] shadow-xs" : "text-[#4b6485] hover:text-[#002b5b]"}`}>{label}</button>
        ))}
      </div>
    </div>
    {outsideYear && <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><p>{year ? `Cette période est hors de l’année active ${year.name}.` : "Aucune année scolaire active. Contactez l’administration."}</p>{year && <Button variant="secondary" onClick={() => setCursor(year.start)}>Voir l’année active</Button>}</div>}
    <div className="overflow-x-auto">
      {view === "month" || view === "agenda" ? <div className="grid min-w-[980px] grid-cols-7">
        {days.slice(0, 7).map(d => <div key={d} className="border border-line bg-[#f8fafc] p-3 text-center text-xs font-semibold text-[#4b6485] uppercase tracking-wider capitalize">{format(d, { weekday: "long", ...(view === "agenda" ? { day: "numeric", month: "short" } : {}) })}</div>)}
        {days.map(d => <div key={d} className={`min-h-40 border border-line p-2 ${d === today ? "bg-[#e5f8f3]/30 ring-1 ring-[#8fe3cf]" : "bg-white"}`}>
          {view === "month" && <p className="mb-3 text-xs font-bold text-[#002b5b]">{format(d, { day: "numeric", month: "short" })}</p>}
          {inYear(d) && entries.filter(e => e.day === parse(d).getUTCDay()).map(e => eventButton(e, d))}
          {view === "agenda" && (!inYear(d) || !entries.some(e => e.day === parse(d).getUTCDay())) && <p className="text-xs text-[#64748b]">Aucune séance</p>}
        </div>)}
      </div> : <table className={`w-full table-fixed border-collapse ${view === "week" ? "min-w-[1040px]" : "min-w-[320px]"}`}>
        <thead><tr><th className="w-20 border border-line bg-[#f8fafc] p-3 text-xs font-semibold text-[#4b6485] uppercase tracking-wider">Horaire</th>{days.map(d => <th key={d} className={`border border-line p-3 text-xs font-semibold uppercase tracking-wider capitalize ${d === today ? "bg-[#e5f8f3] text-[#002b5b]" : "bg-[#f8fafc] text-[#4b6485]"}`}>{format(d, { weekday: "long", day: "numeric", month: "short" })}</th>)}</tr></thead>
        <tbody>{times.map(time => <tr key={time}><th className="border border-line p-2 align-top text-xs text-[#4b6485]">{time}</th>{days.map(d => <td key={d} className={`h-28 border border-line p-2 align-top ${d === today ? "bg-[#e5f8f3]/20" : "bg-white"}`}>{inYear(d) && entries.filter(e => e.start === time && e.day === parse(d).getUTCDay()).map(e => eventButton(e, d))}</td>)}</tr>)}</tbody>
      </table>}
    </div>
    {!entries.length && <EmptyState message="Aucune séance affectée à ce professeur." />}
    <p className="mt-4 text-xs text-[#4b6485]">Jours en colonnes · Cliquez sur une séance pour ouvrir l’appel. Validation disponible après 15 minutes de cours, puis verrouillage définitif.</p>
  </Card>;
}

function SessionDialog({ schoolId, entry, date, students, onClose }: { schoolId: string; entry: Entry; date: string; today: string; students: Student[]; onClose: () => void }) {
  const router = useRouter();
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [locked, setLocked] = useState(false);
  const [pending, startTransition] = useTransition();
  const [loading, setLoading] = useState(true);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [opensAt, setOpensAt] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    getTeacherSession(schoolId, entry.id, date).then(data => {
      if (!active) return;
      setStatuses(Object.fromEntries(data.records.map(r => [r.studentId, r.status])));
      setLocked(data.locked); setOpensAt(data.opensAt); setRemaining(data.remainingMs);
      const deadline = Date.now() + data.remainingMs;
      timer = setInterval(() => setRemaining(Math.max(0, deadline - Date.now())), 1000);
    }).catch(() => { if (active) setError("Impossible de charger l’appel. Fermez puis réessayez."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; clearInterval(timer); previous?.focus(); };
  }, [schoolId, entry.id, date]);
  const waiting = remaining === null || remaining > 0;
  const disabled = loading || pending || locked || waiting || !!error;
  const markAll = (status: string) => setStatuses(Object.fromEntries(students.map(s => [s.id, status])));
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#002b5b]/60 p-3 backdrop-blur-xs" onClick={e => { if (e.target === e.currentTarget && !pending) onClose(); }} onKeyDown={e => {
    if (e.key === "Escape" && !pending) onClose();
    if (e.key === "Tab") {
      const nodes = dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled), [tabindex="0"]');
      if (nodes?.length) { const first = nodes[0], last = nodes[nodes.length - 1]; if (e.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
    }
  }}><div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="session-title" className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-line bg-white p-6 shadow-2xl">
    <div className="mb-5 flex justify-between gap-3">
      <div>
        <Badge tone="success">{entry.className}</Badge>
        <h2 id="session-title" className="mt-3 text-2xl font-bold text-[#002b5b]">{entry.subject}</h2>
        <p className="mt-1 text-sm text-[#4b6485]">{format(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · {entry.start}–{entry.end} · {entry.room}</p>
      </div>
      <Button variant="ghost" aria-label="Fermer" disabled={pending} onClick={onClose}>
        <svg className="w-5 h-5 stroke-current fill-none" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </Button>
    </div>
    <p className="mb-4 text-sm text-[#4b6485]">{students.length} étudiants · Modifiez chaque statut avant de valider définitivement l’appel.</p>
    {locked && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800"> Appel validé et verrouillé. Aucune modification possible.</p>}
    {!loading && waiting && !locked && <p role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">L’appel sera disponible le {format(date)} à {opensAt}, après les 15 premières minutes du cours (heure du Maroc).</p>}
    {error && <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-[#f4f8fc] p-3.5">
      <Select aria-label="Marquer toute la classe" className="max-w-64" disabled={disabled} value="" onChange={e => markAll(e.target.value)}>
        <option value="" disabled>Marquer toute la classe…</option><option value="PRESENT">Tous présents</option><option value="ABSENT">Tous absents</option>
      </Select>
      <span className="text-xs font-semibold text-[#4b6485]">{students.filter(s => (statuses[s.id] || "PRESENT") === "PRESENT").length} présents · {students.filter(s => statuses[s.id] === "ABSENT").length} absents</span>
    </div>
    <div className="divide-y divide-line">{students.map(s => <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-sm font-bold text-[#002b5b]">{s.lastName} {s.firstName}</p><p className="text-xs text-[#4b6485]">{s.matricule || "Sans matricule"}</p></div><Select aria-label={`Présence de ${s.firstName} ${s.lastName}`} className="max-w-44" disabled={disabled} value={statuses[s.id] || "PRESENT"} onChange={e => setStatuses({ ...statuses, [s.id]: e.target.value })}><option value="PRESENT">Présent</option><option value="ABSENT">Absent</option><option value="LATE">En retard</option><option value="EXCUSED">Excusé</option></Select></div>)}</div>
    {!students.length && <EmptyState message="Aucun étudiant inscrit dans ce groupe pour l’année courante." />}
    {!locked && <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-xs text-amber-800">Vérifiez les statuts : la validation est définitive et verrouille cet appel.</p>}
    <div className="sticky bottom-0 mt-5 flex justify-end gap-2 border-t border-line bg-white pt-4"><Button variant="secondary" disabled={pending} onClick={onClose}>Fermer</Button><Button disabled={disabled || !students.length} onClick={() => startTransition(async () => {
      const result = await saveTeacherSession(schoolId, entry.id, date, students.map(s => ({ studentId: s.id, status: statuses[s.id] || "PRESENT" })));
      if (result.error) setError(result.error); else { setLocked(true); router.refresh(); }
    })}>{pending || loading ? "Chargement…" : locked ? "Appel verrouillé" : "Valider définitivement l’appel"}</Button></div>
  </div></div>;
}

function StudentList({ students }: { students: Student[] }) {
  const [search, setSearch] = useState("");
  const [classId, setClassId] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const classes = [...new Map(students.map(s => [s.classId, s.className])).entries()];
  const filtered = students.filter(s =>
    (!classId || s.classId === classId) &&
    `${s.firstName} ${s.lastName} ${s.matricule || ""} ${s.email || ""}`.toLocaleLowerCase("fr").includes(search.toLocaleLowerCase("fr"))
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const offset = (currentPage - 1) * pageSize;
  const visible = filtered.slice(offset, offset + pageSize);

  return <Card>
    <div className="mb-5 flex flex-wrap gap-3">
      <Input aria-label="Rechercher un étudiant" className="max-w-sm" placeholder="Rechercher un nom, matricule, email…" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
      <Select aria-label="Filtrer par groupe" className="max-w-xs" value={classId} onChange={e => { setClassId(e.target.value); setPage(1); }}>
        <option value="">Tous les groupes</option>
        {classes.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </Select>
      <span className="self-center text-xs font-semibold text-[#4b6485]">{filtered.length} résultat(s)</span>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="bg-[#f8fafc] text-[#4b6485] border-b border-line">
          <tr>{["Étudiant", "Matricule", "Groupe", "Email"].map(t => <th className="px-4 py-3 font-semibold text-xs uppercase tracking-wider" key={t}>{t}</th>)}</tr>
        </thead>
        <tbody>{visible.map(s => <tr className="border-b border-line hover:bg-slate-50/60 transition" key={s.id}>
          <td className="px-4 py-3.5 font-bold text-[#002b5b]">{s.lastName} {s.firstName}</td>
          <td className="px-4 py-3.5 text-xs text-[#4b6485]">{s.matricule || "—"}</td>
          <td className="px-4 py-3.5"><Badge tone="info">{s.className}</Badge></td>
          <td className="px-4 py-3.5">{s.email ? <a href={`mailto:${s.email}`} className="text-[#002b5b] hover:underline font-medium text-xs">{s.email}</a> : "—"}</td>
        </tr>)}</tbody>
      </table>
    </div>
    {!filtered.length && <EmptyState message="Aucun étudiant ne correspond à votre recherche." />}
    <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
      <label className="flex items-center gap-2 text-xs font-semibold text-[#4b6485]">
        Afficher
        <Select aria-label="Étudiants par page" className="w-24" value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}>
          {[10, 20, 50, 100].map(size => <option key={size} value={size}>{size}</option>)}
        </Select>
        par page
      </label>
      <p aria-live="polite" className="text-xs text-[#4b6485]">{filtered.length ? offset + 1 : 0}–{Math.min(offset + pageSize, filtered.length)} sur {filtered.length} étudiants</p>
      <nav aria-label="Pagination des étudiants" className="flex items-center gap-2">
        <Button variant="secondary" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Précédent</Button>
        <span className="px-2 text-xs font-semibold text-[#002b5b]">Page {currentPage} sur {pageCount}</span>
        <Button variant="secondary" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Suivant</Button>
      </nav>
    </div>
  </Card>;
}

const EVAL_TYPE_LABELS: Record<string, string> = {
  CONTROLE: "Contrôle continu",
  INTERROGATION: "Test oral / Pop Quiz",
  DEVOIR_SUR_TABLE: "Devoir sur table / Examen",
  EXAMEN_BLANC: "Examen blanc",
  TP: "Travaux Pratiques / TP noté",
  DEVOIR_COMMUN: "Devoir commun",
};

function getEvalCountdown(dateStr: string) {
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(dateStr);
  const targetMidnight = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const diffDays = Math.round((targetMidnight.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { label: "Passé", color: "bg-slate-100 text-slate-500 font-medium" };
  if (diffDays === 0) return { label: "Aujourd'hui !", color: "bg-red-500 text-white font-black animate-pulse" };
  if (diffDays === 1) return { label: "Demain !", color: "bg-amber-500 text-white font-bold" };
  if (diffDays === 2) return { label: "Dans 2 jours", color: "bg-blue-600 text-white font-bold" };
  return { label: `Dans ${diffDays} jours`, color: "bg-[#e8f1fc] text-[#002b5b] font-bold" };
}

function formatDayParts(dateStr: string) {
  const d = new Date(dateStr);
  const dayName = d.toLocaleDateString("fr-FR", { weekday: "short", timeZone: "UTC" }).toUpperCase();
  const dayNum = d.getUTCDate();
  const monthName = d.toLocaleDateString("fr-FR", { month: "short", timeZone: "UTC" }).toUpperCase();
  return { dayName, dayNum, monthName };
}

function CourseDetail({ course, students, entries, lessons, done, schoolId, base, onSelect }: { course: Course; students: Student[]; entries: Entry[]; lessons: Lesson[]; done: number; schoolId: string; base: string; onSelect: (e: Entry, d: string) => void }) {
  const [tab, setTab] = useState("overview");
  const [adding, setAdding] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const router = useRouter();
  const hours = entries.length ? Math.round(course.planned * entries.reduce((sum, e) => sum + (minutes(e.end) - minutes(e.start)) / 60, 0) / entries.length * 10) / 10 : null;
  const announcements = course.contents.filter(c => c.kind === "announcement");

  return <>
    <Link className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#002b5b] hover:underline mb-2" href={`${base}/courses`}>
      ← Tous mes cours
    </Link>
    <div className="my-4 rounded-xl bg-gradient-to-r from-[#002b5b] to-[#1a4a82] p-6 text-white shadow-md border border-[#002b5b]/20">
      <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#8fe3cf]">{course.level || "Enseignement"}</p>
      <h1 className="text-3xl font-extrabold tracking-tight">{course.className}</h1>
      <p className="mt-1 text-lg text-slate-200">{course.subject}</p>
      <div className="my-4 flex flex-wrap gap-2">
        {[
          `${students.length} étudiants`,
          hours === null ? "Volume horaire à planifier" : `${hours} h prévues`,
          `${done} séances réalisées`,
          `${(course.evaluations || []).length} examens`,
          `${(course.homeworks || []).length} devoirs`,
        ].map(text => (
          <span key={text} className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white">{text}</span>
        ))}
      </div>
      <div className="mb-2 flex justify-between text-xs font-medium text-slate-200">
        <span>Avancement du module</span>
        <span>{done}/{course.planned} séances · {Math.min(100, Math.round((done / course.planned) * 100))}%</span>
      </div>
      <Progress done={done} total={course.planned} />
    </div>

    <div role="tablist" aria-label="Contenu du cours" className="flex gap-1 overflow-x-auto border-b border-line mb-6">
      {tabs.map(t => (
        <button
          role="tab"
          aria-selected={tab === t.id}
          aria-controls="course-panel"
          id={`tab-${t.id}`}
          key={t.id}
          onClick={() => { setTab(t.id); setAdding(false); setError(""); }}
          className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm transition ${tab === t.id ? "border-[#002b5b] font-bold text-[#002b5b]" : "border-transparent text-[#4b6485] hover:text-[#002b5b]"}`}
        >
          {t.label}
        </button>
      ))}
    </div>

    <div role="tabpanel" id="course-panel" aria-labelledby={`tab-${tab}`}>
      {tab === "exam" && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <p className="text-sm text-[#4b6485]">Saisissez les résultats de ce groupe, étudiant par étudiant.</p>
          <Link className="inline-flex items-center gap-2 rounded-xl bg-[#002b5b] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#1a4a82] transition" href={`${base}/marks?assignmentId=${course.id}`}>
            Saisir les notes du groupe →
          </Link>
        </div>
      )}

      {tab === "overview" ? (
        <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
          <Card>
            <h2 className="mb-4 text-lg font-bold text-[#002b5b]">À propos du module</h2>
            <p className="text-sm leading-relaxed text-[#4b6485]">
              {course.subject} pour le groupe {course.className}. Retrouvez les supports de cours, les évaluations et les annonces dans les onglets du module. La progression se met à jour après chaque appel enregistré.
            </p>
            <h3 className="mb-3 mt-6 font-bold text-[#002b5b]">Séances hebdomadaires</h3>
            {entries.map(e => (
              <p className="mb-2 rounded-xl border border-line bg-[#f4f8fc] p-3 text-sm text-[#002b5b]" key={e.id}>
                {["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"][e.day]} · {e.start}–{e.end} · {e.room}
              </p>
            ))}
            {!entries.length && <p className="text-sm text-[#4b6485]">Aucune séance planifiée.</p>}
          </Card>
          <Card>
            <h2 className="mb-4 text-lg font-bold text-[#002b5b]">Objectif du module</h2>
            <form action={form => startTransition(async () => {
              try {
                await setCourseTarget(schoolId, course.id, form);
                router.refresh();
                setError("");
              } catch {
                setError("Impossible de modifier l’objectif.");
              }
            })}>
              <label className="mb-2 block text-sm font-semibold text-[#002b5b]" htmlFor="planned">Nombre total de séances</label>
              <Input id="planned" name="plannedSessions" type="number" min={1} max={1000} required defaultValue={course.planned} />
              <p className="my-3 text-xs text-[#4b6485]">24 séances par défaut. Ajustez ce total au module ou au semestre. Le volume horaire est estimé à partir des créneaux hebdomadaires.</p>
              <Button disabled={pending}>Enregistrer l’objectif</Button>
            </form>
          </Card>
          <div className="xl:col-span-2">
            <h2 className="mb-4 text-lg font-bold text-[#002b5b]">Étudiants du groupe</h2>
            <StudentList students={students} />
          </div>
        </div>
      ) : (
        <Card>
          <div className="mb-5 flex justify-between gap-3">
            <h2 className="text-lg font-bold text-[#002b5b]">{tabs.find(t => t.id === tab)?.label}</h2>
            <Button variant="secondary" onClick={() => { setAdding(!adding); setError(""); }}>
              {adding ? "Annuler" : "+ Ajouter"}
            </Button>
          </div>

          {/* Formulaire EXAMENS */}
          {adding && tab === "exam" && (
            <form
              className="mb-6 space-y-3 rounded-xl border border-line bg-[#f4f8fc] p-4"
              action={form => startTransition(async () => {
                try {
                  await saveTeacherExam(schoolId, course.id, form);
                  setAdding(false);
                  setError("");
                  router.refresh();
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Enregistrement impossible.");
                }
              })}
            >
              <label className="block text-sm font-semibold text-[#002b5b]">
                Titre
                <Input name="title" required maxLength={180} placeholder="ex: Unit 2 Oral Assessment: Daily Routine & Free-Time Activities" />
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="block text-sm font-semibold text-[#002b5b]">
                  Date
                  <Input name="date" type="date" required />
                </label>
                <label className="block text-sm font-semibold text-[#002b5b]">
                  Heure
                  <Input name="startTime" type="time" defaultValue="11:15" />
                </label>
                <label className="block text-sm font-semibold text-[#002b5b]">
                  Durée (min)
                  <Input name="durationMin" type="number" defaultValue="50" min="10" max="360" required />
                </label>
                <label className="block text-sm font-semibold text-[#002b5b]">
                  Coefficient
                  <Input name="coefficient" type="number" step="0.25" defaultValue="1.5" min="0.25" max="20" required />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-sm font-semibold text-[#002b5b]">
                  Type d&apos;évaluation
                  <Select name="type" defaultValue="CONTROLE">
                    <option value="CONTROLE">Contrôle continu</option>
                    <option value="INTERROGATION">Test oral / Pop Quiz / Interrogation</option>
                    <option value="DEVOIR_SUR_TABLE">Devoir sur table / Examen</option>
                    <option value="EXAMEN_BLANC">Examen blanc</option>
                    <option value="TP">Travaux Pratiques / TP noté</option>
                    <option value="DEVOIR_COMMUN">Devoir commun</option>
                  </Select>
                </label>
                <label className="block text-sm font-semibold text-[#002b5b]">
                  Salle
                  <Input name="room" placeholder="ex: 105 ou Salle 102" />
                </label>
              </div>

              <label className="block text-sm font-semibold text-[#002b5b]">
                Notions & chapitres à réviser (Topics to revise)
                <textarea
                  name="topics"
                  rows={3}
                  maxLength={2000}
                  placeholder="ex: Unit 2: Present Simple vs Present Continuous, adverbs of frequency (always, often, sometimes, never), daily routine and hobbies vocabulary."
                  className="mt-1 w-full rounded-xl border border-line bg-white p-3 text-sm outline-none focus:border-accent"
                />
              </label>

              <label className="block text-sm font-semibold text-[#002b5b]">
                Consignes & matériel autorisé (Instructions & materials)
                <textarea
                  name="instructions"
                  rows={3}
                  maxLength={2000}
                  placeholder="ex: Individual 2-minute oral presentation without notes. Clear pronunciation and continuous speech required. Be on time."
                  className="mt-1 w-full rounded-xl border border-line bg-white p-3 text-sm outline-none focus:border-accent"
                />
              </label>

              <Button disabled={pending}>{pending ? "Enregistrement…" : "Publier dans le cours"}</Button>
            </form>
          )}

          {/* Formulaire DEVOIRS */}
          {adding && tab === "assignment" && (
            <form
              className="mb-6 space-y-3 rounded-xl border border-line bg-[#f4f8fc] p-4"
              action={form => startTransition(async () => {
                try {
                  await saveTeacherHomework(schoolId, course.id, form);
                  setAdding(false);
                  setError("");
                  router.refresh();
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Enregistrement impossible.");
                }
              })}
            >
              <label className="block text-sm font-semibold text-[#002b5b]">
                Titre
                <Input name="title" required maxLength={180} placeholder="ex: Exercices d'application - Chapitre 2" />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-sm font-semibold text-[#002b5b]">
                  Date limite de rendu
                  <Input name="dueDate" type="date" required />
                </label>
                <label className="block text-sm font-semibold text-[#002b5b]">
                  Heure limite
                  <Input name="dueTime" type="time" defaultValue="23:59" />
                </label>
              </div>

              <label className="block text-sm font-semibold text-[#002b5b]">
                Contenu
                <textarea
                  name="description"
                  required
                  rows={4}
                  maxLength={10000}
                  placeholder="ex: Compléter les exercices 3 et 4 page 45 du cahier d'activités..."
                  className="mt-1 w-full rounded-xl border border-line bg-white p-3 text-sm outline-none focus:border-accent"
                />
              </label>

              <label className="block text-sm font-semibold text-[#002b5b]">
                Lien du support (facultatif)
                <Input name="fileUrl" type="url" placeholder="https://…" />
              </label>

              <Button disabled={pending}>{pending ? "Enregistrement…" : "Publier dans le cours"}</Button>
            </form>
          )}

          {/* Formulaire RESSOURCES */}
          {adding && tab === "resource" && (
            <form
              className="mb-6 space-y-3 rounded-xl border border-line bg-[#f4f8fc] p-4"
              action={form => startTransition(async () => {
                try {
                  await saveTeacherCourseMaterial(schoolId, course.id, form);
                  setAdding(false);
                  setError("");
                  router.refresh();
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Enregistrement impossible.");
                }
              })}
            >
              <label className="block text-sm font-semibold text-[#002b5b]">
                Titre
                <Input name="title" required maxLength={180} placeholder="ex: Cours complet - Fonctions affines" />
              </label>

              <label className="block text-sm font-semibold text-[#002b5b]">
                Chapitre / Thème
                <Input name="chapter" maxLength={180} placeholder="ex: Chapitre 2 : Algèbre" />
              </label>

              <label className="block text-sm font-semibold text-[#002b5b]">
                Contenu
                <textarea
                  name="description"
                  rows={4}
                  maxLength={10000}
                  placeholder="ex: Fiche de synthèse avec cours, formules et exercices types."
                  className="mt-1 w-full rounded-xl border border-line bg-white p-3 text-sm outline-none focus:border-accent"
                />
              </label>

              <label className="block text-sm font-semibold text-[#002b5b]">
                Lien du support (facultatif)
                <Input name="fileUrl" type="url" placeholder="https://…" />
              </label>

              <Button disabled={pending}>{pending ? "Enregistrement…" : "Publier dans le cours"}</Button>
            </form>
          )}

          {/* Formulaire ANNONCES */}
          {adding && tab === "announcement" && (
            <form
              className="mb-6 space-y-3 rounded-xl border border-line bg-[#f4f8fc] p-4"
              action={form => startTransition(async () => {
                try {
                  await saveCourseContent(schoolId, course.id, form);
                  setAdding(false);
                  setError("");
                  router.refresh();
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Enregistrement impossible.");
                }
              })}
            >
              <input type="hidden" name="kind" value="announcement" />
              <label className="block text-sm font-semibold text-[#002b5b]">
                Titre
                <Input name="title" required maxLength={180} />
              </label>
              <label className="block text-sm font-semibold text-[#002b5b]">
                Contenu
                <textarea
                  name="body"
                  required
                  maxLength={10000}
                  rows={4}
                  className="mt-1 w-full rounded-xl border border-line bg-white p-3 text-sm outline-none focus:border-accent"
                />
              </label>
              <label className="block text-sm font-semibold text-[#002b5b]">
                Lien du support (facultatif)
                <Input name="url" type="url" placeholder="https://…" />
              </label>
              <Button disabled={pending}>{pending ? "Enregistrement…" : "Publier dans le cours"}</Button>
            </form>
          )}

          {tab === "lecture" && (
            <div className="mb-5 space-y-2">
              {lessons.filter(l => entries.some(e => e.id === l.entryId)).map(l => {
                const e = entries.find(e => e.id === l.entryId)!;
                return (
                  <button key={`${l.entryId}${l.date}`} onClick={() => onSelect(e, l.date)} className="flex w-full justify-between items-center rounded-xl border border-line bg-[#e5f8f3]/60 p-4 text-left text-sm transition hover:bg-[#e5f8f3]">
                    <span className="font-semibold text-[#002b5b]">Séance du {format(l.date)} · {e.start}–{e.end}</span>
                    <Badge tone="success">Réalisée · Voir l’appel</Badge>
                  </button>
                );
              })}
            </div>
          )}

          {/* Affichage des cartes selon l'onglet */}
          <div className="space-y-4">
            {tab === "exam" && (course.evaluations || []).map(ev => (
              <article key={ev.id} className="rounded-xl border border-line bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <p className="text-xs font-semibold text-[#4b6485]">
                    Épreuve le {format(ev.date)} {ev.startTime ? `à ${ev.startTime}` : ""} ({ev.durationMin} min) · Salle : {ev.room || "Non précisée"}
                  </p>
                  <span className="rounded-md bg-[#eef2f7] px-2 py-0.5 text-xs font-bold text-[#002b5b]">
                    {EVAL_TYPE_LABELS[ev.type] || ev.type} · Coeff. {ev.coefficient}
                  </span>
                </div>
                <h3 className="font-bold text-[#002b5b] text-base">{ev.title}</h3>
                {ev.topics && (
                  <div className="mt-2 rounded-lg bg-[#f8fafc] border border-line p-2.5 text-xs text-[#3d5278]">
                    <strong className="text-[#002b5b] block mb-0.5">Notions à réviser :</strong>
                    <p className="whitespace-pre-wrap">{ev.topics}</p>
                  </div>
                )}
                {ev.instructions && (
                  <div className="mt-2 rounded-lg bg-[#fff1f2] border border-[#ffe4e6] p-2.5 text-xs text-[#9f1239]">
                    <strong className="text-[#e11d48] block mb-0.5">Consignes & matériel :</strong>
                    <p className="whitespace-pre-wrap">{ev.instructions}</p>
                  </div>
                )}
                <div className="mt-3 flex items-center justify-between border-t border-line pt-2 text-xs">
                  <Link className="font-semibold text-[#002b5b] hover:underline" href={`${base}/marks?assignmentId=${course.id}`}>
                    Saisir les notes →
                  </Link>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      if (confirm("Supprimer cet examen ?")) {
                        startTransition(async () => {
                          try {
                            await deleteTeacherExam(schoolId, course.id, ev.id);
                            router.refresh();
                          } catch (e) {
                            setError(e instanceof Error ? e.message : "Erreur.");
                          }
                        });
                      }
                    }}
                    className="text-red-600 hover:underline font-semibold"
                  >
                    Supprimer
                  </button>
                </div>
              </article>
            ))}

            {tab === "assignment" && (course.homeworks || []).map(hw => (
              <article key={hw.id} className="rounded-xl border border-line bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <p className="text-xs font-semibold text-[#4b6485]">
                    À rendre pour le {format(hw.dueDate.slice(0, 10))}
                  </p>
                  <span className="rounded-md bg-[#eef2f7] px-2 py-0.5 text-xs font-bold text-[#002b5b]">
                    {hw.submissionsCount} devoir(s) rendu(s)
                  </span>
                </div>
                <h3 className="font-bold text-[#002b5b] text-base">{hw.title}</h3>
                {hw.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#4b6485]">{hw.description}</p>}
                {hw.fileUrl && (
                  <a className="mt-3 inline-block text-xs font-bold text-[#002b5b] hover:underline" href={hw.fileUrl} target="_blank" rel="noopener noreferrer">
                    Ouvrir le support ↗
                  </a>
                )}
                <div className="mt-3 flex justify-end border-t border-line pt-2 text-xs">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      if (confirm("Supprimer ce devoir ?")) {
                        startTransition(async () => {
                          try {
                            await deleteTeacherHomework(schoolId, course.id, hw.id);
                            router.refresh();
                          } catch (e) {
                            setError(e instanceof Error ? e.message : "Erreur.");
                          }
                        });
                      }
                    }}
                    className="text-red-600 hover:underline font-semibold"
                  >
                    Supprimer
                  </button>
                </div>
              </article>
            ))}

            {tab === "resource" && (course.courseMaterials || []).map(m => (
              <article key={m.id} className="rounded-xl border border-line bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <p className="text-xs font-semibold text-[#4b6485]">Publié le {format(m.createdAt)}</p>
                  {m.chapter && <span className="rounded-md bg-[#eef2f7] px-2 py-0.5 text-xs font-bold text-[#002b5b]">{m.chapter}</span>}
                </div>
                <h3 className="font-bold text-[#002b5b] text-base">{m.title}</h3>
                {m.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#4b6485]">{m.description}</p>}
                {m.fileUrl && (
                  <a className="mt-3 inline-block text-xs font-bold text-[#002b5b] hover:underline" href={m.fileUrl} target="_blank" rel="noopener noreferrer">
                    Ouvrir le support ↗
                  </a>
                )}
                <div className="mt-3 flex justify-end border-t border-line pt-2 text-xs">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      if (confirm("Supprimer ce support ?")) {
                        startTransition(async () => {
                          try {
                            await deleteTeacherCourseMaterial(schoolId, course.id, m.id);
                            router.refresh();
                          } catch (e) {
                            setError(e instanceof Error ? e.message : "Erreur.");
                          }
                        });
                      }
                    }}
                    className="text-red-600 hover:underline font-semibold"
                  >
                    Supprimer
                  </button>
                </div>
              </article>
            ))}

            {tab === "announcement" && announcements.map(c => (
              <article key={c.id} className="rounded-xl border border-line bg-white p-5 shadow-xs">
                <p className="mb-2 text-xs font-semibold text-[#4b6485]">Publié le {format(c.date)}</p>
                <h3 className="font-bold text-[#002b5b] text-base">{c.title}</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#4b6485]">{c.body}</p>
                {c.url && <a className="mt-3 inline-block text-xs font-bold text-[#002b5b] hover:underline" href={c.url} target="_blank" rel="noopener noreferrer">Ouvrir le support ↗</a>}
              </article>
            ))}
          </div>

          {((tab === "exam" && !(course.evaluations || []).length) ||
            (tab === "assignment" && !(course.homeworks || []).length) ||
            (tab === "resource" && !(course.courseMaterials || []).length) ||
            (tab === "announcement" && !announcements.length)) && (
            <EmptyState message="Aucun contenu publié dans cette rubrique. Cliquez sur « + Ajouter » pour ajouter votre premier élément." />
          )}
        </Card>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </div>
  </>;
}
