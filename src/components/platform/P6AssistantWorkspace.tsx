'use client';

import {P6PageHeader, P6PageShell} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {P6AssistantPreparation} from '@/components/platform/P6AssistantPreparation';

export function P6AssistantWorkspace({orgId}: {orgId: string}) {
  const english = useP6SelectorLanguage() === 'EN';

  return (
    <P6PageShell composition={{
      header: <P6PageHeader
        title="P6ONE AI"
        description={english
          ? 'Review authorized business sources with Pulse. Model-generated responses are unavailable.'
          : 'Consultez les sources métier autorisées avec Pulse. Les réponses générées par un modèle sont indisponibles.'}
      />,
    }}>
      <P6AssistantPreparation orgId={orgId} />
    </P6PageShell>
  );
}
