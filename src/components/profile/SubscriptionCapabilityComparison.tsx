"use client";

import {useMemo, useRef, useState} from 'react';
import {CheckCircle2} from 'lucide-react';
import {GoldenTable, type GoldenColumn} from '@/components/golden/GoldenTable';
import {GoldenFilterBlock, goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6CoverageNotice, P6SearchField} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import ProjectVisualActions from '@/components/projects/ProjectVisualActions';
import DataExportMenu from '@/components/ui/DataExportMenu';
import {comparePublicCapabilities, type CapabilityOffer, type CapabilityRow} from '@/lib/subscription/capabilityComparison';
import {getSubscriptionCapabilityCopy, subscriptionCapabilityCellLabel, subscriptionCapabilityRowLabel} from './subscriptionCapabilityCopy';

type LocalizedCapabilityRow = CapabilityRow & {categoryKey: string; usesSourceLanguage: boolean};

export default function SubscriptionCapabilityComparison({offers}: {offers: readonly CapabilityOffer[]}) {
  const language = useP6SelectorLanguage();
  const copy = getSubscriptionCapabilityCopy(language);
  const locale = language === 'EN' ? 'en' : 'fr';
  const tableRef = useRef<HTMLElement | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const comparison = useMemo(() => comparePublicCapabilities(offers), [offers]);
  const localized = comparison.rows.map(row => ({...row, ...subscriptionCapabilityRowLabel(row, language), categoryKey: row.category}));
  const categories = [...new Map(localized.map(row => [row.categoryKey, row.category])).entries()]
    .sort(([, left], [, right]) => left.localeCompare(right, locale));
  const term = search.trim().toLocaleLowerCase(locale);
  const rows = localized.filter(row => (!category || row.categoryKey === category) &&
    (!term || [row.label, row.category, row.description].some(value => value.toLocaleLowerCase(locale).includes(term))));
  const planColumns = offers.map(offer => ({
    key: offer.plan_id,
    label: offer.name,
    value: (row: LocalizedCapabilityRow) => subscriptionCapabilityCellLabel(row.cells[offer.plan_id], language),
    sortable: false,
    render: (row: LocalizedCapabilityRow) => {
      const cell = row.cells[offer.plan_id];
      const label = subscriptionCapabilityCellLabel(cell, language);
      if (cell.state === 'included') return <span className="inline-flex items-center gap-1.5 font-normal">
        <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"/>{label}
      </span>;
      if (cell.state === 'excluded') return <span aria-label={label} className="text-slate-500 dark:text-slate-400">—</span>;
      return <span className={'whitespace-normal text-xs ' + (cell.state === 'planned' ? 'text-violet-700 dark:text-violet-300'
        : cell.state === 'contract' ? 'text-indigo-700 dark:text-indigo-300' : 'text-amber-800 dark:text-amber-300')}>{label}</span>;
    },
  }));
  const featureColumn: GoldenColumn<LocalizedCapabilityRow> = {
    key: 'label', label: copy.feature, value: row => row.label, sortable: false,
    render: row => <div className="min-w-48 max-w-72 whitespace-normal">
      <span className="font-semibold">{row.label}</span>
      <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">{row.category}</span>
    </div>,
  };
  return <section ref={tableRef} aria-label={copy.comparison} className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-base font-semibold text-slate-950 dark:text-white">{copy.title}</h3>
      {localized.length > 0 && <ProjectVisualActions targetRef={tableRef} fileName="p6one-plan-comparison" label={copy.comparison}
        betweenActions={<DataExportMenu data={rows} columns={[
          featureColumn, {key: 'category', label: copy.category, value: row => row.category}, ...planColumns,
        ]} fileName="p6one-plan-comparison" sheetName={copy.sheet} disabled={!rows.length}/>}/>}
    </div>
    {comparison.issues.length > 0 && <P6CoverageNotice title={copy.coverage} tone="warning">
      {localized.length > 0 ? copy.partial : copy.unavailable}
    </P6CoverageNotice>}
    {localized.some(row => row.usesSourceLanguage) && <p className="text-xs text-slate-500 dark:text-slate-400">{copy.sourceLanguage}</p>}
    {localized.length > 0 && <>
      <GoldenFilterBlock resultCount={rows.length} totalCount={localized.length} active={Boolean(term || category)}
        onReset={() => { setSearch(''); setCategory(''); }}>
        <P6SearchField label={copy.search} placeholder={copy.search + '…'} value={search} onChange={setSearch}/>
        <label className="text-xs text-slate-600 dark:text-slate-300">{copy.category}
          <select className={goldenInputClassName} value={category} onChange={event => setCategory(event.target.value)}>
            <option value="">{copy.all}</option>
            {categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </GoldenFilterBlock>
      <GoldenTable rows={rows} columns={[featureColumn, ...planColumns]} label={copy.table} minWidthClassName="min-w-[820px]" emptyMessage={copy.empty}/>
      <p className="text-xs text-slate-500 dark:text-slate-400">{copy.detail}</p>
    </>}
  </section>;
}
