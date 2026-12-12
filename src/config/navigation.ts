import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BarChart3,
  BookOpenCheck,
  Boxes,
  BriefcaseBusiness,
  Building2,
  CreditCard,
  CalendarCheck2,
  CalendarDays,
  ChartNoAxesCombined,
  CircleDollarSign,
  ClipboardCheck,
  ClipboardList,
  ContactRound,
  FileCheck2,
  FileClock,
  FileSearch,
  Files,
  FolderKanban,
  GraduationCap,
  HandCoins,
  Landmark,
  LayoutDashboard,
  ListChecks,
  Network,
  PackageCheck,
  ReceiptText,
  Route,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  WalletCards,
} from "lucide-react";

export type NavigationChapter = {
  id: string;
  label: string;
  href: string;
  icon?: LucideIcon;
  keywords?: string[];
  exact?: boolean;
};

export type NavigationSection = {
  id: string;
  label: string;
  icon: LucideIcon;
  accent:
    | "indigo"
    | "violet"
    | "emerald"
    | "amber"
    | "rose"
    | "cyan"
    | "slate";
  chapters: NavigationChapter[];
};

const navigationSectionsBase: NavigationSection[] = [
  {
    id: "pilotage",
    label: "Pilotage",
    icon: LayoutDashboard,
    accent: "indigo",
    chapters: [
      {
        id: "dashboard",
        label: "Tableau de bord",
        href: "/pilotage",
        icon: ChartNoAxesCombined,
        exact: true,
        keywords: [
          "accueil",
          "kpi",
          "direction",
          "exécutif",
        ],
      },
      {
        id: "reports",
        label: "Rapports",
        href: "/pilotage/rapports",
        icon: BarChart3,
        exact: true,
        keywords: [
          "reporting",
          "analyse",
          "indicateurs",
        ],
      },
      {
        id: "objectives",
        label: "Objectifs",
        href: "/pilotage/objectifs",
        icon: Target,
        exact: true,
        keywords: [
          "okr",
          "performance",
          "cibles",
        ],
      },
      {
        id: "access-sharing",
        label: "Accès & partage",
        href: "/pilotage/acces-partage",
        icon: ShieldCheck,
        exact: true,
        keywords: [
          "droits",
          "habilitations",
          "partage",
          "permissions",
        ],
      },
    ],
  },
  {
    id: "commerce",
    label: "Commerce",
    icon: TrendingUp,
    accent: "violet",
    chapters: [
      {id:'commerce-workflow',label:'Opportunités & AVV',href:'/commerce/workflow',icon:ClipboardCheck,exact:true,keywords:['go no-go','qualification','checklists']},
      {
        id: "commerce-overview",
        label: "Vue d’ensemble",
        href: "/commerce",
        icon: LayoutDashboard,
        exact: true,
        keywords: ["commerce", "pilotage", "activité", "alertes"],
      },
      {
        id: "third-parties",
        label: "Tiers & contacts",
        href: "/commerce/tiers",
        icon: ContactRound,
        exact: true,
        keywords: [
          "prospects",
          "clients",
          "fournisseurs",
          "partenaires",
          "sous-traitants",
          "prestataires",
          "contacts",
        ],
      },
      {
        id: "avant-vente",
        label: "Avant-vente",
        href: "/avant-vente",
        icon: FileSearch,
        exact: true,
        keywords: [
          "offres",
          "devis",
          "propositions",
        ],
      },
      {
        id: "commandes",
        label: "Commandes",
        href: "/commandes",
        icon: PackageCheck,
        exact: true,
        keywords: [
          "bons de commande",
          "ventes",
          "achats",
        ],
      },
      {
        id: "forecast",
        label: "Prévisions commerciales",
        href: "/commerce/previsions",
        icon: Activity,
        exact: true,
        keywords: [
          "forecast",
          "pipeline",
          "probabilité",
        ],
      },
    ],
  },
  {
    id: "projects",
    label: "Projets",
    icon: FolderKanban,
    accent: "cyan",
    chapters: [
      {id:'projects-workflow',label:'Création & revues',href:'/projects/workflow',icon:ClipboardCheck,exact:true,keywords:['lancement','checklist','revue']},
      {
        id: "projects-overview",
        label: "Vue d’ensemble",
        href: "/projects/overview",
        icon: LayoutDashboard,
        exact: true,
        keywords: ["projets", "pilotage", "analyse", "alertes", "portefeuille"],
      },
      {
        id: "projects-list",
        label: "Portefeuille projets",
        href: "/projects",
        icon: BriefcaseBusiness,
        exact: true,
        keywords: [
          "portefeuille",
          "missions",
          "affaires",
        ],
      },
      {
        id: "timeline",
        label: "Timeline globale",
        href: "/projects/timeline",
        icon: Route,
        exact: true,
        keywords: [
          "planning",
          "jalons",
          "chronologie",
        ],
      },
      {
        id: "gantt",
        label: "Planification & Gantt",
        href: "/projects/gantt",
        icon: CalendarDays,
        exact: true,
        keywords: [
          "planning",
          "charge",
          "dates",
        ],
      },
      {
        id: "performance",
        label: "Performance projets",
        href: "/projects/performance",
        icon: BarChart3,
        exact: true,
        keywords: [
          "rentabilité",
          "marge",
          "avancement",
        ],
      },
    ],
  },
  {
    id: "hr",
    label: "Ressources humaines",
    icon: Users,
    accent: "emerald",
    chapters: [
      {
        id: "hr-overview",
        label: "Vue d’ensemble RH",
        href: "/rh",
        icon: LayoutDashboard,
        exact: true,
        keywords: [
          "rh",
          "effectifs",
          "indicateurs",
          "mouvements",
          "alertes",
          "pilotage",
        ],
      },
      {
        id: "hr-architecture",
        label: "Architecture RH",
        href: "/rh/architecture",
        icon: Network,
        exact: true,
        keywords: [
          "organisation",
          "organigramme",
          "sites",
          "services",
          "départements",
          "métiers",
          "fonctions",
          "référentiels",
        ],
      },
      {
        id: "hr-resources",
        label: "Ressources",
        href: "/rh/ressources",
        icon: Users,
        exact: true,
        keywords: [
          "collaborateurs",
          "salariés",
          "freelances",
        ],
      },
      {
        id: "hr-absences",
        label: "Absences & congés",
        href: "/rh/absences",
        icon: CalendarCheck2,
        exact: true,
        keywords: [
          "congés",
          "maladie",
          "validation",
        ],
      },
      {
        id: "hr-workload",
        label: "Staffing & capacité",
        href: "/rh/charge",
        icon: Boxes,
        exact: true,
        keywords: [
          "plan de charge",
          "capacité",
          "affectations",
        ],
      },
      {
        id: "hr-time",
        label: "Temps & activités",
        href: "/rh/temps-activites",
        icon: FileClock,
        exact: true,
        keywords: [
          "temps",
          "pointages",
          "feuilles de temps",
        ],
      },
      {
        id: "hr-skills",
        label: "Compétences",
        href: "/rh/competences",
        icon: GraduationCap,
        exact: true,
        keywords: [
          "matrice",
          "formation",
          "talents",
        ],
      },
      {
        id: "hr-recruitment",
        label: "Recrutement",
        href: "/rh/recrutement",
        icon: Users,
        exact: true,
        keywords: ["candidats", "besoins", "entretiens recrutement", "propositions", "période essai"],
      },
      {
        id: "hr-onboarding",
        label: "Onboarding",
        href: "/rh/onboarding",
        icon: UserPlus,
        exact: true,
        keywords: [
          "intégration",
          "arrivée",
          "parcours",
        ],
      },
      {
        id: "hr-audit",
        label: "Audit RH",
        href: "/rh/audit",
        icon: ClipboardCheck,
        exact: true,
        keywords: ["audit RH", "questionnaire", "conformité"],
      },
      {
        id: "hr-interviews",
        label: "Entretiens & objectifs",
        href: "/rh/entretiens",
        icon: UserCheck,
        exact: true,
        keywords: [
          "évaluation",
          "objectifs",
          "carrière",
        ],
      },
    ],
  },
  {
    id: "quality",
    label: "Qualité & risques",
    icon: ShieldCheck,
    accent: "amber",
    chapters: [
      {
        id: "quality-overview",
        label: "Vue d’ensemble",
        href: "/qualite",
        icon: LayoutDashboard,
        exact: true,
        keywords: [
          "qualité",
          "pilotage",
          "indicateurs",
        ],
      },
      {
        id: "quality-actions",
        label: "Actions",
        href: "/qualite/actions",
        icon: ListChecks,
        exact: true,
        keywords: [
          "actions",
          "capa",
          "preuves",
          "efficacité",
          "transverse",
        ],
      },
      {
        id: "risks",
        label: "Risques",
        href: "/qualite/risques",
        icon: ShieldCheck,
        exact: true,
        keywords: [
          "menaces",
          "opportunités",
          "criticité",
        ],
      },
      {
        id: "deliverables",
        label: "Livrables",
        href: "/qualite/livrables",
        icon: FileCheck2,
        exact: true,
        keywords: [
          "validation",
          "conformité",
          "documents",
        ],
      },
      {
        id: "non-conformities",
        label: "Non-conformités",
        href: "/qualite/non-conformite",
        icon: ClipboardList,
        exact: true,
        keywords: [
          "écarts",
          "incidents",
          "réclamations",
        ],
      },
      {
        id: "audits",
        label: "Audits",
        href: "/qualite/audit",
        icon: ClipboardCheck,
        exact: true,
        keywords: [
          "contrôle",
          "audit",
          "preuves",
        ],
      },
      {
        id: "quality-documents",
        label: "Procédures & preuves",
        href: "/qualite/documents",
        icon: BookOpenCheck,
        exact: true,
        keywords: [
          "procédures",
          "documentation",
          "preuves",
          "instructions",
        ],
      },
    ],
  },
  {
    id: "finance",
    label: "Finance",
    icon: CircleDollarSign,
    accent: "rose",
    chapters: [
      {
        id: "finance-overview",
        label: "Vue financière",
        href: "/finance",
        icon: LayoutDashboard,
        exact: true,
        keywords: [
          "finance",
          "pilotage",
          "résultats",
        ],
      },
      {
        id: "margins",
        label: "Valorisation & marges",
        href: "/finance/marges",
        icon: Scale,
        exact: true,
        keywords: [
          "rentabilité",
          "coûts",
          "marge",
        ],
      },
      {
        id: "billing",
        label: "Facturation",
        href: "/finance/facturation",
        icon: ReceiptText,
        exact: true,
        keywords: [
          "factures",
          "clients",
          "fournisseurs",
        ],
      },
      {
        id: "treasury",
        label: "Trésorerie",
        href: "/finance/tresorerie",
        icon: Landmark,
        exact: true,
        keywords: [
          "cash",
          "banque",
          "prévisions",
        ],
      },
      {
        id: "collections",
        label: "Relances & recouvrement",
        href: "/finance/recouvrement",
        icon: HandCoins,
        exact: true,
        keywords: [
          "impayés",
          "relances",
          "échéances",
        ],
      },
      {
        id: "expenses",
        label: "Notes de frais",
        href: "/finance/notes-de-frais",
        icon: WalletCards,
        exact: true,
        keywords: [
          "dépenses",
          "remboursements",
          "justificatifs",
        ],
      },
    ],
  },
  {
    id: "workspace",
    label: "Documents",
    icon: Files,
    accent: "slate",
    chapters: [
      {
        id: "documents-overview",
        label: "Vue d’ensemble",
        href: "/documents",
        icon: Files,
        exact: true,
        keywords: ["fichiers", "documents", "outils"],
      },
      {
        id: "document-library",
        label: "Bibliothèque & PDF",
        href: "/documents/bibliotheque",
        icon: BookOpenCheck,
        exact: true,
        keywords: ["pdf", "bibliothèque", "référentiel"],
      },
      {
        id: "document-templates",
        label: "Modèles",
        href: "/documents/modeles",
        icon: FileCheck2,
        exact: true,
        keywords: ["modèles", "trames", "versions"],
      },
      {
        id: "document-processes",
        label: "Processus",
        href: "/documents/processus",
        icon: Route,
        exact: true,
        keywords: ["processus", "procédures", "contrôles"],
      },
      {
        id: "document-sharing",
        label: "Partages",
        href: "/documents/partages",
        icon: UserCheck,
        exact: true,
        keywords: ["partage", "droits", "destinataires"],
      },
      {
        id: "automation",
        label: "Automatisations documentaires",
        href: "/documents/automatisations",
        icon: Sparkles,
        exact: true,
        keywords: [
          "workflow",
          "règles",
          "déclencheurs",
        ],
      },
    ],
  },
];

const navigationOrder = [
  "pilotage",
  "commerce",
  "projects",
  "hr",
  "quality",
  "finance",
  "workspace",
] as const;

export const navigationSections: NavigationSection[] = navigationOrder
  .map((sectionId) => navigationSectionsBase.find((section) => section.id === sectionId))
  .filter((section): section is NavigationSection => Boolean(section));

export const superAdminNavigation = {
  id: "administration",
  label: "Administration plateforme",
  href: "/admin",
};

export const administrationNavigationSection: NavigationSection = {
  id: "administration",
  label: "Administration plateforme",
  icon: ShieldCheck,
  accent: "slate",
  chapters: [
    { id: "admin-overview", label: "Vue d’ensemble", href: "/admin", icon: LayoutDashboard, exact: true },
    { id: "admin-organizations", label: "Organisations", href: "/admin/organisations", icon: Building2, exact: true },
    { id: "admin-users", label: "Utilisateurs & rôles", href: "/admin/utilisateurs", icon: Users, exact: true },
    { id: "admin-subscriptions", label: "Offres & abonnements", href: "/admin/abonnements", icon: CreditCard, exact: true },
    { id: "admin-security", label: "Sécurité & audit", href: "/admin/securite", icon: ShieldCheck, exact: true },
    { id: "admin-settings", label: "Paramétrage plateforme", href: "/admin/parametrage", icon: SlidersHorizontal, exact: true },
  ],
};
