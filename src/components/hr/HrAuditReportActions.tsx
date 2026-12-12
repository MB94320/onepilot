'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { P6Button, P6CoverageNotice } from '@/components/p6/P6Primitives';
import { useP6ExportScope } from '@/components/p6/useP6ExportScope';

type Format = 'pdf' | 'xlsx';
type Pending = { signal: AbortSignal; scope: string; format: Format | null; error: string };
const mime = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export default function HrAuditReportActions({ endpoint, auditId, english }: {
  endpoint: string; auditId: string; english: boolean;
}) {
  const language = english ? 'en' : 'fr';
  const t = (fr: string, en: string) => english ? en : fr;
  const target = `${endpoint}/report`;
  const access = useQuery({
    queryKey: ['hr-audit-report-access', endpoint, auditId],
    async queryFn({ signal }) {
      const response = await fetch(`${target}?${new URLSearchParams({ id: auditId })}`, {
        method: 'HEAD', credentials: 'same-origin', cache: 'no-store', signal,
      });
      if (response.status === 403) return false;
      if (response.status !== 204) throw new Error('HR_AUDIT_EXPORT_ACCESS_UNAVAILABLE');
      return true;
    },
    gcTime: 0,
    retry: false,
  });
  const denied = t('L’export de cet audit nécessite un droit de restitution Qualité.',
    'Exporting this audit requires Quality export permission.');
  const unavailable = t('Le téléchargement est indisponible. Réessayez.', 'The download is unavailable. Try again.');
  const exportScope = useP6ExportScope(JSON.stringify([target, auditId, language]));
  const [request, setRequest] = useState<Pending | null>(null);
  const current = request?.scope === exportScope.key && !request.signal.aborted ? request : null;

  async function download(format: Format) {
    if (access.data !== true || access.isError) return;
    const signal = exportScope.begin();
    if (!signal) return;
    const scope = exportScope.key;
    setRequest({ signal, scope, format, error: '' });
    try {
      const response = await fetch(`${target}?${new URLSearchParams({ id: auditId, format, language })}`, {
        credentials: 'same-origin', cache: 'no-store', signal,
      });
      if (response.status === 401 || response.status === 403) throw new Error(denied);
      const fileName = response.headers.get('Content-Disposition')
        ?.match(/^attachment; filename="(p6one-audit-rh-[a-z0-9_-]+\.(?:pdf|xlsx))"$/i)?.[1];
      if (!response.ok || response.headers.get('X-Audit-Id') !== auditId
        || response.headers.get('Content-Type')?.split(';')[0] !== mime[format]
        || !fileName?.endsWith(`.${format}`)) throw new Error(unavailable);
      const content = await response.blob();
      signal.throwIfAborted();
      if (!content.size) throw new Error(unavailable);
      const objectUrl = URL.createObjectURL(content);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    } catch (error) {
      if (!signal.aborted) setRequest({
        signal, scope, format: null,
        error: error instanceof Error && error.message === denied ? denied : unavailable,
      });
    } finally {
      exportScope.finish(signal);
      if (!signal.aborted) setRequest(previous => previous?.signal === signal ? { ...previous, format: null } : previous);
    }
  }

  if (access.isError) return <P6CoverageNotice tone="warning"
    title={t('Vérification de l’export indisponible', 'Export check unavailable')}
    action={<P6Button onClick={() => void access.refetch()}>{t('Réessayer', 'Retry')}</P6Button>}>
    {t('Le service de restitution n’a pas confirmé votre accès.', 'The export service could not confirm your access.')}
  </P6CoverageNotice>;
  if (access.data === false) return <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{denied}</p>;
  if (access.data !== true) return null;
  return <section aria-label={t('Restitution Audit RH', 'HR audit export')} className="space-y-2">
    <div className="flex flex-wrap gap-2">
      <P6Button disabled={Boolean(current?.format)} loading={current?.format === 'pdf'} onClick={() => void download('pdf')}>
        <FileText size={16} aria-hidden />{t('Rapport PDF', 'PDF report')}
      </P6Button>
      <P6Button disabled={Boolean(current?.format)} loading={current?.format === 'xlsx'} onClick={() => void download('xlsx')}>
        <FileSpreadsheet size={16} aria-hidden />{t('Classeur Excel', 'Excel workbook')}
      </P6Button>
    </div>
    <p className="text-xs text-slate-500 dark:text-slate-400">
      {t('Les fichiers reprennent les réponses enregistrées.', 'Files include saved responses.')}
    </p>
    {current?.error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{current.error}</p>}
  </section>;
}
