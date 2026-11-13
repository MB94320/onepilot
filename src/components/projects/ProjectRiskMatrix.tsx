"use client";

import { goldenPanelClassName, goldenPanelHeaderClassName, goldenSectionTitleClassName } from "@/components/golden/GoldenPage";

import { useRef, useState } from "react";
import { ShieldAlert } from "lucide-react";

import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import { P6SemanticBadge } from "@/components/p6/P6Primitives";
import { P6WorkflowSelector } from "@/components/p6/P6LocalSectionSelect";
import {useP6SurfaceLayout} from '@/components/p6/P6FullscreenSurface';
import DataExportMenu from '@/components/ui/DataExportMenu';
import {projectRiskMatchesMatrixCell,type ProjectRiskExposure,type ProjectRiskMatrixCell} from '@/lib/projects/projectRiskMatrixSelection';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';

export type ProjectRiskMatrixRow = Readonly<{
  id?: unknown;
  code?: unknown;
  title?: unknown;
  probability?: unknown;
  impact?: unknown;
  residual_probability?: unknown;
  residual_impact?: unknown;
  count?: unknown;
  archived_at?: unknown;
}>;

export const projectRiskProbabilityLabels = ["Improbable", "Possible", "Probable", "Très probable"] as const;
export const projectRiskImpactLabels = { 4: "Majeur", 3: "Sérieux", 2: "Moyen", 1: "Faible" } as const;
const englishProbabilityLabels=['Unlikely','Possible','Likely','Very likely'] as const;
const englishImpactLabels={4:'Major',3:'Serious',2:'Moderate',1:'Minor'} as const;

export function projectRiskLevel(score: number,english=false) {
  if (score >= 12) return { label: english?'Unacceptable':'Inacceptable', className: "border-rose-200 bg-rose-200 text-rose-950 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-200" };
  if (score >= 8) return { label: english?'Critical':'Critique', className: "border-rose-200 bg-rose-100 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200" };
  if (score >= 4) return { label: english?'Significant':'Significatif', className: "border-amber-200 bg-amber-200 text-amber-950 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-200" };
  return { label: english?'Negligible':'Négligeable', className: "border-emerald-200 bg-emerald-200 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200" };
}

export function ProjectRiskMatrixGrid({ risks, compact = false, residual = false, availableHeight, selectedCell, onSelectCell }: Readonly<{ risks: readonly ProjectRiskMatrixRow[]; compact?: boolean; residual?: boolean; availableHeight?: number;selectedCell?:ProjectRiskMatrixCell|null;onSelectCell?:(cell:ProjectRiskMatrixCell)=>void }>) {
  const exposure= residual?'residual':'gross';
  const english=useP6SelectorLanguage()==='EN';
  const probabilities=english?englishProbabilityLabels:projectRiskProbabilityLabels;
  const impacts=english?englishImpactLabels:projectRiskImpactLabels;
  return <div data-visual-kind="risk-matrix" data-visual-diagram className="min-w-[620px]">
    <div style={availableHeight?{height:Math.max(280,availableHeight-64),gridTemplateRows:'auto repeat(4,minmax(0,1fr))'}:undefined} className={`grid grid-cols-[110px_repeat(4,minmax(110px,1fr))] ${compact ? "gap-1.5" : "gap-2"}`}>
      <span />
      {probabilities.map((label) => <span key={label} className="px-2 pb-1 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-300">{label}</span>)}
      {([4,3,2,1] as const).flatMap((impact) => [
        <span key={`impact-${impact}`} className="flex items-center text-xs font-semibold text-slate-600 dark:text-slate-300">{impacts[impact]}</span>,
        ...probabilities.map((probabilityLabel, index) => {
          const probability = index + 1;
          const score = probability * impact;
          const level = projectRiskLevel(score,english);
          const cell:ProjectRiskMatrixCell={exposure,probability,impact};
          const cellCount=risks.filter(risk=>projectRiskMatchesMatrixCell(risk,cell)).reduce((total,risk)=>total+(risk.count==null?1:Number(risk.count||0)),0);
          const label=`${cellCount} ${english?'risk(s)':'risque(s)'} · ${probabilityLabel} × ${impacts[impact]}`;
          const selected=selectedCell?.exposure===exposure&&selectedCell.probability===probability&&selectedCell.impact===impact;
          const attributes={ 'data-risk-cell':'', 'data-probability':probability, 'data-impact':impact, 'data-count':cellCount, title:label,
            className:`flex ${availableHeight?'min-h-0':compact?'h-14':'h-20'} flex-col items-center justify-center rounded-xl border ${level.className}` };
          const content=<><strong className={compact?'text-lg font-semibold':'text-2xl font-semibold'}>{cellCount}</strong><span className="mt-1 text-[9px] font-semibold uppercase">{level.label}</span></>;
          return onSelectCell&&cellCount>0
            ? <button key={`${probability}-${impact}`} type="button" {...attributes} className={`${attributes.className} cursor-pointer focus-visible:outline-2 focus-visible:outline-indigo-700 ${selected?'ring-2 ring-indigo-600':''}`} aria-label={`${english?'Filter the register':'Filtrer le registre'} · ${label}`} aria-pressed={selected} onClick={()=>onSelectCell(cell)}>{content}</button>
            : <div key={`${probability}-${impact}`} {...attributes}>{content}</div>;
        }),
      ])}
    </div>
    <div className="mt-4 flex flex-wrap justify-center gap-3"><P6SemanticBadge label={projectRiskLevel(1,english).label} tone="success" /><P6SemanticBadge label={projectRiskLevel(4,english).label} tone="warning" /><P6SemanticBadge label={projectRiskLevel(8,english).label} tone="danger" /><P6SemanticBadge label={projectRiskLevel(12,english).label} tone="danger" /></div>
  </div>;
}

export default function ProjectRiskMatrix({ risks, title = "Matrice des risques 4 × 4", description = "Nombre de risques par combinaison probabilité × impact.", selectedCell, onSelectCell, onExposureChange }: Readonly<{ risks: readonly ProjectRiskMatrixRow[]; title?: string; description?: string; selectedCell?:ProjectRiskMatrixCell|null;onSelectCell?:(cell:ProjectRiskMatrixCell)=>void;onExposureChange?:()=>void }>) {
  const captureRef = useRef<HTMLElement | null>(null);
  const layout=useP6SurfaceLayout(captureRef,32);
  const english=useP6SelectorLanguage()==='EN';
  const [localExposure,setLocalExposure]=useState<ProjectRiskExposure>(selectedCell?.exposure??'gross');
  const exposure=selectedCell?.exposure??localExposure;
  const setExposure=(next:ProjectRiskExposure)=>{
   if(next===exposure)return;
   setLocalExposure(next);
   onExposureChange?.();
  };
  const exportRows=risks.filter(risk=>!risk.archived_at).map((risk,index)=>({id:String(risk.id??index),reference:String(risk.code??'Non renseignée'),title:String(risk.title??'Non renseigné'),exposure:exposure==='residual'?'Résiduel':'Brut',probability:String((exposure==='residual'?risk.residual_probability:risk.probability)??'Non évaluée'),impact:String((exposure==='residual'?risk.residual_impact:risk.impact)??'Non évalué')}));
  return <section ref={captureRef} data-p6-fullscreen-surface data-p6-risk-matrix className={`${goldenPanelClassName} fullscreen:overflow-auto`}>
    <header className={goldenPanelHeaderClassName + " flex flex-wrap items-center justify-between gap-3"}><div className="flex items-start gap-3"><span className="rounded-xl bg-rose-100 p-2.5 text-rose-700 dark:bg-rose-950 dark:text-rose-300"><ShieldAlert className="h-4 w-4" /></span><div><h3 className={goldenSectionTitleClassName}>{title}</h3><p className="mt-1 text-xs text-slate-500 dark:text-slate-300">{description}</p></div></div><ProjectVisualActions targetRef={captureRef} fileName="onepilot-matrice-risques" label="la matrice des risques" betweenActions={<DataExportMenu data={exportRows} columns={[{key:'reference',label:'Référence',value:r=>r.reference},{key:'title',label:'Risque',value:r=>r.title},{key:'exposure',label:'Évaluation',value:r=>r.exposure},{key:'probability',label:'Probabilité /4',value:r=>r.probability},{key:'impact',label:'Impact /4',value:r=>r.impact}]} fileName="p6one-matrice-risques" disabled={!exportRows.length}/>}/></header>
    <div className="p-4"><div data-p6-surface-legend className="mb-3"><P6WorkflowSelector label={english?'Risk exposure':'Exposition du risque'} items={[{key:"gross",label:english?'Gross risk':'Risque brut'},{key:"residual",label:english?'Residual risk':'Risque résiduel'}]} value={exposure} onChange={setExposure}/><p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{english?'Probability → · Impact ↑':'Probabilité → · Impact ↑'}</p>{onSelectCell&&<p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{layout.expanded?(english?'Exit expanded view to filter the risk register.':'Quittez la vue agrandie pour filtrer le registre des risques.'):(english?'Select a populated cell to filter the risk register.':'Sélectionnez une cellule renseignée pour filtrer le registre des risques.')}</p>}{exposure==="residual"&&<p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{risks.filter(risk=>!risk.archived_at&&(risk.residual_probability==null||risk.residual_impact==null)).length} {english?'risk(s) without a residual assessment are excluded from the matrix.':'risque(s) sans évaluation résiduelle : non positionnés, jamais assimilés à zéro.'}</p>}</div><div data-p6-risk-viewport className="overflow-x-auto" style={{maxHeight:'none'}}><ProjectRiskMatrixGrid risks={risks} residual={exposure==="residual"} selectedCell={selectedCell} onSelectCell={layout.expanded?undefined:onSelectCell} availableHeight={layout.expanded?layout.availableHeight:undefined}/></div></div>
  </section>;
}
