'use client';

import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { goldenDatasetSelectClassName, goldenInputClassName } from '@/components/golden/GoldenPage';
import { P6Button, P6SemanticBadge } from '@/components/p6/P6Primitives';
import { AuditSegmentedProcess } from '@/components/quality/AuditSegmentedProcess';
import ProjectVisualActions from '@/components/projects/ProjectVisualActions';
import { exitP6FullscreenSurface, useP6SurfaceLayout } from '@/components/p6/P6FullscreenSurface';
import { formatP6Date, formatP6Number } from '@/lib/p6-ui/formatters';
import { auditAssessment, auditQuestionStates, type AuditAnswer } from '@/lib/projects/auditAssessment';
import { hrAuditQuestionEnglish } from '@/lib/hr/hrAuditReferenceEnglish';
import { hrAuditControlPurpose, hrAuditMatrixColumns, hrAuditWeightedPoints } from '@/lib/hr/hrAuditMatrixReference';

type Translate = (fr: string, en: string) => string;
export type MatrixAnswer = AuditAnswer | '';
export type MatrixValues = { answer: MatrixAnswer; evidence: string; finding: string; comment: string };
export type MatrixSaved = { questionId: string; revision: number; answer: AuditAnswer; comment: string | null;
  evidence: string | null; finding: string | null; status: string; score: number | null };
export type HrAuditMatrixTemplate = {
  id: string;
  version: number;
  themes: { id: string; code?: string; name: string; name_en: string }[];
  questions: { id: string; code: string; theme_id: string; question_text: string;
    conformity_criteria: string; evidence_examples: string; weight: number; mandatory?: boolean; critical?: boolean }[];
};
type Action = { id: string; owner: string | null; dueDate: string | null; status: string; effective?: boolean };
type MatrixRow = { value: MatrixValues; revision: number; readOnly: boolean; conflict: boolean;
  onChange: (patch: Partial<MatrixValues>) => void; discard: () => void };
type Props = {
  template: HrAuditMatrixTemplate; responses: ReadonlyMap<string, MatrixSaved>; english: boolean;
  row: (id: string) => MatrixRow; related: (id: string) => readonly Action[];
  renderCorrective: (id: string) => ReactNode; renderReview: (id: string, label: string) => ReactNode;
};

const answers = {
  '': ['NON ÉVALUÉ', 'NOT ASSESSED'], yes: ['OUI', 'YES'], partial: ['PARTIEL', 'PARTIAL'],
  no: ['NON', 'NO'], na: ['N/A', 'N/A'],
} as const satisfies Record<MatrixAnswer, readonly [string, string]>;

const arrowLabels: Record<string, readonly [string, string]> = {
  organisation: ['Organisation et besoins', 'Organisation and needs'],
  recruitment: ['Recrutement', 'Recruitment'], contracts: ['Contrats', 'Contracts'],
  onboarding: ['Intégration', 'Onboarding'], staffing: ['Staffing', 'Staffing'],
  time: ['Temps et absences', 'Time and absence'], skills: ['Compétences et GPEC', 'Skills and planning'],
  offboarding: ['Offboarding et amélioration', 'Offboarding and improvement'],
};

const statusEn: Record<string, string> = {
  not_started: 'Not started', in_progress: 'In progress', treated: 'Addressed', reserved: 'Pending action',
  reevaluate: 'Reassess', validated: 'Assessment validated',
};
const cell = 'border-b border-e border-[var(--p6-table-border)] px-2 py-2 align-top text-sm';
const sticky = 'sticky start-0 bg-white dark:bg-slate-950';
const closed = ['closed', 'cancelled', 'archived'];

function answerLabel(value: MatrixAnswer, t: Translate) { return t(answers[value][0], answers[value][1]); }

export default function HrAuditMatrix({ template, responses, english, row, related, renderCorrective, renderReview }: Props) {
  const titleId = useId();
  const t: Translate = (fr, en) => english ? en : fr;
  const locale = english ? 'en' : 'fr';
  const themeRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const arrow = useRef<HTMLElement>(null);
  const matrix = useRef<HTMLElement>(null);
  const matrixLayout = useP6SurfaceLayout(matrix, 32);
  const [search, setSearch] = useState('');
  const [answerFilter, setAnswerFilter] = useState<MatrixAnswer | 'all'>('all');
  const [sort, setSort] = useState<'reference' | 'criticality'>('reference');
  const arrowLayout = useP6SurfaceLayout(arrow, 32);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(template.themes.slice(0, 1).map(theme => theme.id)));
  const themes = useMemo(() => template.themes.map(theme => ({
    ...theme, key: theme.code?.replace(/^RH-V1-/i, '').toLowerCase() ?? theme.id,
    questions: template.questions.filter(question => question.theme_id === theme.id),
  })), [template]);
  const projection = Object.fromEntries(responses);
  const today = new Date().toLocaleDateString('sv-SE');
  const assessments = Object.fromEntries(themes.map(theme => [
    theme.id, auditAssessment(theme.questions, projection, theme.questions.flatMap(question =>
      related(question.id).map(action => ({
        ...action, questionId: question.id, effectivenessRequired: action.status === 'closed',
        overdue: Boolean(action.dueDate && action.dueDate < today),
      })))),
  ]));
  const labels = Object.fromEntries(themes.map(theme => [theme.id,
    arrowLabels[theme.key] ? t(...arrowLabels[theme.key]) : english ? theme.name_en : theme.name,
  ]));
  const searchKey = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const searchTerm = searchKey(search.trim());
  const filteredThemes = themes.map(theme => ({
    ...theme,
    questions: theme.questions.filter(question => {
      const saved = responses.get(question.id);
      if (answerFilter !== 'all' && (saved?.answer ?? '') !== answerFilter) return false;
      if (!searchTerm) return true;
      const translated = english && template.id === 'P6ONE_HR_AUDIT' && template.version === 1
        ? hrAuditQuestionEnglish[question.code as keyof typeof hrAuditQuestionEnglish] : undefined;
      const searchable = [theme.name, theme.name_en, question.code, ...(translated ?? [
        question.question_text, question.conformity_criteria, question.evidence_examples,
      ]), saved?.evidence ?? '', saved?.finding ?? ''];
      return searchable.some(value => searchKey(value).includes(searchTerm));
    }).sort((left, right) => (sort === 'criticality'
      ? Number(Boolean(right.critical)) - Number(Boolean(left.critical)) || right.weight - left.weight
      : 0) || left.code.localeCompare(right.code, locale, { numeric: true })),
  })).filter(theme => theme.questions.length);
  const expandMatches = () => setExpanded(new Set(themes.map(theme => theme.id)));
  const formatScore = (value: number | null) => value === null ? '—' : `${formatP6Number(value, { locale, precision: 1 })} %`;

  function toggle(id: string) {
    setExpanded(prior => {
      const next = new Set(prior);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function focusTheme(id: string) {
    exitP6FullscreenSurface(arrow.current);
    setSearch('');
    setAnswerFilter('all');
    setExpanded(prior => new Set([...prior, id]));
    requestAnimationFrame(() => {
      const target = themeRefs.current[id];
      if (!target) return;
      scrollRef.current?.scrollTo({ left: 0 });
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }

  return <section aria-labelledby={titleId} className="space-y-3">
    <h3 id={titleId} className="text-sm font-semibold">{t('Matrice des contrôles RH', 'HR control matrix')}</h3>
    <section ref={arrow} data-p6-fullscreen-surface className="space-y-2 bg-white p-2 dark:bg-slate-950">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">{t('Flèche de conformité', 'Compliance arrow')}</h4>
        <ProjectVisualActions targetRef={arrow} fileName="p6one-audit-rh" label={t('Flèche de conformité', 'Compliance arrow')} canCopy={false} />
      </div>
      <AuditSegmentedProcess variant="hr" assessments={assessments} expanded={arrowLayout.expanded}
        scores={Object.fromEntries(themes.map(({ id }) => [id, assessments[id].score]))}
        themeLabels={labels} onThemeSelect={focusTheme} />
    </section>
    <section ref={matrix} data-p6-fullscreen-surface className="space-y-2 bg-white p-2 dark:bg-slate-950">
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-sm">
          {t('Rechercher un contrôle', 'Search controls')}
          <input type="search" className={goldenInputClassName} value={search}
            onChange={event => { setSearch(event.target.value); expandMatches(); }} />
        </label>
        <label className="grid gap-1 text-sm">
          {t('Filtrer par réponse', 'Filter by answer')}
          <select className={goldenDatasetSelectClassName} value={answerFilter}
            onChange={event => { setAnswerFilter(event.target.value as MatrixAnswer | 'all'); expandMatches(); }}>
            <option value="all">{t('Toutes les réponses', 'All answers')}</option>
            {(Object.keys(answers) as MatrixAnswer[]).map(answer => <option key={answer} value={answer}>
              {answerLabel(answer, t)}
            </option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          {t('Trier les contrôles', 'Sort controls')}
          <select className={goldenDatasetSelectClassName} value={sort}
            onChange={event => setSort(event.target.value === 'criticality' ? 'criticality' : 'reference')}>
            <option value="reference">{t('Référence', 'Reference')}</option>
            <option value="criticality">{t('Criticité', 'Criticality')}</option>
          </select>
        </label>
        <ProjectVisualActions targetRef={matrix} fileName="p6one-matrice-audit-rh"
          label={t('Matrice des contrôles RH', 'HR control matrix')} canCopy={false} />
      </div>
      {!filteredThemes.length && <p role="status" className="text-sm">{t('Aucun contrôle dans ce périmètre.', 'No controls match these filters.')}</p>}
      <div ref={scrollRef} role="region" aria-label={t('Matrice défilante des contrôles', 'Scrollable control matrix')}
      tabIndex={0} className={(matrixLayout.expanded ? "max-h-[76vh]" : "max-h-[55vh]") + " overflow-auto rounded-lg border border-[var(--p6-table-border)]"}>
      <table className="w-full min-w-[230rem] table-fixed border-separate border-spacing-0">
        <colgroup>{[180, 95, 250, 210, 230, 215, 210, 100, 105, 150, 145, 260, 145, 250, 140, 120, 115, 195]
          .map((width, i) => <col key={i} style={{ width }} />)}</colgroup>
        <thead className="sticky top-0 z-30 bg-[var(--p6-table-header)] text-[var(--p6-table-header-text)]">
          <tr>{hrAuditMatrixColumns.map(([fr, en], i) => <th key={fr} scope="col"
            className={`${cell} text-start font-semibold ${i === 0 ? 'sticky start-0 bg-[var(--p6-table-header)]' : ''}`}>{t(fr, en)}</th>)}</tr>
        </thead>
        {filteredThemes.map(theme => {
          const label = english ? theme.name_en : theme.name;
          const open = expanded.has(theme.id);
          const metrics = assessments[theme.id];
          return <tbody key={theme.id}>
            <tr className="bg-[var(--p6-table-header)]">
              <th scope="rowgroup" className={`${cell} sticky start-0 z-20 bg-[var(--p6-table-header)] text-left`}>
                <button type="button" ref={element => { themeRefs.current[theme.id] = element; }} aria-expanded={open}
                  onClick={() => toggle(theme.id)} className="flex items-center gap-1 text-start font-semibold focus-visible:outline">
                  <ChevronRight className={open ? 'rotate-90' : ''} size={16} aria-hidden />{label}
                </button>
              </th>
              <td className={cell} colSpan={17}>
                {metrics.answered - metrics.nonApplicableCount}/{metrics.applicable} {t('applicables évaluées', 'applicable assessed')} · {formatScore(metrics.score)}
                {' · '}{metrics.blockers.criticalQuestions.length} {t('écarts critiques', 'critical gaps')}
                {' · '}{metrics.openActions} {t('actions ouvertes', 'open actions')}
                {' · '}{metrics.overdueActions} {t('en retard', 'overdue')}
                {' · '}{metrics.effectiveActions} {t('efficaces', 'effective')}
              </td>
            </tr>
            {open && theme.questions.map(question => {
              const { value, revision, readOnly, conflict, onChange, discard } = row(question.id);
              const source = responses.get(question.id);
              const actions = related(question.id);
              const translate = english && template.id === 'P6ONE_HR_AUDIT' && template.version === 1
                ? hrAuditQuestionEnglish[question.code as keyof typeof hrAuditQuestionEnglish] : undefined;
              const [text, criteria, evidence] = translate ?? [question.question_text, question.conformity_criteria, question.evidence_examples];
              const names = (fr: string, en: string) => `${question.code} · ${t(fr, en)}`;
              const points = hrAuditWeightedPoints(value.answer, question.weight);
              const purpose = template.id === 'P6ONE_HR_AUDIT' && template.version === 1
                ? hrAuditControlPurpose[question.code as keyof typeof hrAuditControlPurpose] : undefined;
              const status = source?.status ?? 'not_started';
              return <tr key={question.id} className="bg-[var(--p6-table-row-bg,var(--background))]">
                <td className={`${cell} ${sticky} z-10`}>{label}</td>
                <th scope="row" className={`${cell} text-start font-medium`}>{question.code}</th>
                <td className={cell}>{text}</td>
                <td className={cell}>{purpose ? t(purpose[0], purpose[1]) : '—'}</td>
                <td className={cell}>{criteria}</td>
                <td className={cell}>{evidence}</td>
                <td className={cell}>{readOnly ? value.evidence || '—' : <input className={goldenInputClassName}
                  aria-label={names('Preuve objective constatée', 'Observed evidence')} maxLength={500}
                  value={value.evidence} disabled={!value.answer} onChange={event => onChange({ evidence: event.target.value })} />}</td>
                <td className={cell}>{question.critical ? <P6SemanticBadge label={t('Critique', 'Critical')} tone="danger" /> : t('Standard', 'Standard')}</td>
                <td className={cell}>{question.weight ?? '—'}</td>
                <td className={cell}>{readOnly ? answerLabel(value.answer, t)
                  : <select className={goldenDatasetSelectClassName} aria-label={names('Réponse', 'Answer')}
                      value={value.answer} onChange={event => onChange({ answer: event.target.value as MatrixAnswer })}>
                    {(['', 'yes', 'partial', 'no', 'na'] as const).map(answer => <option key={answer} value={answer}
                      disabled={answer === '' && revision > 0}>{answerLabel(answer, t)}</option>)}
                  </select>}</td>
                <td className={cell}>{points === null ? '—' : formatP6Number(points, { locale, precision: 1 })}</td>
                <td className={cell}>{readOnly ? <><p>{value.finding || '—'}</p>{value.comment && <p>{value.comment}</p>}</>
                  : <div className="space-y-2"><textarea className={goldenInputClassName} rows={2}
                    aria-label={names('Constat', 'Finding')} maxLength={2000}
                    value={value.finding} disabled={!value.answer} onChange={event => onChange({ finding: event.target.value })} />
                    <textarea className={goldenInputClassName} rows={2} maxLength={2000}
                      aria-label={names(value.answer === 'na' ? 'Justification N/A' : 'Commentaire',
                        value.answer === 'na' ? 'N/A justification' : 'Comment')}
                      placeholder={value.answer === 'na' ? t('Justification N/A requise', 'N/A justification required') : t('Commentaire', 'Comment')}
                      value={value.comment} disabled={!value.answer} onChange={event => onChange({ comment: event.target.value })} /></div>}</td>
                <td className={cell}>{value.answer === 'no' || value.answer === 'partial' ? t('Écart', 'Gap') : '—'}</td>
                <td className={cell}>{renderCorrective(question.id) ?? '—'}</td>
                <td className={cell}>{actions.length ? actions.map(action => <div key={action.id}>{action.owner ?? '—'}</div>) : '—'}</td>
                <td className={cell}>{actions.length ? actions.map(action => <div key={action.id}>
                  {formatP6Date(action.dueDate, { locale, fallback: '—' })}</div>) : '—'}</td>
                <td className={cell}>{actions.length ? actions.map(action => <div key={action.id}>{action.effective === true
                  ? t('Vérifiée', 'Verified') : closed.includes(action.status) ? t('Non renseignée', 'Not recorded')
                  : t('À vérifier', 'Pending')}</div>) : '—'}</td>
                <td className={cell}>
                  <span>{english ? statusEn[status] ?? statusEn.not_started : auditQuestionStates[status as keyof typeof auditQuestionStates] ?? auditQuestionStates.not_started}</span>
                  {conflict && <P6Button onClick={discard}>{t('Reprendre la réponse enregistrée', 'Use saved response')}</P6Button>}
                  {renderReview(question.id, text)}
                </td>
              </tr>;
            })}
          </tbody>;
        })}
      </table>
      </div>
    </section>
  </section>;
}
