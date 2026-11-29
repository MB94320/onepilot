export const ovhDemoOrigin = 'https://p6one-qa.test:8443';

const demoOrganizations = {
  'asteria-industries': 'd3600000-0000-4000-8001-000000000000',
  'nexa-conseil': 'd3600000-0000-4000-8002-000000000000',
  'orion-freelance': 'd3600000-0000-4000-8003-000000000000',
} as const;

export type FounderDemoSlug = keyof typeof demoOrganizations;

export function isOvhDemo(env: Readonly<Record<string, string | undefined>>, host: string | null) {
  return host === 'p6one-qa.test:8443'
    && env.NODE_ENV === 'production'
    && !env.NETLIFY && !env.VERCEL && !env.VERCEL_ENV
    && env.NEXT_PUBLIC_P6ONE_DEMO_ORIGIN === ovhDemoOrigin
    && env.NEXT_PUBLIC_SUPABASE_URL === 'https://rstazhtzkfftspusooqc.supabase.co';
}

export function isBoundDemoTenant(tenant: { id: string; slug: string }): tenant is { id: string; slug: FounderDemoSlug } {
  return Object.hasOwn(demoOrganizations, tenant.slug) && demoOrganizations[tenant.slug as FounderDemoSlug] === tenant.id;
}


const scenarioLinks = {
  'asteria-industries': [
    { key: 'scenario-risk', module: 'quality', label: 'Registre et matrice des risques', labelEn: 'Risk register and matrix', href: '/qualite/risques' },
    { key: 'scenario-action', module: 'quality', label: 'Actions Qualité', labelEn: 'Quality actions', href: '/qualite/actions' },
    { key: 'scenario-pilotage', module: 'pilotage', label: 'Pilotage', labelEn: 'Executive dashboard', href: '/pilotage?pilotage_project=d6165811-4fe4-43ee-ac8c-1c5210642d9d' },
  ],
  'nexa-conseil': [
    { key: 'scenario-resources', module: 'resources', label: 'Annuaire RH', labelEn: 'HR directory', href: '/rh/ressources' },
    { key: 'scenario-skills', module: 'resources', label: 'Compétences', labelEn: 'Skills', href: '/rh/competences' },
    { key: 'scenario-staffing', module: 'projects', label: 'Ressources et Staffing du projet', labelEn: 'Project resources and staffing', href: '/projects/0678dde3-ffd2-4134-b06c-e4d64391151d/ressources?capacity_from=2027-03-01&capacity_to=2027-03-05' },
    { key: 'scenario-time', module: 'resources', label: 'Pointages', labelEn: 'Time entries', href: '/rh/pointage' },
    { key: 'scenario-finance', module: 'finance', label: 'Finance', labelEn: 'Finance', href: '/finance' },
    { key: 'scenario-pilotage', module: 'pilotage', label: 'Pilotage', labelEn: 'Executive dashboard', href: '/pilotage?pilotage_project=7fdf2ecd-818e-498c-89c1-123f42bbd7da&pilotage_year=2026&time_cost_month=2026-11' },
  ],
  'orion-freelance': [
    { key: 'scenario-project', module: 'projects', label: 'Projet PRJ-2026-003', labelEn: 'Project PRJ-2026-003', href: '/projects/7d742bab-ff91-44ba-ab53-548b9ef2ee19' },
    { key: 'scenario-documents', module: 'documents', label: 'Bibliothèque GED', labelEn: 'Document library', href: '/documents/bibliotheque' },
    { key: 'scenario-invoicing', module: 'finance', label: 'Facturation', labelEn: 'Invoicing', href: '/finance/facturation' },
    { key: 'scenario-collections', module: 'finance', label: 'Recouvrement', labelEn: 'Collections', href: '/finance/recouvrement' },
  ],
} as const;

export function founderDemoModuleLinks(tenant: FounderDemoSlug, allowedModules: readonly string[]) {
  return scenarioLinks[tenant].filter(link => allowedModules.includes(link.module));
}
