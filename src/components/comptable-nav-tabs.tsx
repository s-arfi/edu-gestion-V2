"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

interface Props {
  schoolId: string;
}

export function ComptableNavTabs({ schoolId }: Props) {
  const pathname = usePathname();
  const base = `/s/${schoolId}/finance`;

  const tabs = [
    { href: base, label: "Tableau de bord", exact: true },
    { href: `${base}/payments`, label: "Encaissements & Reçus" },
    { href: `${base}/expenses`, label: "Charges de l'école" },
    { href: `${base}/cash-register`, label: "Journal de caisse" },
    { href: `${base}/reminders`, label: "Relances d'impayés" },
    { href: `${base}/exports`, label: "Exports comptables" },
  ];

  const isTabActive = (href: string, exact?: boolean) => {
    if (exact) return pathname === href;
    return pathname.startsWith(href);
  };

  return (
    <div className="no-print mb-6">
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none border-b border-slate-200 -mx-3.5 px-3.5 sm:mx-0 sm:px-0">
        {tabs.map((tab) => {
          const active = isTabActive(tab.href, tab.exact);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                "whitespace-nowrap px-3.5 sm:px-4 py-2.5 sm:py-2 text-xs font-bold transition border-b-2 -mb-[2px] touch-manipulation",
                active
                  ? "border-[#002b5b] text-[#002b5b] bg-white rounded-t-lg shadow-2xs"
                  : "border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-100/60 rounded-t-lg"
              )}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
