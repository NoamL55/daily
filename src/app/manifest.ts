import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "DAILY",
    short_name: "DAILY",
    description: "Journal numérique personnel.",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0f1f57",
    theme_color: "#0f1f57",
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    // Raccourcis (appui long sur l'icône, Android et ordinateur ; ignorés par iOS).
    shortcuts: [
      { name: "Agenda", url: "/agenda" },
      { name: "Nouvelle tâche", short_name: "Tâche", url: "/taches?nouveau=1" },
      { name: "Actualités", short_name: "Actus", url: "/actus" },
      { name: "PSG", url: "/psg" },
    ],
  };
}
