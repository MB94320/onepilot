import { useP6SelectorLanguage } from "../../components/p6/p6SelectorLanguage.ts";
import type { LanguageCode } from "../../config/translations.ts";

export const SHELL_MODULE_KEYS = [
  "home",
  "pilotage",
  "commerce",
  "projects",
  "resources",
  "quality",
  "finance",
  "documents",
  "ai",
] as const;

export type ShellModuleKey = (typeof SHELL_MODULE_KEYS)[number];
export type ShellLanguage = Extract<LanguageCode, "FR" | "EN">;

export const SHELL_LOCAL_ROUTE_KEYS = [
  "/dashboard",
  "/pilotage",
  "/pilotage/rapports",
  "/pilotage/objectifs",
  "/pilotage/acces-partage",
  "/commerce",
  "/commerce/tiers",
  "/commerce/workflow",
  "/avant-vente",
  "/commandes",
  "/commerce/previsions",
  "/projects",
  "/projects/overview",
  "/projects/workflow",
  "/projects/gantt",
  "/projects/timeline",
  "/projects/performance",
  "/rh",
  "/rh/architecture",
  "/rh/ressources",
  "/rh/absences",
  "/rh/charge",
  "/rh/temps-activites",
  "/rh/competences",
  "/rh/recrutement",
  "/rh/onboarding",
  "/rh/entretiens",
  "/rh?rh.tab=analytics",
  "/rh/audit",
  "/qualite",
  "/qualite/actions",
  "/qualite/risques",
  "/qualite/livrables",
  "/qualite/non-conformite",
  "/qualite/audit",
  "/qualite/documents",
  "/finance",
  "/finance/marges",
  "/finance/facturation",
  "/finance/tresorerie",
  "/finance/recouvrement",
  "/finance/notes-de-frais",
  "/documents",
  "/documents/bibliotheque",
  "/documents/modeles",
  "/documents/processus",
  "/documents/partages",
  "/documents/automatisations",
] as const;

export type ShellLocalRoute = (typeof SHELL_LOCAL_ROUTE_KEYS)[number];
export type ResourcePrimaryRoute =
  | "/rh"
  | "/rh/onboarding"
  | "/rh/ressources"
  | "/rh/charge"
  | "/rh/temps-activites"
  | "/rh/competences"
  | "/rh?rh.tab=analytics"
  | "/rh/audit";
export type ResourceSecondaryRoute =
  | "/rh/recrutement"
  | "/rh/onboarding"
  | "/rh/entretiens"
  | "/rh/ressources"
  | "/rh/architecture"
  | "/rh/temps-activites"
  | "/rh/absences";

export const APP_NAV_ROUTES = [
  "/",
  "/dashboard",
  "/projects",
  "/tasks",
  "/access-denied",
] as const;

export type ShellCopy = Readonly<{
  language: ShellLanguage;
  modules: Readonly<Record<ShellModuleKey, string>>;
  platformHome: Readonly<{
    description: string;
    organizations: string;
    organization: string;
    openOrganization: string;
    scope: string;
    demo: string;
  }>;
  sidebar: Readonly<{
    closeNavigation: string;
    mainNavigation: string;
    p6oneHome: string;
    collapseNavigation: string;
    expandNavigation: string;
    modules: string;
    platformView: string;
    goldenCatalogue: string;
    userSpace: string;
    help: string;
    profile: string;
    administration: string;
    organizationAdministration: string;
    platformAdministration: string;
  }>;
  topbar: Readonly<{
    platformView: string;
    goldenCatalogue: string;
    platformAdministration: string;
    organizationAdministration: string;
    profile: string;
    help: string;
    home: string;
    personalView: string;
    unknownUser: string;
    missingEmail: string;
    openNavigation: string;
    breadcrumb: string;
    openDestination: string;
    authorizedSearch: string;
    searchResults: string;
    closeSearch: string;
    closeNotifications: string;
    enableDarkTheme: string;
    enableLightTheme: string;
    openUserMenu: string;
    subscriptionAccess: string;
    preferences: string;
    security: string;
    privacy: string;
    sessions: string;
    organization: string;
  }>;
  localNavigation: Readonly<{
    navigation: string;
    chooseSection: string;
    resourceWorkflows: string;
    routeLabels: Readonly<Record<ShellLocalRoute, string>>;
    resourcePrimaryLabels: Readonly<Record<ResourcePrimaryRoute, string>>;
    resourceSecondaryLabels: Readonly<Record<ResourceSecondaryRoute, string>>;
  }>;
  appNav: Readonly<{
    routeLabels: Readonly<Record<(typeof APP_NAV_ROUTES)[number], string>>;
    connected: string;
    disconnected: string;
    unknownUser: string;
    logout: string;
    login: string;
  }>;
  tenantSwitcher: Readonly<{
    accessContextUnavailable: string;
    switchingContext: string;
    loadingOrganizationContext: string;
    inaccessibleOrganization: string;
    backToMySpace: string;
    contextUnavailable: string;
    loadingContext: string;
    activeOrganization: string;
    platformView: string;
    chooseOrganization: string;
  }>;
}>;

const fr = {
  platformHome: {
    description: "Espace réservé au Founder et aux superadministrateurs. Aucune organisation n’est active.",
    organizations: "Organisations",
    organization: "Organisation",
    openOrganization: "Ouvrir l’organisation",
    scope: "Choisissez une organisation pour travailler dans son périmètre. L’administration plateforme reste globale.",
    demo: "Démonstration 360°",
  },
  language: "FR",
  modules: {
    home: "Accueil",
    pilotage: "Pilotage",
    commerce: "Commerce",
    projects: "Projets",
    resources: "Ressources humaines",
    quality: "Qualité & risques",
    finance: "Finance",
    documents: "Documents / GED",
    ai: "P6ONE AI",
  },
  sidebar: {
    closeNavigation: "Fermer la navigation",
    mainNavigation: "Navigation principale",
    p6oneHome: "Accueil P6ONE SaaS",
    collapseNavigation: "Réduire la navigation",
    expandNavigation: "Développer la navigation",
    modules: "Modules",
    platformView: "Vue plateforme",
    goldenCatalogue: "Catalogue Golden",
    userSpace: "Espace utilisateur",
    help: "Aide",
    profile: "Profil",
    administration: "Administration",
    organizationAdministration: "Administration de l’organisation",
    platformAdministration: "Administration plateforme",
  },
  topbar: {
    platformView: "Vue plateforme",
    goldenCatalogue: "Catalogue Golden",
    platformAdministration: "Administration plateforme",
    organizationAdministration: "Administration de l’organisation",
    profile: "Profil",
    help: "Aide",
    home: "Accueil",
    personalView: "Vue personnelle",
    unknownUser: "Utilisateur P6ONE SaaS",
    missingEmail: "Adresse non renseignée",
    openNavigation: "Ouvrir la navigation",
    breadcrumb: "Fil d’Ariane",
    openDestination: "Ouvrir",
    authorizedSearch: "Rechercher une page autorisée",
    searchResults: "Pages autorisées trouvées",
    closeSearch: "Fermer la recherche",
    closeNotifications: "Fermer les notifications",
    enableDarkTheme: "Activer le thème sombre",
    enableLightTheme: "Activer le thème clair",
    openUserMenu: "Ouvrir le menu du profil",
    subscriptionAccess: "Abonnement & accès",
    preferences: "Préférences",
    security: "Sécurité",
    privacy: "Confidentialité",
    sessions: "Sessions",
    organization: "Organisation",
  },
  localNavigation: {
    navigation: "Navigation",
    chooseSection: "Choisir une section",
    resourceWorkflows: "Sous-workflows Ressources",
    routeLabels: {
      "/dashboard": "Tableau de bord",
      "/pilotage": "Tableau de bord",
      "/pilotage/rapports": "Rapports",
      "/pilotage/objectifs": "Objectifs",
      "/pilotage/acces-partage": "Accès & partage",
      "/commerce": "Cockpit",
      "/commerce/tiers": "Organisations & contacts",
      "/commerce/workflow": "Opportunités & AVV",
      "/avant-vente": "Offres & devis",
      "/commandes": "Commandes & contrats",
      "/commerce/previsions": "Prévisions",
      "/projects": "Portefeuille",
      "/projects/overview": "Cockpit",
      "/projects/workflow": "Exécution & revues",
      "/projects/gantt": "Planning",
      "/projects/timeline": "Timeline",
      "/projects/performance": "Performance",
      "/rh": "Vue d’ensemble RH",
      "/rh/architecture": "Architecture RH",
      "/rh/ressources": "Ressources",
      "/rh/absences": "Absences & congés",
      "/rh/charge": "Staffing & capacité",
      "/rh/temps-activites": "Temps & activités",
      "/rh/competences": "Compétences",
      "/rh/recrutement": "Recrutement",
      "/rh/onboarding": "Onboarding",
      "/rh/entretiens": "Entretiens & objectifs",
      "/rh?rh.tab=analytics": "Analyses",
      "/rh/audit": "Audit RH",
      "/qualite": "Vue d’ensemble",
      "/qualite/actions": "Actions",
      "/qualite/risques": "Risques",
      "/qualite/livrables": "Livrables",
      "/qualite/non-conformite": "Non-conformités",
      "/qualite/audit": "Audits",
      "/qualite/documents": "Procédures & preuves",
      "/finance": "Vue financière",
      "/finance/marges": "Valorisation & marges",
      "/finance/facturation": "Facturation",
      "/finance/tresorerie": "Trésorerie",
      "/finance/recouvrement": "Relances & recouvrement",
      "/finance/notes-de-frais": "Notes de frais",
      "/documents": "Vue d’ensemble",
      "/documents/bibliotheque": "Bibliothèque & PDF",
      "/documents/modeles": "Modèles",
      "/documents/processus": "Processus",
      "/documents/partages": "Partages",
      "/documents/automatisations": "Automatisations documentaires",
    },
    resourcePrimaryLabels: {
      "/rh": "Vue d’ensemble",
      "/rh/onboarding": "Parcours RH",
      "/rh/ressources": "Ressources",
      "/rh/charge": "Staffing & capacité",
      "/rh/temps-activites": "Temps & absences",
      "/rh/competences": "Compétences",
      "/rh?rh.tab=analytics": "Analyses",
      "/rh/audit": "Audit RH",
    },
    resourceSecondaryLabels: {
      "/rh/recrutement": "Recrutement",
      "/rh/onboarding": "Onboarding",
      "/rh/entretiens": "Entretiens & objectifs",
      "/rh/ressources": "Ressources",
      "/rh/architecture": "Référentiels & organisation",
      "/rh/temps-activites": "Temps",
      "/rh/absences": "Absences",
    },
  },
  appNav: {
    routeLabels: {
      "/": "Accueil",
      "/dashboard": "Tableau de bord",
      "/projects": "Projets",
      "/tasks": "Tâches",
      "/access-denied": "Accès refusé",
    },
    connected: "Connecté",
    disconnected: "Non connecté",
    unknownUser: "Utilisateur",
    logout: "Déconnexion",
    login: "Connexion",
  },
  tenantSwitcher: {
    accessContextUnavailable: "Contexte d’accès indisponible.",
    switchingContext: "Changement de contexte…",
    loadingOrganizationContext: "Chargement du contexte organisation…",
    inaccessibleOrganization: "Cette organisation n’est pas accessible.",
    backToMySpace: "Revenir à mon espace",
    contextUnavailable: "Contexte indisponible",
    loadingContext: "Chargement du contexte…",
    activeOrganization: "Organisation active",
    platformView: "Vue plateforme",
    chooseOrganization: "Choisir une organisation",
  },
} as const satisfies ShellCopy;

const en = {
  platformHome: {
    description: "Reserved for the Founder and super administrators. No organization is active.",
    organizations: "Organizations",
    organization: "Organization",
    openOrganization: "Open organization",
    scope: "Select an organization to work within its scope. Platform administration remains global.",
    demo: "360° demonstration",
  },
  language: "EN",
  modules: {
    home: "Home",
    pilotage: "Management",
    commerce: "Sales",
    projects: "Projects",
    resources: "Human resources",
    quality: "Quality & risk",
    finance: "Finance",
    documents: "Documents / DMS",
    ai: "P6ONE AI",
  },
  sidebar: {
    closeNavigation: "Close navigation",
    mainNavigation: "Main navigation",
    p6oneHome: "P6ONE SaaS home",
    collapseNavigation: "Collapse navigation",
    expandNavigation: "Expand navigation",
    modules: "Modules",
    platformView: "Platform view",
    goldenCatalogue: "Golden catalogue",
    userSpace: "User space",
    help: "Help",
    profile: "Profile",
    administration: "Administration",
    organizationAdministration: "Organization administration",
    platformAdministration: "Platform administration",
  },
  topbar: {
    platformView: "Platform view",
    goldenCatalogue: "Golden catalogue",
    platformAdministration: "Platform administration",
    organizationAdministration: "Organization administration",
    profile: "Profile",
    help: "Help",
    home: "Home",
    personalView: "Personal view",
    unknownUser: "P6ONE SaaS user",
    missingEmail: "Email address not provided",
    openNavigation: "Open navigation",
    breadcrumb: "Breadcrumb",
    openDestination: "Open",
    authorizedSearch: "Search an authorized page",
    searchResults: "Matching authorized pages",
    closeSearch: "Close search",
    closeNotifications: "Close notifications",
    enableDarkTheme: "Enable dark theme",
    enableLightTheme: "Enable light theme",
    openUserMenu: "Open profile menu",
    subscriptionAccess: "Subscription & access",
    preferences: "Preferences",
    security: "Security",
    privacy: "Privacy",
    sessions: "Sessions",
    organization: "Organization",
  },
  localNavigation: {
    navigation: "Navigation",
    chooseSection: "Choose a section",
    resourceWorkflows: "Resource workflows",
    routeLabels: {
      "/dashboard": "Dashboard",
      "/pilotage": "Dashboard",
      "/pilotage/rapports": "Reports",
      "/pilotage/objectifs": "Objectives",
      "/pilotage/acces-partage": "Access & sharing",
      "/commerce": "Cockpit",
      "/commerce/tiers": "Organizations & contacts",
      "/commerce/workflow": "Opportunities & presales",
      "/avant-vente": "Offers & quotes",
      "/commandes": "Orders & contracts",
      "/commerce/previsions": "Forecasts",
      "/projects": "Portfolio",
      "/projects/overview": "Cockpit",
      "/projects/workflow": "Execution & reviews",
      "/projects/gantt": "Planning",
      "/projects/timeline": "Timeline",
      "/projects/performance": "Performance",
      "/rh": "HR overview",
      "/rh/architecture": "HR architecture",
      "/rh/ressources": "Resources",
      "/rh/absences": "Leave & absences",
      "/rh/charge": "Staffing & capacity",
      "/rh/temps-activites": "Time & activities",
      "/rh/competences": "Skills",
      "/rh/recrutement": "Recruitment",
      "/rh/onboarding": "Onboarding",
      "/rh/entretiens": "Reviews & objectives",
      "/rh?rh.tab=analytics": "Analytics",
      "/rh/audit": "HR audit",
      "/qualite": "Overview",
      "/qualite/actions": "Actions",
      "/qualite/risques": "Risks",
      "/qualite/livrables": "Deliverables",
      "/qualite/non-conformite": "Non-conformities",
      "/qualite/audit": "Audits",
      "/qualite/documents": "Procedures & evidence",
      "/finance": "Financial overview",
      "/finance/marges": "Valuation & margins",
      "/finance/facturation": "Billing",
      "/finance/tresorerie": "Cash management",
      "/finance/recouvrement": "Collections & reminders",
      "/finance/notes-de-frais": "Expenses",
      "/documents": "Overview",
      "/documents/bibliotheque": "Library & PDF",
      "/documents/modeles": "Templates",
      "/documents/processus": "Processes",
      "/documents/partages": "Sharing",
      "/documents/automatisations": "Document automations",
    },
    resourcePrimaryLabels: {
      "/rh": "Overview",
      "/rh/onboarding": "HR journey",
      "/rh/ressources": "Resources",
      "/rh/charge": "Staffing & capacity",
      "/rh/temps-activites": "Time & leave",
      "/rh/competences": "Skills",
      "/rh?rh.tab=analytics": "Analytics",
      "/rh/audit": "HR audit",
    },
    resourceSecondaryLabels: {
      "/rh/recrutement": "Recruitment",
      "/rh/onboarding": "Onboarding",
      "/rh/entretiens": "Reviews & objectives",
      "/rh/ressources": "Resources",
      "/rh/architecture": "References & organization",
      "/rh/temps-activites": "Time",
      "/rh/absences": "Leave",
    },
  },
  appNav: {
    routeLabels: {
      "/": "Home",
      "/dashboard": "Dashboard",
      "/projects": "Projects",
      "/tasks": "Tasks",
      "/access-denied": "Access denied",
    },
    connected: "Signed in",
    disconnected: "Signed out",
    unknownUser: "User",
    logout: "Log out",
    login: "Sign in",
  },
  tenantSwitcher: {
    accessContextUnavailable: "Access context unavailable.",
    switchingContext: "Switching context…",
    loadingOrganizationContext: "Loading organization context…",
    inaccessibleOrganization: "This organization is not accessible.",
    backToMySpace: "Back to my workspace",
    contextUnavailable: "Context unavailable",
    loadingContext: "Loading context…",
    activeOrganization: "Active organization",
    platformView: "Platform view",
    chooseOrganization: "Choose an organization",
  },
} as const satisfies ShellCopy;

const copies: Readonly<Record<ShellLanguage, ShellCopy>> = { FR: fr, EN: en };

export function resolveShellLanguage(language: LanguageCode): ShellLanguage {
  return language === "EN" ? "EN" : "FR";
}

export function getShellCopy(language: LanguageCode): ShellCopy {
  return copies[resolveShellLanguage(language)];
}

export function getShellModuleLabel(
  copy: ShellCopy,
  key: string,
  fallback: string,
): string {
  return key in copy.modules
    ? copy.modules[key as ShellModuleKey]
    : fallback;
}

export function getShellRouteLabel(
  copy: ShellCopy,
  href: string,
  fallback: string,
): string {
  return href in copy.localNavigation.routeLabels
    ? copy.localNavigation.routeLabels[href as ShellLocalRoute]
    : fallback;
}

export function getShellRecentRouteLabel(copy: ShellCopy, path: string, fallback: string): string {
  const exact = getShellRouteLabel(copy, path, '');
  if (exact) return exact;
  const nearest = SHELL_LOCAL_ROUTE_KEYS.filter(route => path.startsWith(route + '/'))
    .sort((first, second) => second.length - first.length)[0];
  return nearest ? getShellRouteLabel(copy, nearest, fallback) : fallback;
}

export function getResourcePrimaryLabel(
  copy: ShellCopy,
  href: string,
  fallback: string,
): string {
  return href in copy.localNavigation.resourcePrimaryLabels
    ? copy.localNavigation.resourcePrimaryLabels[href as ResourcePrimaryRoute]
    : fallback;
}

export function getResourceSecondaryLabel(
  copy: ShellCopy,
  href: string,
  fallback: string,
): string {
  return href in copy.localNavigation.resourceSecondaryLabels
    ? copy.localNavigation.resourceSecondaryLabels[href as ResourceSecondaryRoute]
    : fallback;
}

export function useShellLanguage(): LanguageCode {
  return useP6SelectorLanguage();
}
