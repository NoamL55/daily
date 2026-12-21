"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Bot, LayoutDashboard, Sun } from "lucide-react";
import { withEdition } from "@/lib/nav";

const TABS = [
  { href: "/innovations", label: "Vue d'ensemble", icon: LayoutDashboard, tone: "innovation" },
  { href: "/innovations/dars", label: "DARS", icon: Bot, tone: "dars" },
  { href: "/innovations/dernier-soleil", label: "Le Dernier Soleil", icon: Sun, tone: "lastsun" },
] as const;

/** Sous-navigation commune aux trois pages d'innovations. */
export function InnovationTabs() {
  const pathname = usePathname();
  const edition = useSearchParams().get("d");
  return (
    <nav aria-label="Pages des innovations" className="scroll-x no-scrollbar -mx-1 mb-5 flex gap-2 px-1 py-1 md:mb-6">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        const Icon = tab.icon;
        return (
          <Link
            key={tab.href}
            href={withEdition(tab.href, edition && /^\d{4}-\d{2}-\d{2}$/.test(edition) ? edition : null)}
            aria-current={active ? "page" : undefined}
            data-tone={tab.tone}
            className="glass-clear pressable inline-flex h-10 flex-none items-center gap-2 !rounded-full px-4 text-[14px] font-semibold"
            style={active ? { background: "color-mix(in srgb, var(--tone) 34%, transparent)", color: "var(--fg)" } : { color: "var(--fg-2)" }}
          >
            <Icon size={15} style={{ color: active ? "var(--fg)" : "var(--tone)" }} aria-hidden />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
