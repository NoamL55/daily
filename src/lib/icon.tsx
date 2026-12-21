import { ImageResponse } from "next/og";

/** Icône d'application générée à la volée (PWA, écran d'accueil iOS). Fond plein : iOS n'accepte pas la transparence. */
export function renderIcon(size: number, maskable = false) {
  const pad = maskable ? size * 0.14 : 0;
  const inner = size - pad * 2;
  const unit = inner / 64;
  return new ImageResponse(
    (
      <div style={{ width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #3b82ff, #a56bff)" }}>
        <div style={{ width: inner, height: inner, display: "flex", position: "relative" }}>
          <div style={{ position: "absolute", left: 17 * unit, top: 16 * unit, width: 7.5 * unit, height: 32 * unit, borderRadius: 4 * unit, background: "#ffd36b" }} />
          <div style={{ position: "absolute", left: 30 * unit, top: 16 * unit, width: 16 * unit, height: 32 * unit, borderTopRightRadius: 16 * unit, borderBottomRightRadius: 16 * unit, background: "#ffffff" }} />
        </div>
      </div>
    ),
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
