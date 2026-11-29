"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { CompactModeToggle } from "@/components/compact-mode";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/app/actions/auth";
import { NotificationBell, type NotificationData } from "@/components/notification-bell";

export type NavItem = { href: string; label: string };
export type NavSection = { title: string; items: NavItem[] };

function isActive(pathname: string, href: string, schoolId: string) {
  if (pathname === href) return true;
  const roots = [
    `/s/${schoolId}`,
    `/s/${schoolId}/finance`,
    `/s/${schoolId}/director`,
    `/s/${schoolId}/teacher`,
    `/s/${schoolId}/parent`,
    `/s/${schoolId}/student`,
  ];
  if (roots.includes(href)) return false;
  return pathname.startsWith(`${href}/`);
}

function favoritesKey(schoolId: string) {
  return `edugestion:favorites:${schoolId}`;
}

function collapsedKey(schoolId: string) {
  return `edugestion:nav-collapsed:${schoolId}`;
}

function renderBottomIcon(type: string, active: boolean) {
  const cls = cn("w-5 h-5", active ? "stroke-[#002b5b]" : "stroke-slate-400");
  switch (type) {
    case "calendar":
      return (
        <svg className={cls} fill="none" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      );
    case "marks":
      return (
        <svg className={cls} fill="none" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      );
    case "homework":
      return (
        <svg className={cls} fill="none" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
      );
    case "attendance":
      return (
        <svg className={cls} fill="none" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
    case "doc":
      return (
        <svg className={cls} fill="none" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      );
    case "book":
      return (
        <svg className={cls} fill="none" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
      );
    case "cash":
    case "expenses":
      return (
        <svg className={cls} fill="none" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
      );
    case "register":
      return (
        <svg className={cls} fill="none" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
        </svg>
      );
    case "signature":
      return (
        <svg className={cls} fill="none" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
        </svg>
      );
    case "chart":
      return (
        <svg className={cls} fill="none" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
        </svg>
      );
    case "users":
      return (
        <svg className={cls} fill="none" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      );
    case "home":
    default:
      return (
        <svg className={cls} fill="none" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
        </svg>
      );
  }
}

export function SchoolNav({
  schoolId,
  schoolName,
  userName,
  role,
  rawRole,
  items = [],
  sections = [],
  unreadNotificationsCount = 0,
  recentNotifications = [],
  notificationsHref,
}: {
  schoolId: string;
  schoolName: string;
  userName: string;
  role: string;
  rawRole?: string;
  items?: NavItem[];
  sections?: NavSection[];
  unreadNotificationsCount?: number;
  recentNotifications?: NotificationData[];
  notificationsHref?: string | null;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [navReady, setNavReady] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  // localStorage after mount only — keeps SSR/CSR first paint identical
  useEffect(() => {
    try {
      const storedFav = localStorage.getItem(favoritesKey(schoolId));
      const storedCollapsed = localStorage.getItem(collapsedKey(schoolId));
      if (storedFav) setFavorites(JSON.parse(storedFav) as string[]);
      if (storedCollapsed) {
        setCollapsed(JSON.parse(storedCollapsed) as Record<string, boolean>);
      }
    } catch {
      // ignore storage errors
    }
    setNavReady(true);
  }, [schoolId]);

  useEffect(() => {
    if (!navReady) return;
    setCollapsed((prev) => {
      const next = { ...prev };
      for (const section of sections) {
        const hasActive = section.items.some((item) =>
          isActive(pathname, item.href, schoolId)
        );
        if (hasActive) next[section.title] = false;
      }
      return next;
    });
  }, [pathname, schoolId, sections, navReady]);

  const allItems = useMemo(() => {
    const fromSections = sections.flatMap((section) => section.items);
    return [...fromSections, ...items];
  }, [items, sections]);

  const favoriteItems = allItems.filter((item) => favorites.includes(item.href));

  function persistFavorites(next: string[]) {
    setFavorites(next);
    try {
      localStorage.setItem(favoritesKey(schoolId), JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function toggleFavorite(href: string) {
    persistFavorites(
      favorites.includes(href)
        ? favorites.filter((item) => item !== href)
        : [...favorites, href].slice(0, 8)
    );
  }

  function toggleSection(title: string) {
    setCollapsed((prev) => {
      const next = { ...prev, [title]: !isSectionCollapsed(title, prev) };
      try {
        localStorage.setItem(collapsedKey(schoolId), JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  function isSectionCollapsed(
    title: string,
    state: Record<string, boolean> = collapsed
  ) {
    if (title.startsWith("A.")) return false;
    if (state[title] === undefined) {
      const hasActive = sections
        .find((section) => section.title === title)
        ?.items.some((item) => isActive(pathname, item.href, schoolId));
      return !hasActive;
    }
    return Boolean(state[title]);
  }

  const linkClass = (href: string) =>
    cn(
      "block rounded-xl px-3.5 py-2.5 text-sm transition min-h-[44px] flex items-center",
      isActive(pathname, href, schoolId)
        ? "bg-sidebar-active font-semibold text-brand-deep"
        : "text-sidebar-text/90 hover:bg-white/10 hover:text-white"
    );

  function NavLink({ item }: { item: NavItem }) {
    const fav = favorites.includes(item.href);
    return (
      <div className="group flex items-center gap-1">
        <Link
          href={item.href}
          prefetch={true}
          onClick={() => setOpen(false)}
          className={cn(linkClass(item.href), "min-w-0 flex-1")}
        >
          {item.label}
        </Link>
        <button
          type="button"
          title={fav ? "Retirer des favoris" : "Ajouter aux favoris"}
          aria-label={fav ? "Retirer des favoris" : "Ajouter aux favoris"}
          className={cn(
            "rounded-lg p-2 text-xs transition min-h-[40px] min-w-[40px] flex items-center justify-center",
            fav
              ? "text-sidebar-active"
              : "text-sidebar-muted/50 opacity-70 hover:text-sidebar-active lg:opacity-0 lg:group-hover:opacity-100"
          )}
          onClick={() => toggleFavorite(item.href)}
        >
          <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
            <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
          </svg>
        </button>
      </div>
    );
  }

  // Éléments de la barre tactile inférieure pour mobile
  const bottomBarItems = useMemo(() => {
    const base = `/s/${schoolId}`;
    if (role === "Élève" || rawRole === "STUDENT") {
      return [
        { href: `${base}/student`, label: "Accueil", icon: "home" },
        { href: `${base}/student/schedule`, label: "Planning", icon: "calendar" },
        { href: `${base}/student/grades`, label: "Notes", icon: "marks" },
        { href: `${base}/student/homework`, label: "Devoirs", icon: "homework" },
      ];
    }
    if (role === "Parent" || rawRole === "PARENT") {
      return [
        { href: `${base}/parent`, label: "Accueil", icon: "home" },
        { href: `${base}/parent/grades`, label: "Notes", icon: "marks" },
        { href: `${base}/parent/attendance`, label: "Absences", icon: "attendance" },
        { href: `${base}/parent/bulletins`, label: "Bulletins", icon: "doc" },
      ];
    }
    if (role === "Enseignant" || rawRole === "TEACHER") {
      return [
        { href: `${base}/teacher`, label: "Accueil", icon: "home" },
        { href: `${base}/teacher/courses`, label: "Cours", icon: "book" },
        { href: `${base}/teacher/marks`, label: "Notes", icon: "marks" },
        { href: `${base}/teacher/calendar`, label: "Planning", icon: "calendar" },
      ];
    }
    if (role === "Comptable" || rawRole === "COMPTABLE") {
      return [
        { href: `${base}/finance`, label: "Accueil", icon: "home" },
        { href: `${base}/finance/payments`, label: "Recettes", icon: "cash" },
        { href: `${base}/finance/expenses`, label: "Charges", icon: "expenses" },
        { href: `${base}/finance/cash-register`, label: "Caisse", icon: "register" },
      ];
    }
    if (role === "Directeur" || rawRole === "DIRECTOR") {
      return [
        { href: `${base}/director`, label: "Accueil", icon: "home" },
        { href: `${base}/director/bulletins`, label: "Bulletins", icon: "signature" },
        { href: `${base}/director/pedagogy`, label: "Pédagogie", icon: "chart" },
        { href: `${base}/director/teachers`, label: "RH", icon: "users" },
      ];
    }
    return [
      { href: base, label: "Accueil", icon: "home" },
      { href: `${base}/students`, label: "Élèves", icon: "users" },
      { href: `${base}/attendance`, label: "Présences", icon: "attendance" },
      { href: `${base}/grades`, label: "Notes", icon: "marks" },
    ];
  }, [schoolId, role, rawRole]);

  const navBody = (
    <>
      <div className="border-b border-white/10 px-4 py-4 sm:py-5 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo size="md" priority />
          <div className="min-w-0">
            <p className="truncate font-display text-base font-semibold leading-tight text-white">
              {schoolName}
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-sidebar-muted">
              Edu Gestion
            </p>
          </div>
        </div>

        {/* Bouton fermeture sur mobile et tablette */}
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="lg:hidden p-2 rounded-lg text-sidebar-muted hover:bg-white/10 hover:text-white transition min-h-[44px] min-w-[44px] flex items-center justify-center"
          aria-label="Fermer le menu"
        >
          <svg className="w-5 h-5 stroke-current fill-none" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="px-4 py-2.5 border-b border-white/5 bg-white/[0.02]">
        <p className="truncate text-xs text-sidebar-muted">
          {userName} · <span className="font-semibold text-white">{role}</span>
        </p>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-3 py-4">
        {favoriteItems.length > 0 ? (
          <div>
            <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-[0.14em] text-sidebar-muted">
              FAVORIS
            </p>
            <div className="space-y-1">
              {favoriteItems.map((item) => (
                <NavLink key={`fav-${item.href}`} item={item} />
              ))}
            </div>
          </div>
        ) : null}

        {sections.map((section) => {
          const closed = isSectionCollapsed(section.title);
          return (
            <div key={section.title}>
              <button
                type="button"
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[11px] font-semibold tracking-[0.14em] text-sidebar-muted hover:bg-white/5 transition min-h-[36px]"
                onClick={() => toggleSection(section.title)}
                aria-expanded={!closed}
              >
                <span>{section.title}</span>
                <span aria-hidden className="text-sm font-bold">{closed ? "+" : "−"}</span>
              </button>
              {!closed ? (
                <div className="mt-1 space-y-1">
                  {section.items.map((item) => (
                    <NavLink key={item.href} item={item} />
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}

        {items.length > 0 ? (
          <div className="space-y-1">
            {items.map((item) => (
              <NavLink key={item.href} item={item} />
            ))}
          </div>
        ) : null}
      </nav>

      <div className="space-y-1 border-t border-white/10 p-3 bg-black/10">
        <CompactModeToggle />
        <form action={logoutAction}>
          <button
            type="submit"
            className="w-full rounded-xl px-3 py-2.5 text-left text-sm text-sidebar-muted hover:bg-white/10 hover:text-white transition flex items-center justify-between min-h-[44px]"
          >
            <span>Déconnexion</span>
            <svg className="w-4 h-4 stroke-current fill-none" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
          </button>
        </form>
      </div>
    </>
  );

  return (
    <>
      {/* Barre supérieure Mobile & Tablette (< lg) */}
      <header className="no-print sticky top-0 z-30 flex h-14 sm:h-16 items-center justify-between gap-3 border-b border-[#c9d7ee]/70 bg-white/90 px-3 sm:px-5 backdrop-blur-md lg:hidden shadow-2xs">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#002b5b] shadow-2xs hover:bg-slate-50 transition active:scale-95 shrink-0"
            aria-expanded={open}
            aria-controls="school-nav"
            aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
            onClick={() => setOpen((v) => !v)}
          >
            <span className="sr-only">Menu</span>
            <span className="flex flex-col gap-1.5" aria-hidden>
              <span
                className={cn(
                  "block h-0.5 w-5 rounded bg-[#002b5b] transition",
                  open && "translate-y-2 rotate-45"
                )}
              />
              <span
                className={cn(
                  "block h-0.5 w-5 rounded bg-[#002b5b] transition",
                  open && "opacity-0"
                )}
              />
              <span
                className={cn(
                  "block h-0.5 w-5 rounded bg-[#002b5b] transition",
                  open && "-translate-y-2 -rotate-45"
                )}
              />
            </span>
          </button>

          <BrandLogo size="sm" />

          <div className="min-w-0">
            <p className="truncate font-display text-xs sm:text-sm font-bold text-[#002b5b]">
              {schoolName}
            </p>
            <p className="truncate text-[10px] font-medium text-slate-500">
              {role}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <NotificationBell
            schoolId={schoolId}
            unreadCount={unreadNotificationsCount}
            notifications={recentNotifications}
            variant="light"
            notificationsHref={notificationsHref}
          />

          <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-[#002b5b] font-bold text-white text-xs shadow-2xs">
            {userName ? userName[0] : "U"}
          </div>
        </div>
      </header>

      {/* Fond sombre transparent lors de l'ouverture du tiroir sur mobile & tablette */}
      {open ? (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs transition-opacity lg:hidden"
          aria-hidden="true"
          onClick={() => setOpen(false)}
        />
      ) : null}

      {/* Tiroir latéral Mobile, Tablette et Barre latérale Desktop */}
      <aside
        id="school-nav"
        className={cn(
          "no-print fixed inset-y-0 left-0 z-50 flex w-[min(20rem,85vw)] shrink-0 flex-col bg-sidebar text-sidebar-text shadow-2xl transition-transform duration-300 ease-in-out lg:static lg:z-auto lg:w-72 lg:translate-x-0 lg:shadow-none",
          open ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        {navBody}
      </aside>

      {/* Barre de navigation mobile inférieure (Smartphone < md) */}
      <nav
        aria-label="Navigation rapide mobile"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 flex h-16 items-center justify-around border-t border-[#c9d7ee]/80 bg-white/95 px-1 backdrop-blur-md shadow-lg"
      >
        {bottomBarItems.map((item) => {
          const active = isActive(pathname, item.href, schoolId);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-0.5 py-1 px-1 text-center transition rounded-lg min-h-[44px]",
                active
                  ? "text-[#002b5b] font-bold"
                  : "text-slate-500 hover:text-slate-800"
              )}
            >
              {renderBottomIcon(item.icon, active)}
              <span className={cn("text-[10px] leading-tight truncate w-full", active ? "font-bold" : "font-normal")}>
                {item.label}
              </span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 px-1 text-center text-slate-500 hover:text-[#002b5b] transition rounded-lg min-h-[44px]"
        >
          <svg className="w-5 h-5 stroke-current fill-none" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
          <span className="text-[10px] leading-tight font-medium">Menu</span>
        </button>
      </nav>
    </>
  );
}
