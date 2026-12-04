"use client";

import { useRouter } from "next/navigation";
import { P6WorkflowSelector } from "@/components/p6/P6LocalSectionSelect";
import type { PageHelpContent } from "@/components/ui/PageHelp";
import { adminSections, type AdminScope, type AdminSection } from "@/lib/admin/adminContext";
import { adminSectionLabelsEn } from "@/lib/admin/adminInvitationWorkspaceCopy";

type Language = "FR" | "EN";
type SectionGuide = Readonly<{ why: string; contains: string; actions: string; relations: string }>;

const groupLabelsEn = {
  "Vue d’ensemble": "Overview",
  Organisations: "Organizations",
  Utilisateurs: "Users",
  Abonnement: "Subscriptions",
  "Sécurité & conformité": "Security & compliance",
  Configuration: "Configuration",
} as const;

const copy = {
  FR: {
    overview: "Centre de pilotage plateforme",
    selector: "Section d’administration",
    helpTitle: (title: string) => `Aide – ${title}`,
    audience: "Superadministrateur plateforme autorisé.",
    when: "Choisissez une section selon la décision ou le contrôle à effectuer.",
    scope: "Vérifiez l’organisation et la couverture des données avant toute décision.",
    mistake: "Une licence, un rôle et une autorisation d’accès représentent trois informations distinctes.",
    example: "Pour examiner une invitation et sa capacité, ouvrez Invitations puis Licences utilisateurs.",
    helpPage: "Aide administration",
  },
  EN: {
    overview: "Control Plane",
    selector: "Administration section",
    helpTitle: (title: string) => `${title} help`,
    audience: "Authorized platform superadministrator.",
    when: "Choose the section for the decision or check you need to make.",
    scope: "Check the organization and data coverage before making a decision.",
    mistake: "A licence, a role, and an access permission are separate records.",
    example: "To check an invitation and capacity, open Invitations, then User licences.",
    helpPage: "Administration help",
  },
} as const;

// Retain the detailed localized help already supplied by each register.
// These sections complete the guidance that previously used a generic French fallback.
const customGuides: Readonly<Partial<Record<AdminSection, Record<Language, SectionGuide>>>> = {
  overview: {
    FR: { why: "Suivre l’administration de P6ONE au niveau plateforme.", contains: "Les quatre indicateurs résument les organisations, adhésions actives, abonnements actifs et règles d’accès enregistrées. Le registre détaille les licences par organisation.", actions: "Ouvrez une organisation dans le registre pour contrôler ses licences, puis utilisez le sélecteur pour accéder au registre de référence.", relations: "Vérifiez le contrat dans Abonnements et les licences réservées dans Invitations." },
    EN: { why: "Monitor P6ONE administration at platform level.", contains: "The four indicators summarize organizations, active memberships, active subscriptions and recorded access rules. The register details licences by organization.", actions: "Open an organization in the register to check its licences, then use the selector to reach the system of record.", relations: "Check the contract in Subscriptions and reserved licences in Invitations." },
  },
  analytics: {
    FR: { why: "Lire les indicateurs administratifs disponibles.", contains: "La couverture indique les sources consolidées. Le MRR, l’ARR et l’attrition nécessitent une source de facturation raccordée.", actions: "Vérifiez les limites de couverture avant d’interpréter un indicateur.", relations: "Retrouvez les contrats dans Abonnements et les événements autorisés dans Audit." },
    EN: { why: "Review available administrative indicators.", contains: "Coverage identifies the consolidated sources. MRR, ARR and churn require a connected billing source.", actions: "Check coverage before interpreting an indicator.", relations: "Use Subscriptions for contracts and Audit for authorized events." },
  },
  subscriptions: {
    FR: { why: "Vérifier les abonnements et les versions de plan en vigueur.", contains: "Le registre présente le plan, sa version, le cycle et l’état du contrat.", actions: "Ouvrez une ligne pour lire son plan exact. Les actions proposées permettent de changer le plan interne ou son cycle après confirmation, avec contrôle des limites et sans paiement.", relations: "L’historique reste consultable dans Audit. Les capacités figurent dans Licences utilisateurs." },
    EN: { why: "Check current subscriptions and plan versions.", contains: "The register shows the plan, its version, billing cycle and contract status.", actions: "Open a row to review its exact plan. Available actions change the internal plan or cycle after confirmation and limit checks, without triggering payment.", relations: "History remains available in Audit. Capacity is shown in User licences." },
  },
  plans: {
    FR: { why: "Comparer les versions et les conditions des plans.", contains: "Le catalogue indique les prix, bénéfices, limites et conditions des versions disponibles.", actions: "Vérifiez la version et sa période de validité avant une comparaison.", relations: "Relisez la version réellement souscrite dans Abonnements." },
    EN: { why: "Compare plan versions and terms.", contains: "The catalogue shows prices, benefits, limits and terms for the available versions.", actions: "Check the version and its effective dates before comparing plans.", relations: "Review the actual subscribed version in Subscriptions." },
  },
  settings: {
    FR: { why: "Consulter les informations de configuration disponibles.", contains: "Les valeurs affichées appartiennent au périmètre administratif autorisé.", actions: "Confirmez la référence de l’organisation avant de consulter son dossier.", relations: "Retrouvez la fiche de référence dans Entreprises." },
    EN: { why: "Review available configuration information.", contains: "Displayed values belong to the authorized administrative scope.", actions: "Confirm the organization reference before opening its record.", relations: "Use Organizations for the authoritative record." },
  },
  integrations: {
    FR: { why: "Vérifier la disponibilité des intégrations.", contains: "L’état de couverture indique si une source est disponible pour cette session.", actions: "Vérifiez le raccordement avant de vous appuyer sur les données d’une intégration.", relations: "Consultez Paramètres pour les informations de configuration disponibles." },
    EN: { why: "Check integration availability.", contains: "Coverage shows whether a source is available for this session.", actions: "Verify the connection before relying on integration data.", relations: "Use Settings for available configuration information." },
  },
  help: {
    FR: { why: "Se repérer dans l’administration plateforme.", contains: "Le sélecteur conserve l’accès à chaque section et à son adresse directe.", actions: "Sélectionnez une rubrique, puis ouvrez son aide contextuelle pour vérifier les données, actions et limites propres à ce registre.", relations: `Consultez le ${copy.FR.overview.toLowerCase()} pour la synthèse, puis ouvrez le registre lié à votre besoin.` },
    EN: { why: "Find your way around platform administration.", contains: "The selector provides access to each section and its direct address.", actions: "Choose a section, then open its contextual help to check that register’s data, actions and limits.", relations: "Start with Control Plane for the overview, then open the relevant register." },
  },
};

export function adminPlatformOverviewLabel(language: Language) {
  return copy[language].overview;
}

export function adminPlatformSectionItems(language: Language, scope: AdminScope = "platform") {
  return adminSections(scope).map(({ key, label, group }) => ({
    key,
    label: scope === "platform" && key === "overview" ? adminPlatformOverviewLabel(language)
      : language === "EN" ? adminSectionLabelsEn[key] : scope === "platform" && key === "analytics" ? "Analyses administratives" : label,
    group: language === "EN" ? groupLabelsEn[group] : group,
  }));
}

export function adminPlatformHelp(section: AdminSection, title: string, language: Language, inherited: SectionGuide) {
  const labels = copy[language];
  const guide = customGuides[section]?.[language] ?? inherited;
  const content: PageHelpContent = {
    objective: guide.why,
    audience: [labels.audience],
    whenToUse: [labels.when],
    whyItMatters: labels.scope,
    howToRead: [guide.contains],
    recommendedActions: [guide.actions],
    otherModuleImpact: [guide.relations],
    commonMistakes: [labels.mistake],
    practicalExample: labels.example,
  };
  return { title: section === "help" ? labels.helpPage : labels.helpTitle(title), content };
}

export function AdminPlatformSectionSelector({ section, language, scope = "platform", hrefForSection }: Readonly<{
  section: AdminSection;
  language: Language;
  scope?: AdminScope;
  hrefForSection: (key: AdminSection) => string;
}>) {
  const router = useRouter();
  const label = copy[language].selector;
  return <nav aria-label={label} data-admin-section-selector={scope} data-platform-admin-workflow={scope === "platform" ? "" : undefined}>
    <P6WorkflowSelector items={adminPlatformSectionItems(language, scope)} value={section} label={label} presentation="select"
      onChange={key => router.push(hrefForSection(key))}/>
  </nav>;
}
