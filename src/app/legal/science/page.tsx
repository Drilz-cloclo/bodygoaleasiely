import type { Metadata } from "next";
import { ReferenceList } from "./ReferenceList";

export const metadata: Metadata = { title: "Sources scientifiques — BodyGoalEasiely" };

export default function SciencePage() {
  return (
    <article>
      <h1>Sources scientifiques et limites</h1>
      <p>
        Le moteur de calcul de BodyGoalEasiely est déterministe : il n&apos;utilise pas d&apos;IA générative. Il applique des équations et des fourchettes
        issues de la littérature ci-dessous. Toutes les valeurs affichées sont des <strong>estimations</strong>.
      </p>

      <h2>Limites connues</h2>
      <ul>
        <li>Les équations de dépense énergétique ont une erreur individuelle typique de ±10 % ; le recalibrage à partir de ton poids réel corrige progressivement cet écart.</li>
        <li>L&apos;estimation de masse grasse à partir d&apos;un modèle visuel est approximative (plusieurs points de pourcentage d&apos;erreur). Une mesure (DEXA, plis cutanés) améliore la précision.</li>
        <li>Les délais de transformation sont des fourchettes indicatives, jamais des promesses.</li>
        <li>Le poids varie de 1 à 2 kg d&apos;un jour à l&apos;autre (eau, sel, glycogène, cycle menstruel) : l&apos;application raisonne sur des moyennes sur 7 jours.</li>
      </ul>

      <h2>Références</h2>
      <ReferenceList />
    </article>
  );
}
