import type { Metadata } from "next";
import Link from "next/link";
import { PAYWALL_ENABLED } from "@/lib/features";

export const metadata: Metadata = { title: "Conditions d'utilisation — BodyGoalEasily" };

export default function TermsPage() {
  return (
    <article>
      <h1>Conditions d&apos;utilisation</h1>
      <p>Dernière mise à jour : 14 décembre 2026.</p>
      <p><strong>À compléter par l&apos;éditeur avant mise en production :</strong> raison sociale, adresse, numéro d&apos;immatriculation, médiateur de la consommation.</p>

      <h2>1. Public</h2>
      <p>BodyGoalEasily est réservé aux personnes majeures (18 ans et plus).</p>

      <h2>2. Nature du service</h2>
      <p>
        BodyGoalEasily fournit des <strong>estimations</strong> et des propositions d&apos;entraînement et d&apos;alimentation à partir de formules publiées
        et des informations que tu déclares. Ce n&apos;est <strong>ni un dispositif médical, ni un avis médical, ni un diagnostic</strong>.
        Les résultats physiques dépendent de nombreux facteurs (génétique, sommeil, stress, régularité, santé) : <strong>aucun résultat n&apos;est garanti</strong>,
        ni en forme, ni en délai.
      </p>

      <h2>3. Santé et sécurité</h2>
      <ul>
        <li>Consulte un professionnel de santé avant de commencer si tu as une maladie, un traitement, une grossesse, une blessure, des antécédents de troubles du comportement alimentaire ou un doute.</li>
        <li>Arrête un exercice en cas de douleur, de vertige, d&apos;essoufflement anormal ou de douleur thoracique, et consulte.</li>
        <li>L&apos;application n&apos;applique jamais de régime extrême : les apports proposés restent au-dessus de seuils de sécurité.</li>
      </ul>

      <h2>4. Forfaits et paiement</h2>
      {!PAYWALL_ENABLED && (
        <p>
          Pendant la phase de lancement, l&apos;ensemble des fonctionnalités est accessible gratuitement, sans moyen de paiement. Si des forfaits
          payants sont proposés plus tard, ils seront présentés clairement avant toute souscription, et rien ne sera facturé sans ton accord.
        </p>
      )}
      {PAYWALL_ENABLED && <p>
        Le forfait Free est gratuit. Les forfaits Premium et Elite sont des abonnements mensuels sans engagement, résiliables à tout moment depuis
        Paramètres → Abonnement ; la résiliation prend effet à la fin de la période payée. Conformément au droit de la consommation, tu disposes
        d&apos;un droit de rétractation de 14 jours, sauf renonciation expresse en cas d&apos;accès immédiat au service.
      </p>}

      <h2>5. Coach IA</h2>
      <p>Les réponses du coach sont générées automatiquement à partir de tes données. Elles peuvent contenir des erreurs et ne remplacent pas un professionnel.</p>

      <h2>6. Tes contenus</h2>
      <p>Tu restes propriétaire de tes données et photos. Voir la <Link href="/legal/privacy">politique de confidentialité</Link>.</p>
    </article>
  );
}
