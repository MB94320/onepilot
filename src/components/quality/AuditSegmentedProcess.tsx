"use client";

import type { auditAssessment } from '@/lib/projects/auditAssessment';
import { p6DiagramTones } from '@/lib/p6-ui/chartStyle';
import { formatP6Percent } from '@/lib/p6-ui/formatters';
import { auditArrowGeometry, auditArrowViewBox } from '@/lib/p6-ui/auditArrowGeometry';
import { goldenInputClassName } from '@/components/golden/GoldenPage';

type Assessment = ReturnType<typeof auditAssessment>;
type Props = {
  scores: Record<string, number | null>;
  assessments?: Record<string, Assessment>;
  themeLabels?: Record<string, string>;
  onThemeSelect?: (key: string) => void;
  expanded?: boolean;
};
const shortLabels: Record<string, string> = {
  'AVV-OPP': 'Revue Opportunité', 'AVV-REP': 'Pilotage Réponse',
  'AVV-CTR': 'Revue Contrat', 'AVV-PRO': 'Revue Proposition',
  A: 'Exigences', B: 'Risques', C: 'Planning', D: 'KPI', E: 'Réunions',
  F: 'Vérif. & Validation', G: 'Capitalisation', H: 'Configuration', I: 'Documents',
  J: 'Sécurité Pers.', K: 'Sécurité Données', L: 'Ressources', M: 'Sous-traitance',
  N: 'X-Shore', O: 'Transnat.', P: 'NC', Q: 'Insatisfactions', R: 'PMP',
};

function labelLines(label: string, limit: number) {
  const lines: string[] = []; let line = '';
  for (const word of label.split(' ')) {
    if (line && (line + ' ' + word).length > limit) { lines.push(line); line = word; }
    else line = line ? line + ' ' + word : word;
  }
  if (line) lines.push(line);
  return lines;
}

/** One visual object and one geometry, merely resized by its container.
 * Expanded mode changes text detail, never outline, position, order or direction. */
export function AuditSegmentedProcess({ scores, assessments, themeLabels, onThemeSelect, expanded = false }: Props) {
  const segments = auditArrowGeometry(Object.keys(assessments ?? scores));
  return <div data-p6-audit-segmented-process data-expanded={expanded}>
    <div data-p6-audit-arrow-viewport role="region" aria-label="Flèche de référence ; défilement horizontal sur écran étroit" tabIndex={0}>
    <svg data-visual-svg data-p6-audit-single-arrow viewBox={auditArrowViewBox} preserveAspectRatio="xMinYMin meet" role="group" aria-label="Flèche de référence AVV et Delivery : même géométrie en clair, sombre, normal et agrandi" className="block h-auto w-full">
      <rect x="15" y="45" width="340" height="405" rx="20" fill="var(--p6-table-header)" fillOpacity=".46" stroke="var(--p6-table-border)" strokeWidth="2" strokeDasharray="9 8"/>
      <rect x="365" y="45" width="1110" height="405" rx="20" fill="var(--p6-table-header)" fillOpacity=".32" stroke="var(--p6-table-border)" strokeWidth="2" strokeDasharray="9 8"/>
      <g>{segments.map(segment => {
        const key = segment.key, metrics = assessments?.[key], score = scores[key];
        const state = metrics?.state ?? (score == null ? 'not_assessed' : score >= 80 ? 'conform' : score >= 65 ? 'partial' : 'nonconform');
        const tone = state === 'conform' ? 'positive' : state === 'partial' ? 'attention' : state === 'nonconform' || state === 'blocked' ? 'negative' : 'neutral';
        const label = themeLabels?.[key] ?? shortLabels[key] ?? 'Thème';
        const status = metrics?.label ?? (score == null ? 'Non évalué' : state === 'conform' ? 'Conforme' : state === 'partial' ? 'Partiellement conforme' : 'Non conforme');
        const progress = metrics ? metrics.answered + '/' + metrics.total : score == null ? '—' : formatP6Percent(score, { precision: 2 });
        const detail = label + ' · ' + status + ' · Score ' + (score == null ? 'non calculable' : formatP6Percent(score, { precision: 2 })) + (metrics ? ' · ' + progress + ' traitées · ' + metrics.unanswered + ' restantes · ' + metrics.openActions + ' actions ouvertes · ' + metrics.overdueActions + ' en retard · ' + (metrics.majorNcs + metrics.minorNcs) + ' NC · ' + metrics.reevaluations + ' réévaluations' : '');
        const lines = labelLines(expanded ? label : shortLabels[key] ?? label, Math.max(12, Math.floor(segment.width / (expanded ? 6 : 7))));
        const textY = key === 'R' ? 275 : segment.y;
        const textX = key === 'R' ? 1270 : segment.x;
        const compactState = state === 'conform' ? 'Conforme' : state === 'partial' ? 'Partiel' : state === 'nonconform' ? 'Non conforme' : state === 'blocked' ? 'Bloqué' : state === 'incomplete' ? 'Incomplet' : state === 'non_applicable' ? 'NA' : 'Non évalué';
        return <g key={key} data-p6-audit-process-segment data-domain={segment.domain} data-state={state} role={onThemeSelect ? 'button' : 'img'} tabIndex={onThemeSelect ? 0 : undefined} aria-label={(segment.order + 1) + '. ' + detail} onClick={onThemeSelect ? () => onThemeSelect(key) : undefined} onKeyDown={onThemeSelect ? event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onThemeSelect(key); } } : undefined} className="p6-audit-arrow-segment">
          <title>{detail}</title>
          <polygon points={segment.points} className={p6DiagramTones[tone]} stroke="var(--p6-table-header-text)" strokeOpacity=".55" strokeWidth="1.25"/>
          <text x={textX} y={textY - (lines.length - 1) * 7 - (expanded ? 8 : 0)} textAnchor="middle" fill="var(--p6-table-text)" className="pointer-events-none font-semibold" fontSize={expanded ? 13 : 15}>
            {lines.map((line, index) => <tspan key={index} x={textX} dy={index ? 14 : 0}>{line}</tspan>)}
            <tspan x={textX} dy="15" className="font-normal" fontSize={12}>{state === 'non_applicable' ? 'NA' : progress}</tspan>
            {expanded && <tspan x={textX} dy="12" className="font-normal" fontSize={10}>{score == null ? compactState : formatP6Percent(score, { precision: 2 }) + ' · ' + compactState}</tspan>}
          </text>
        </g>;
      })}</g>
      <text x="185" y="82" textAnchor="middle" fill="var(--p6-table-text)" fontSize="18" fontWeight="800" letterSpacing="3">AVV</text>
      <text x="920" y="82" textAnchor="middle" fill="var(--p6-table-text)" fontSize="18" fontWeight="800" letterSpacing="3">DELIVERY</text>
      <line x1="35" y1="250" x2="1465" y2="250" stroke="var(--p6-table-header-text)" strokeWidth="1.5" opacity=".55"/>
      <text x="185" y="477" textAnchor="middle" fill="var(--p6-table-header-text)" fontSize="13">Qualification · engagement · décision Go/No-Go</text>
      <text x="920" y="477" textAnchor="middle" fill="var(--p6-table-header-text)" fontSize="13">Planification · exécution · maîtrise · acceptation · capitalisation</text>
    </svg>
    </div>
    <div className="mt-2 space-y-2 text-xs text-slate-500 dark:text-slate-400 xl:hidden">
      <p>Sur écran étroit, faites défiler la flèche sans modifier sa forme. Vous pouvez aussi ouvrir directement un thème.</p>
      {onThemeSelect && <label className="block">Ouvrir un thème<select className={`${goldenInputClassName} mt-1 w-full`} value="" onChange={event => { if(event.target.value) onThemeSelect(event.target.value); }}><option value="">Choisir un thème…</option>{segments.map(segment => <option key={segment.key} value={segment.key}>{themeLabels?.[segment.key] ?? shortLabels[segment.key] ?? 'Thème'}</option>)}</select></label>}
    </div>
  </div>;
}
