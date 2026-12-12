"use client";

import type { auditAssessment } from '@/lib/projects/auditAssessment';
import { p6DiagramTones } from '@/lib/p6-ui/chartStyle';
import { formatP6Percent } from '@/lib/p6-ui/formatters';
import { auditArrowGeometry, auditArrowViewBox, hrAuditArrowGeometry } from '@/lib/p6-ui/auditArrowGeometry';
import { goldenInputClassName } from '@/components/golden/GoldenPage';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {auditArrowStateLabel,auditArrowThemeLabel} from '@/lib/projects/auditArrowPresentation';

type Assessment = ReturnType<typeof auditAssessment>;
type Props = {
  scores: Record<string, number | null>;
  assessments?: Record<string, Assessment>;
  themeLabels?: Record<string, string>;
  onThemeSelect?: (key: string) => void;
  expanded?: boolean;
  referenceOnly?:boolean;
  variant?: 'projects' | 'hr';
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
export function AuditSegmentedProcess({ scores, assessments, themeLabels, onThemeSelect, expanded = false,referenceOnly=false,variant='projects' }: Props) {
  const english=useP6SelectorLanguage()==='EN',locale=english?'en':'fr';
  const selectTheme=referenceOnly?undefined:onThemeSelect;
  const keys = Object.keys(assessments ?? scores);
  const hr = variant === 'hr';
  const segments = hr ? hrAuditArrowGeometry(keys) : auditArrowGeometry(keys);
  return <div data-p6-audit-segmented-process data-expanded={expanded}>
    <div data-p6-audit-arrow-viewport role="region" aria-label={english?'Reference arrow with horizontal scrolling on narrow screens':'Flèche de référence avec défilement horizontal sur écran étroit'} tabIndex={0}>
    <svg data-visual-svg data-p6-audit-single-arrow viewBox={hr ? '0 120 1500 260' : auditArrowViewBox} preserveAspectRatio="xMinYMin meet" role="group" aria-label={hr ? (english ? 'HR audit compliance arrow' : 'Flèche de conformité Audit RH') : (english ? 'Presales and Delivery reference arrow' : 'Flèche de référence AVV et Delivery')} className="block h-auto w-full">
      {!hr && <><rect x="15" y="45" width="340" height="405" rx="20" fill="var(--p6-table-header)" fillOpacity=".46" stroke="var(--p6-table-border)" strokeWidth="2" strokeDasharray="9 8"/>
      <rect x="365" y="45" width="1110" height="405" rx="20" fill="var(--p6-table-header)" fillOpacity=".32" stroke="var(--p6-table-border)" strokeWidth="2" strokeDasharray="9 8"/></>}
      <g>{segments.map(segment => {
        const key = segment.key, metrics = assessments?.[key], score = scores[key];
        const state = referenceOnly?'unavailable':hr && metrics?.answered===0 ? 'not_assessed' : metrics?.state ?? (score == null ? 'not_assessed' : score >= 80 ? 'conform' : score >= 65 ? 'partial' : 'nonconform');
        const tone = state === 'conform' ? 'positive' : state === 'partial' ? 'attention' : state === 'nonconform' || state === 'blocked' ? 'negative' : 'neutral';
        const label = auditArrowThemeLabel(key,locale,themeLabels?.[key],true);
        const status = auditArrowStateLabel(state,locale,metrics?.label==='Résultat historique non capturé');
        const formattedScore=score==null?null:formatP6Percent(score,{precision:2,locale});
        const progress = metrics ? `${metrics.answered}/${metrics.total}` : formattedScore??'—';
        const detail = referenceOnly?`${label} · ${status}`:`${label} · ${status} · Score ${formattedScore??(english?'unavailable':'non calculable')}${metrics?(english?` · ${progress} answered · ${metrics.unanswered} remaining · ${metrics.openActions} open actions · ${metrics.overdueActions} overdue · ${metrics.majorNcs+metrics.minorNcs} NC · ${metrics.reevaluations} reassessments`:` · ${progress} traitées · ${metrics.unanswered} restantes · ${metrics.openActions} actions ouvertes · ${metrics.overdueActions} en retard · ${metrics.majorNcs+metrics.minorNcs} NC · ${metrics.reevaluations} réévaluations`):''}`;
        const lines = labelLines(auditArrowThemeLabel(key,locale,themeLabels?.[key],expanded), Math.max(12, Math.floor(segment.width / (expanded ? 6 : 7))));
        const textY = !hr && key === 'R' ? 275 : segment.y;
        const textX = !hr && key === 'R' ? 1270 : segment.x;
        return <g key={key} data-p6-audit-process-segment data-domain={segment.domain} data-state={state} role={selectTheme ? 'button' : 'img'} tabIndex={selectTheme ? 0 : undefined} aria-label={(segment.order + 1) + '. ' + detail} onClick={selectTheme ? () => selectTheme(key) : undefined} onKeyDown={selectTheme ? event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectTheme(key); } } : undefined} className="p6-audit-arrow-segment">
          <title>{detail}</title>
          <polygon points={segment.points} className={p6DiagramTones[tone]} stroke="var(--p6-table-header-text)" strokeOpacity=".55" strokeWidth="1.25"/>
          <text x={textX} y={textY - (lines.length - 1) * 7 - (expanded ? 8 : 0)} textAnchor="middle" fill="var(--p6-table-text)" className="pointer-events-none font-semibold" fontSize={expanded ? 13 : 15}>
            {lines.map((line, index) => <tspan key={index} x={textX} dy={index ? 14 : 0}>{line}</tspan>)}
            {!referenceOnly&&<tspan x={textX} dy="15" className="font-normal" fontSize={12}>{state === 'non_applicable' ? auditArrowStateLabel(state,locale) : progress}</tspan>}
            {(expanded || hr) && <tspan x={textX} dy="12" className="font-normal" fontSize={10}>{formattedScore?`${formattedScore} · ${status}`:status}</tspan>}
          </text>
        </g>;
      })}</g>
      {!hr && <><text x="185" y="82" textAnchor="middle" fill="var(--p6-table-text)" fontSize="18" fontWeight="800" letterSpacing="3">{english?'PRESALES':'AVV'}</text>
      <text x="920" y="82" textAnchor="middle" fill="var(--p6-table-text)" fontSize="18" fontWeight="800" letterSpacing="3">DELIVERY</text>
      <line x1="35" y1="250" x2="1465" y2="250" stroke="var(--p6-table-header-text)" strokeWidth="1.5" opacity=".55"/>
      <text x="185" y="477" textAnchor="middle" fill="var(--p6-table-header-text)" fontSize="13">{english?'Qualification · commitment · Go/No-Go decision':'Qualification · engagement · décision Go/No-Go'}</text>
      <text x="920" y="477" textAnchor="middle" fill="var(--p6-table-header-text)" fontSize="13">{english?'Planning · execution · control · acceptance · lessons learned':'Planification · exécution · maîtrise · acceptation · capitalisation'}</text></>}
    </svg>
    </div>
    <div className="mt-2 space-y-2 text-xs text-slate-500 dark:text-slate-400 xl:hidden">
      <p>{english?'Scroll horizontally to explore the arrow.':'Faites défiler la flèche horizontalement.'}</p>
      {selectTheme && <label className="block">{english?'Open a theme':'Ouvrir un thème'}<select className={`${goldenInputClassName} mt-1 w-full`} value="" onChange={event => { if(event.target.value) selectTheme(event.target.value); }}><option value="">{english?'Select a theme…':'Choisir un thème…'}</option>{segments.map(segment => <option key={segment.key} value={segment.key}>{auditArrowThemeLabel(segment.key,locale,themeLabels?.[segment.key],true)}</option>)}</select></label>}
    </div>
  </div>;
}
