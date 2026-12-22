"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { SCHOOL_VIEWS, type SchoolViewId } from "./shared";

export function SchoolTabs({ active }: { active: SchoolViewId }) {
  const nav = useRef<HTMLElement>(null);
  // Sur téléphone, la rubrique ouverte reste visible dans la barre.
  useEffect(() => {
    const el = nav.current;
    const current = el?.querySelector<HTMLElement>("[aria-current=page]");
    if (el && current) el.scrollLeft += current.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - current.offsetWidth) / 2;
  }, [active]);
  return (
    <nav ref={nav} aria-label="Rubriques de l'école" className="scroll-x no-scrollbar -mx-1 mb-3 flex gap-1.5 px-1">
      {SCHOOL_VIEWS.map((v) => (
        <Link
          key={v.id}
          href={v.id === "apercu" ? "/ecole" : `/ecole?vue=${v.id}`}
          aria-current={v.id === active ? "page" : undefined}
          className={`pressable flex-none rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold ${v.id === active ? "" : "bg-fill2 text-fg2"}`}
          style={v.id === active ? { background: "var(--tone)", color: "#fff" } : undefined}
        >
          {v.label}
        </Link>
      ))}
    </nav>
  );
}
