import type { Metadata } from "next";

export const metadata: Metadata = { title: "Confidentialité — BodyGoalEasily" };

export default function PrivacyPage() {
  return (
    <article>
      <h1>Politique de confidentialité</h1>
      <p>Dernière mise à jour : 14 décembre 2026.</p>
      <p>
        <strong>À compléter par l&apos;éditeur avant mise en production :</strong> identité et coordonnées du responsable de traitement,
        coordonnées du délégué à la protection des données s&apos;il existe, hébergeur et pays d&apos;hébergement.
      </p>

      <h2>Données traitées</h2>
      <ul>
        <li><strong>Compte :</strong> prénom ou pseudo, adresse e-mail (mode compte synchronisé uniquement).</li>
        <li><strong>Profil physique et santé :</strong> âge, sexe, taille, poids, mensurations, estimation de masse grasse, contraintes médicales et blessures déclarées.</li>
        <li><strong>Suivi :</strong> séances, charges, journal alimentaire, pas, sommeil, ressenti.</li>
        <li><strong>Photos de progression :</strong> uniquement si tu y consens expressément.</li>
        <li><strong>Classement (facultatif) :</strong> si tu le rejoins, ton pseudonyme, ton avatar et des compteurs (points de la semaine, objectifs remplis, séances, série, niveau, badges) sont visibles par les autres utilisateurs connectés. Jamais ton nom, ton e-mail, ton poids, tes mesures, tes photos ni tes informations de santé. Quitter le classement supprime ces informations.</li>
      </ul>

      <h2>Base légale</h2>
      <p>
        Les données de santé sont des données sensibles (article 9 du RGPD). Elles ne sont traitées qu&apos;avec ton <strong>consentement explicite</strong>,
        recueilli dans le questionnaire et modifiable à tout moment dans Paramètres → Confidentialité. Les photos font l&apos;objet d&apos;un consentement distinct.
        Chaque consentement et chaque retrait est horodaté.
      </p>

      <h2>Finalités</h2>
      <ul>
        <li>Calculer ton plan (calories, macros, entraînement) et l&apos;ajuster selon ton suivi.</li>
        <li>Afficher tes statistiques, bilans et comparaisons.</li>
        <li>Si tu y participes, afficher ta place dans le classement d&apos;assiduité (consentement retirable à tout moment).</li>
        <li>Répondre à tes questions via le coach IA.</li>
      </ul>
      <p>Aucune donnée n&apos;est vendue, ni utilisée pour de la publicité.</p>

      <h2>Où sont stockées tes données</h2>
      <ul>
        <li><strong>Mode local :</strong> uniquement dans ton navigateur (localStorage et IndexedDB). Effacer les données du site les supprime.</li>
        <li><strong>Mode compte :</strong> dans une base Supabase protégée par des règles d&apos;accès par utilisateur (Row Level Security). Les photos sont dans un espace de stockage privé, accessibles uniquement par des liens temporaires.</li>
      </ul>
      <p>Les photos sont redimensionnées et réencodées dans ton navigateur avant l&apos;envoi, ce qui retire les métadonnées (dont la position GPS).</p>

      <h2>Sous-traitants et services externes</h2>
      <ul>
        <li><strong>Supabase</strong> (base de données, authentification, stockage) en mode compte.</li>
        <li><strong>Anthropic</strong> (coach IA et ajustement en langage naturel, si activés) : ta question et un résumé chiffré de ton suivi sont transmis au moment de la question. Aucune photo n&apos;est envoyée.</li>
        <li><strong>Open Food Facts</strong> (recherche d&apos;aliments) : seul le texte recherché est transmis, sans donnée personnelle.</li>
        <li><strong>Stripe</strong> (paiement, si activé) : gère les données de paiement ; elles ne transitent pas par nos serveurs.</li>
      </ul>

      <h2>Durée de conservation</h2>
      <p>Tes données sont conservées tant que ton compte existe. La suppression du compte efface l&apos;ensemble des données et des photos.</p>

      <h2>Tes droits</h2>
      <p>
        Accès, rectification, effacement, portabilité, retrait du consentement : tout se fait directement dans Paramètres → Confidentialité
        (export JSON, suppression définitive). Tu peux aussi saisir l&apos;autorité de contrôle (en France : la CNIL).
      </p>
    </article>
  );
}
