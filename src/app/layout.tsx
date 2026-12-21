import type { Metadata, Viewport } from "next";
import { Inter, Newsreader } from "next/font/google";
import { AppearanceProvider } from "@/components/glass/AppearanceProvider";
import { BOOT_SCRIPT } from "@/lib/appearance";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const newsreader = Newsreader({ subsets: ["latin"], variable: "--font-newsreader", display: "swap", weight: ["500", "600", "700"] });

// Aucune donnée personnelle dans les métadonnées : elles sont visibles avant toute connexion.
export const metadata: Metadata = {
  title: { default: "DAILY", template: "%s · DAILY" },
  description: "Journal numérique personnel.",
  applicationName: "DAILY",
  robots: { index: false, follow: false, nocache: true },
  appleWebApp: { capable: true, title: "DAILY", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#04060d",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" data-mode="dark" data-wall="nuit" className={`${inter.variable} ${newsreader.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body>
        <div className="wallpaper" aria-hidden />
        {/* Filtre de réfraction du verre liquide (utilisé par .glass-liquid sur Chromium). */}
        <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
          <filter id="lg-refract" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.006 0.009" numOctaves="2" seed="11" result="noise" />
            <feGaussianBlur in="noise" stdDeviation="3" result="soft" />
            <feDisplacementMap in="SourceGraphic" in2="soft" scale="34" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
        <AppearanceProvider>{children}</AppearanceProvider>
      </body>
    </html>
  );
}
