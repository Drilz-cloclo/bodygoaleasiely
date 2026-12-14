import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { AppProvider } from "@/components/providers/AppProvider";
import { ToastProvider } from "@/components/ui";

export const metadata: Metadata = {
  title: { default: "BodyGoalEasiely — Ton coach de transformation physique", template: "%s · BodyGoalEasiely" },
  description:
    "BodyGoalEasiely analyse ton physique, ton mode de vie et tes objectifs pour générer un programme d'entraînement et d'alimentation réellement personnalisé, qui s'adapte à tes résultats.",
  applicationName: "BodyGoalEasiely",
};

export const viewport: Viewport = { themeColor: "#07080a", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh antialiased">
        <ToastProvider>
          <AppProvider>{children}</AppProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
