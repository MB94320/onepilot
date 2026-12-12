'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { P6BusinessForm } from '@/components/p6/P6BusinessForm';
import { P6Button, P6CoverageNotice, P6Drawer, P6Loading } from '@/components/p6/P6Primitives';
import { P6SearchableSelect, type SearchableOption } from '@/components/p6/P6SearchableSelect';

type Translate = (fr: string, en: string) => string;
type Owner = { actionId: string; updatedAt: string; ownerId: string | null; ownerName: string | null };
type OwnerChoices = Owner & { people: { id: string; name: string; reference: string | null }[] };

function message(code: string | undefined, t: Translate) {
  switch (code) {
    case 'denied': return t('Votre session ne peut pas affecter cette action.', 'Your session cannot assign this action.');
    case 'ineligible': return t('Choisissez une ressource active de votre périmètre.', 'Choose an active person in your scope.');
    case 'immutable': return t('Cette action est terminée ou clôturée.', 'This action has been completed or closed.');
    case 'stale': return t('L’action a changé. Fermez puis rouvrez le tiroir avant d’affecter le responsable.',
      'This action changed. Close and reopen the drawer before assigning an owner.');
    default: return t('Le service d’affectation est indisponible.', 'The assignment service is unavailable.');
  }
}

async function request<T extends Owner>(url: string, action: string, t: Translate, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: 'no-store', ...options });
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.actionId !== action) throw new Error(message(result?.code, t));
  return result as T;
}

export default function HrAuditActionOwnerForm({ action, url, t, onClose, onSaved }: {
  action: { id: string; number: string; title: string }; url: string; t: Translate;
  onClose: () => void; onSaved: (owner: Owner) => void;
}) {
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [selected, setSelected] = useState<SearchableOption | null>(null);
  const normalized = search.trim();
  useEffect(() => {
    const timeout = setTimeout(() => setTerm(normalized), 300);
    return () => clearTimeout(timeout);
  }, [normalized]);

  // Keep the initially read revision. A later search never refreshes the revision of an edit.
  const owner = useQuery({
    queryKey: ['hr-audit-action-owner', url],
    queryFn: ({ signal }) => request<OwnerChoices>(url, action.id, t, { signal }),
    staleTime: Infinity, gcTime: 0, retry: false,
  });
  const searching = useQuery({
    queryKey: ['hr-audit-action-owner-search', url, term],
    queryFn: ({ signal }) => request<OwnerChoices>(
      `${url}&${new URLSearchParams({ search: term })}`, action.id, t, { signal },
    ),
    enabled: Boolean(owner.data) && term.length >= 2 && normalized === term,
    gcTime: 0, retry: false,
  });
  const options = normalized === term && term.length >= 2 && !searching.isError
    ? (searching.data?.people ?? []).map(({ id, name, reference }) => ({ value: id, label: name, reference: reference ?? undefined }))
    : [];
  const original = owner.data;
  const prior = original?.ownerId && original.ownerName ? { value: original.ownerId, label: original.ownerName } : undefined;
  const value = selected?.value ?? original?.ownerId ?? '';
  const canSave = Boolean(original && selected?.value && selected.value !== original.ownerId);
  const optionsLoading = normalized.length >= 2 && (term !== normalized || searching.isFetching);

  async function assign() {
    if (!original || !selected || !canSave) return;
    const updated = await request<Owner>(url, action.id, t, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownerId: selected.value, updatedAt: original.updatedAt }),
    });
    onSaved(updated);
  }

  return <P6Drawer title={t('Affecter un responsable', 'Assign an owner')}
    subtitle={`${action.number} · ${action.title}`} onClose={onClose}>
    {owner.isPending ? <P6Loading label={t('Chargement de l’action', 'Loading the action')} />
      : owner.isError ? <P6CoverageNotice title={t('Affectation indisponible', 'Assignment unavailable')} tone="warning"
        action={<P6Button onClick={() => void owner.refetch()}>{t('Réessayer', 'Retry')}</P6Button>}>{owner.error.message}</P6CoverageNotice>
      : <P6BusinessForm dirty={canSave} valid={canSave} onSave={assign} onCancel={onClose}
        submitLabel={t('Affecter le responsable', 'Assign owner')}>
        <P6SearchableSelect label={t('Responsable', 'Owner')} value={value} options={options}
          onChange={next => setSelected(options.find(option => option.value === next) ?? null)}
          remoteSearch={{
            value: search, onChange: next => setSearch(next.slice(0, 80)), loading: optionsLoading,
            hint: t('Recherchez le nom ou le matricule avec au moins deux caractères. Seules les ressources actives visibles sont proposées.',
              'Search by name or employee number with at least two characters. Only visible active employees are listed.'),
            selected: selected ?? prior,
          }} />
        {searching.isError && <P6CoverageNotice title={t('Recherche indisponible', 'Search unavailable')} tone="warning"
          action={<P6Button onClick={() => void searching.refetch()}>{t('Réessayer', 'Retry')}</P6Button>}>
          {searching.error.message}
        </P6CoverageNotice>}
      </P6BusinessForm>}
  </P6Drawer>;
}
