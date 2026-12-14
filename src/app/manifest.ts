import type { MetadataRoute } from "next";

// Manifeste PWA : rend l'application installable (Android, iPhone, Windows, macOS, Linux).
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "BodyGoalEasiely",
    short_name: "BodyGoal",
    description: "Ton coach de transformation physique : entraînement, nutrition et suivi personnalisés.",
    lang: "fr",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#07080a",
    theme_color: "#07080a",
    categories: ["health", "fitness", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Séance du jour", url: "/app/training", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Journal alimentaire", url: "/app/nutrition?tab=journal", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Point du jour", url: "/app", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
