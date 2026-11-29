import Link from "next/link";

const LINKS = [
  { href: "", label: "Vue d'ensemble" },
  { href: "/contacts", label: "Contacts" },
  { href: "/send", label: "Envoyer" },
  { href: "/templates", label: "Templates" },
  { href: "/history", label: "Historique" },
] as const;

export function CommunicationNav({
  schoolId,
  current,
}: {
  schoolId: string;
  current: "overview" | "contacts" | "send" | "templates" | "history";
}) {
  const base = `/s/${schoolId}/communication`;
  const active =
    current === "overview"
      ? ""
      : `/${current}`;

  return (
    <nav className="mb-6 flex flex-wrap gap-2 border-b border-line pb-3">
      {LINKS.map((link) => {
        const href = `${base}${link.href}`;
        const isActive = link.href === active;
        return (
          <Link
            key={link.href || "overview"}
            href={href}
            className={
              isActive
                ? "rounded-lg bg-[#002b5b] px-3 py-1.5 text-xs font-semibold text-white"
                : "rounded-lg border border-line bg-[#f4f8fc] px-3 py-1.5 text-xs font-semibold text-[#002b5b] hover:border-[#8fe3cf]"
            }
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
