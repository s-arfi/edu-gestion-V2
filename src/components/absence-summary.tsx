import { absenceSummary } from "@/lib/absence-policy";

export function AbsenceSummary({ summary, name, alerts = [] }: {
  summary: ReturnType<typeof absenceSummary>;
  name?: string;
  alerts?: { id: string; label: string }[];
}) {
  return (
    <section className="rounded-xl border p-4">
      <h2 className="font-semibold">{name ?? "Assiduité de l’année scolaire en cours"}</h2>
      <p>{summary.count} absence(s) comptabilisée(s) · Pénalité cumulée de {summary.points} %</p>
      <p>{summary.eligible ? "Éligible aux examens" : "Non éligible aux examens"}</p>
      {summary.reachedThresholds.length > 0 && (
        <p>Seuils atteints {summary.reachedThresholds.map(threshold => `${threshold} %`).join(", ")}</p>
      )}
      {alerts.length > 0 && <ul className="list-inside list-disc">
        {alerts.map(alert => <li key={alert.id}>{alert.label}</li>)}
      </ul>}
      {summary.history.length > 0 && <details>
        <summary>Évolution de la pénalité</summary>
        <ol className="list-inside list-disc">
          {summary.history.map((entry, index) => <li key={index}>
            {entry.date.toLocaleDateString("fr-FR", { timeZone: "UTC" })} · {entry.points} %
          </li>)}
        </ol>
      </details>}
    </section>
  );
}
