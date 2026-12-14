"use client";

import { useEffect, useState } from "react";
import { Check, Download, Share, SquarePlus } from "lucide-react";
import { Button, Card, CardDescription, CardTitle, useToast } from "@/components/ui";
import { canPromptInstall, isIos, isStandalone, promptInstall, subscribeInstall } from "@/lib/services/pwa";

/** Carte « Installer l'application » : bouton natif (Chrome, Edge, Android) ou instructions (iPhone, Safari, Firefox). */
export function InstallApp() {
  const toast = useToast();
  const [state, setState] = useState<{ installed: boolean; can: boolean; ios: boolean } | null>(null);
  useEffect(() => {
    const update = () => setState({ installed: isStandalone(), can: canPromptInstall(), ios: isIos() });
    update();
    return subscribeInstall(update);
  }, []);
  if (!state) return null;

  return (
    <Card>
      <CardTitle className="flex items-center gap-2"><Download className="h-4 w-4 text-accent" /> Application</CardTitle>
      {state.installed ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-success"><Check className="h-4 w-4" /> BodyGoalEasiely est installée sur cet appareil.</p>
      ) : state.can ? (
        <>
          <CardDescription>Installe BodyGoalEasiely comme une application : icône sur l&apos;écran d&apos;accueil, plein écran, ouverture rapide.</CardDescription>
          <Button
            className="mt-4"
            onClick={async () => {
              const ok = await promptInstall();
              if (ok) toast("Application installée");
            }}
          >
            <Download /> Installer l&apos;application
          </Button>
        </>
      ) : state.ios ? (
        <>
          <CardDescription>Sur iPhone et iPad, l&apos;installation se fait depuis Safari :</CardDescription>
          <ol className="mt-3 space-y-2 text-sm">
            <li className="flex items-center gap-2">1. Touche <Share className="h-4 w-4 text-accent" aria-label="Partager" /> Partager en bas de l&apos;écran</li>
            <li className="flex items-center gap-2">2. Choisis <SquarePlus className="h-4 w-4 text-accent" aria-hidden /> « Sur l&apos;écran d&apos;accueil »</li>
            <li>3. Touche « Ajouter »</li>
          </ol>
        </>
      ) : (
        <>
          <CardDescription>Pour installer BodyGoalEasiely :</CardDescription>
          <ul className="mt-3 space-y-1.5 text-sm text-muted">
            <li><strong className="text-fg">Chrome / Edge (ordinateur)</strong> : icône d&apos;installation à droite de la barre d&apos;adresse, ou menu ⋮ → « Installer BodyGoalEasiely ».</li>
            <li><strong className="text-fg">Android</strong> : menu ⋮ de Chrome → « Installer l&apos;application ».</li>
            <li><strong className="text-fg">Safari (Mac)</strong> : Fichier → « Ajouter au Dock ».</li>
            <li><strong className="text-fg">Firefox</strong> : l&apos;installation n&apos;est pas proposée ; utilise Chrome ou Edge.</li>
          </ul>
        </>
      )}
    </Card>
  );
}
