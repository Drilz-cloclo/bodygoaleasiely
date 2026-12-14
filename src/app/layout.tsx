import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { AppProvider } from "@/components/providers/AppProvider";
import { ToastProvider } from "@/components/ui";
import { PwaInit } from "@/components/app/PwaInit";

export const metadata: Metadata = {
  title: { default: "BodyGoalEasiely — Ton coach de transformation physique", template: "%s · BodyGoalEasiely" },
  description:
    "BodyGoalEasiely analyse ton physique, ton mode de vie et tes objectifs pour générer un programme d'entraînement et d'alimentation réellement personnalisé, qui s'adapte à tes résultats.",
  applicationName: "BodyGoalEasiely",
  appleWebApp: { capable: true, title: "BodyGoal", statusBarStyle: "black" },
  icons: {
    icon: [{ url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#07080a", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh antialiased">
        <PwaInit />
        <ToastProvider>
          <AppProvider>{children}</AppProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
