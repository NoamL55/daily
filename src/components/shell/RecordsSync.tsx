"use client";

import { useEffect } from "react";
import { adoptOldFavorites } from "@/lib/favorites";
import { SCOPES } from "@/lib/records";
import { readLocal, syncRecords } from "@/lib/records-client";

/** Envoie ce qui attend dès que l'app revient au premier plan ou retrouve le réseau, quelle que soit la page ouverte. */
export function RecordsSync() {
  useEffect(() => {
    adoptOldFavorites();
    let last = Date.now();
    const flush = () => {
      for (const scope of SCOPES) if (readLocal(scope).pending.length) void syncRecords(scope);
    };
    const first = setTimeout(() => {
      void syncRecords("favorites");
      flush();
    }, 800);
    const visible = () => {
      flush();
      if (document.visibilityState === "visible" && Date.now() - last > 10_000) {
        last = Date.now();
        void syncRecords("favorites");
      }
    };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", flush);
    return () => {
      clearTimeout(first);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("online", flush);
    };
  }, []);
  return null;
}
