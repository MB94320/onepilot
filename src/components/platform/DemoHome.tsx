'use client';

import Link from 'next/link';
import { P6PageHeader, P6PageShell } from '@/components/p6/P6Primitives';
import { getShellCopy, getShellModuleLabel, resolveShellLanguage, useShellLanguage } from '@/lib/p6-ui/shellCopy';

const labels = {
  FR: {
    separateSignIn: 'Ouvrir la démonstration privée',
    choices: 'Organisations de démonstration',
    description: 'Choisissez une organisation et un parcours autorisé.',
    unavailable: 'Aucune organisation de démonstration accessible.',
    noDestinations: 'Aucun parcours accessible avec ce compte.',
  },
  EN: {
    separateSignIn: 'Open the private demo',
    choices: 'Demo organizations',
    description: 'Choose an organization and a workflow you can access.',
    unavailable: 'No demo organization is available to this account.',
    noDestinations: 'No workflow is available to this account.',
  },
};

const action = 'inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white p-4 font-semibold focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:bg-slate-900';

type DemoTenant = { id: string; name: string; slug: string };
type DemoDestination = { key: string; label: string; labelEn?: string; href: string | null };

export function DemoHome({ tenants, externalEntry, selected, destinations = [] }: {
  tenants: readonly DemoTenant[];
  externalEntry?: string;
  selected?: DemoTenant | null;
  destinations?: readonly DemoDestination[];
}) {
  const language = useShellLanguage();
  const copy = labels[resolveShellLanguage(language)];
  const shellCopy = getShellCopy(language);
  return (
    <P6PageShell composition={{ header: <P6PageHeader title={shellCopy.platformHome.demo} description={externalEntry ? undefined : copy.description} /> }}>
      {externalEntry && <a className={action} href={externalEntry} referrerPolicy="no-referrer">{copy.separateSignIn}</a>}
      {!externalEntry && !tenants.length && <p role="status">{copy.unavailable}</p>}
      {!!tenants.length && (
        <nav aria-label={copy.choices} className="grid gap-4 md:grid-cols-3">
          {tenants.map(({ id, name, slug }) => (
            <Link
              key={id}
              href={`/demo?organization=${encodeURIComponent(slug)}`}
              className={`${action} ${selected?.id === id ? 'ring-2 ring-indigo-500' : ''}`}
              aria-current={selected?.id === id ? 'page' : undefined}
            >
              {name}
            </Link>
          ))}
        </nav>
      )}
      {selected && (
        <section className="mt-6" aria-labelledby="demo-organization">
          <h2 id="demo-organization" className="mb-3 text-lg font-semibold">{selected.name}</h2>
          {destinations.length ? (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {destinations.map(({ key, label, labelEn, href }) => href && (
                <li key={key}>
                  <Link className={`${action} w-full`} href={`/${encodeURIComponent(selected.slug)}${href}`}>
                    {labelEn && resolveShellLanguage(language) === "EN" ? labelEn : getShellModuleLabel(shellCopy, key, label)}
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p role="status">{copy.noDestinations}</p>}
        </section>
      )}
    </P6PageShell>
  );
}
