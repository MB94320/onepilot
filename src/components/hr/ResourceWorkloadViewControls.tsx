"use client";
import type {ReactNode} from 'react';
import {P6Button} from '@/components/p6/P6Primitives';
import {goldenDatasetSelectClassName} from '@/components/golden/GoldenPage';
import type {ResourceWorkloadScenario,ResourceWorkloadFocus} from '@/lib/hr/resourceWorkloadChart';
import type {ResourceWorkloadUnit} from '@/lib/hr/resourceWorkloadUnits';
/** Shared compact settings row. Only real controls are supplied by each scope. */
export function ResourceWorkloadViewControls({scenario,focus,unit,onScenario,onFocus,onUnit,periodControls,navigation,periodDetails}:{scenario:ResourceWorkloadScenario;focus:ResourceWorkloadFocus;unit:ResourceWorkloadUnit;onScenario:(value:ResourceWorkloadScenario)=>void;onFocus:(value:ResourceWorkloadFocus)=>void;onUnit:(value:ResourceWorkloadUnit)=>void;periodControls?:ReactNode;navigation?:ReactNode;periodDetails?:ReactNode}){
 return <div data-p6-workload-primary-controls className="space-y-2"><div data-p6-workload-settings-row className="flex min-w-0 flex-wrap items-center gap-2">
 <label className="flex min-w-0 items-center gap-2 text-xs"><span>Vue</span><select aria-label="Scénario de charge" className={goldenDatasetSelectClassName+' min-w-0 max-w-full'} value={scenario} onChange={event=>onScenario(event.target.value as ResourceWorkloadScenario)}><option value="forecast">Prévisionnel</option><option value="actual">Réel opérationnel</option><option value="both">Comparaison prévu / réel</option></select></label>
 <label className="flex min-w-0 items-center gap-2 text-xs"><span>Unité</span><select aria-label="Unité du plan de charge" className={goldenDatasetSelectClassName} value={unit} onChange={event=>onUnit(event.target.value as ResourceWorkloadUnit)}><option value="hours">Heures</option><option value="days">Jours-homme</option><option value="fte">ETP</option></select></label>
 {periodControls}
 <P6Button aria-pressed={focus==='deltas'} variant={focus==='deltas'?'secondary':'ghost'} onClick={()=>onFocus(focus==='deltas'?'loads':'deltas')}>{focus==='deltas'?'Masquer':'Afficher'} les sous/surcharges</P6Button>
 {navigation&&!periodDetails&&<div className="ml-auto shrink-0">{navigation}</div>}
 </div>{periodDetails&&<div data-p6-workload-date-navigation className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">{periodDetails}{navigation&&<div className="shrink-0">{navigation}</div>}</div>}
 </div>;
}
