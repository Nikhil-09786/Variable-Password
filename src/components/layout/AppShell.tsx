"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Blocks,
  BookOpen,
  BriefcaseBusiness,
  Code2,
  FlaskConical,
  FolderKanban,
  Layers,
  Menu,
  Orbit,
  Shield,
  Swords,
  UserRound,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: Orbit },
  { href: "/learn", label: "How it works", icon: BookOpen },
  { href: "/studio", label: "Pattern Studio", icon: Blocks },
  { href: "/simulator", label: "Simulator", icon: FlaskConical },
  { href: "/lab", label: "Attack Lab", icon: Swords },
  { href: "/demo", label: "Demo app", icon: BriefcaseBusiness },
  { href: "/account", label: "Account", icon: UserRound },
] as const;

const MORE_ITEMS = [
  { href: "/patterns", label: "My Patterns", icon: FolderKanban },
  { href: "/developers", label: "Developers", icon: Code2 },
  { href: "/architecture", label: "Security", icon: Layers },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070b16]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/30 bg-gradient-to-br from-sky-500/20 to-indigo-500/20 text-sky-300 shadow-inner shadow-sky-400/10">
              <Shield className="h-4 w-4" />
              <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-[#070b16] bg-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-wider text-slate-100">UVAS</span>
              </div>
              <p className="hidden text-[11px] text-slate-400 xl:block">
                Universal Variable Authentication System
              </p>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary Navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition ${
                    active
                      ? "border border-sky-500/35 bg-sky-500/15 text-sky-200 shadow-sm shadow-sky-500/10"
                      : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/70 p-2 text-slate-300 hover:text-white lg:hidden"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>

        {mobileOpen && (
          <nav className="border-t border-slate-800 bg-[#080d1a] px-4 py-3 lg:hidden" aria-label="Mobile Navigation">
            <div className="flex flex-col gap-1">
              {[...NAV_ITEMS, ...MORE_ITEMS].map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active
                        ? "border border-sky-500/35 bg-sky-500/15 text-sky-200"
                        : "text-slate-300 hover:bg-slate-800/70"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-800/80 bg-[#050811] py-6 text-xs text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label="More pages">
            {MORE_ITEMS.map((item) => (
              <Link key={item.href} href={item.href} className="hover:text-white">
                {item.label}
              </Link>
            ))}
          </nav>
          <p className="text-slate-400">
            A student project by Nikhil Yadav. Not audited; don&apos;t protect real accounts with it.
          </p>
        </div>
      </footer>
    </div>
  );
}
