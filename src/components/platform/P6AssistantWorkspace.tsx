'use client';

import {useEffect} from 'react';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';

import DocumentToolsPage from '@/components/platform/DocumentToolsPage';
import {P6PageHeader,P6PageShell} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {P6AssistantPreparation} from '@/components/platform/P6AssistantPreparation';

export function P6AssistantWorkspace({params}: {params: Promise<{orgId: string}>}) {
  return <DocumentToolsPage params={params} mode="automations" />;
}

export function P6DocumentAutomationWorkspace({orgId}: {orgId: string}) {
  const english = useP6SelectorLanguage() === 'EN';
  return <P6PageShell composition={{
    header: <P6PageHeader
      title={english ? 'Document automations' : 'Automatisations documentaires'}
      description={english
        ? 'Prepare a search or review and open its authorized source.'
        : 'Préparez une recherche ou une revue et ouvrez sa source autorisée.'}
    />,
  }}>
    <P6AssistantPreparation orgId={orgId}/>
  </P6PageShell>;
}

export function P6LegacyAutomationRedirect({destination}: {destination: string}) {
  const english = useP6SelectorLanguage() === 'EN';

  useEffect(() => {
    // The legacy segment has its own module layout. A document navigation
    // mounts the canonical workspace without reusing that streaming tree.
    window.location.replace(destination);
  }, [destination]);

  return <P6PageShell>
    <P6PageHeader title={english ? 'Document automations' : 'Automatisations documentaires'}/>
    <a href={destination} className={goldenSecondaryButtonClassName}>
      {english ? 'Open the workspace' : 'Ouvrir l’espace de travail'}
    </a>
  </P6PageShell>;
}
