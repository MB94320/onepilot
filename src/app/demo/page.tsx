import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import AppShell from '@/components/layout/AppShell';
import { DemoHome } from '@/components/platform/DemoHome';
import { founderDemoModuleLinks, isBoundDemoTenant, isOvhDemo } from '@/lib/server/auth/founderDemoReference';
import { createClient } from '@/lib/supabase/server';
import { visibleBusinessNavigation } from '@/lib/business/navigation';
import { getUiContext } from '@/lib/server/auth/uiContext';
import { accessibleDemoTenants, canOpenPrivateDemo, privateDemoForHost, selectedDemoTenant } from '@/lib/server/auth/privateDemo';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function DemoPage({ searchParams }: {
  searchParams: Promise<{ organization?: string | string[] }>;
}) {
  const host = (await headers()).get('host');
  const deployment = privateDemoForHost(process.env, host);
  if (!deployment) notFound();
  const context = await getUiContext();
  if (!context) redirect('/login?next=%2Fdemo');
  if (!canOpenPrivateDemo(deployment, context)) redirect('/access-denied?code=ROLE_DENIED');

  if (deployment.mode === 'entry') {
    return <AppShell title="P6ONE SaaS"><DemoHome tenants={[]} externalEntry={`${deployment.demoOrigin}/demo`} /></AppShell>;
  }

  const ovh = isOvhDemo(process.env, host);
  const visibleTenants = accessibleDemoTenants(context.tenants);
  const tenants = ovh ? visibleTenants.filter(isBoundDemoTenant) : visibleTenants;
  const { organization } = await searchParams;
  const selected = selectedDemoTenant(tenants, organization);
  if (organization !== undefined && !selected) redirect('/access-denied?code=ROLE_DENIED');

  const scopedContext = selected ? await getUiContext(selected.id) : null;
  if (selected && !scopedContext) redirect('/login?next=%2Fdemo');
  let destinations: { key: string; label: string; labelEn?: string; href: string | null }[] =
    scopedContext ? visibleBusinessNavigation(scopedContext.allowedModules) : [];

  if (ovh && context.isFounder && selected && scopedContext && isBoundDemoTenant(selected)) {
    const db = await createClient();
    const assurance = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance.error || assurance.data?.currentLevel !== 'aal2') {
      redirect('/login?mfa=required&next=' + encodeURIComponent('/demo?organization=' + selected.slug));
    }
    destinations = founderDemoModuleLinks(selected.slug, scopedContext.allowedModules);
  }

  return <AppShell title="P6ONE SaaS"><DemoHome tenants={tenants} selected={selected} destinations={destinations} /></AppShell>;
}
