"use client";
import type {ReactNode} from 'react';
import {P6Button} from '@/components/p6/P6Primitives';
import {goldenDatasetSelectClassName} from '@/components/golden/GoldenPage';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {resourceWorkloadChartCopy,type ResourceWorkloadScenario,type ResourceWorkloadFocus,type ResourceChartShape} from '@/lib/hr/resourceWorkloadChart';
import type {ResourceWorkloadUnit} from '@/lib/hr/resourceWorkloadUnits';
/** Shared compact settings row. Only real controls are supplied by each scope. */
export function ResourceWorkloadViewControls({scenario,focus,unit,onScenario,onFocus,onUnit,periodControls,navigation,periodDetails,representation}:{scenario:ResourceWorkloadScenario;focus:ResourceWorkloadFocus;unit:ResourceWorkloadUnit;onScenario:(value:ResourceWorkloadScenario)=>void;onFocus:(value:ResourceWorkloadFocus)=>void;onUnit:(value:ResourceWorkloadUnit)=>void;periodControls?:ReactNode;navigation?:ReactNode;periodDetails?:ReactNode;representation?:{shape:ResourceChartShape;onShape:(value:ResourceChartShape)=>void}}){
 const copy=resourceWorkloadChartCopy(useP6SelectorLanguage()==='EN');
 return <div data-p6-workload-primary-controls className="space-y-2"><div data-p6-workload-settings-row className="flex min-w-0 flex-wrap items-center gap-2">
 <label className="flex min-w-0 items-center gap-2 text-xs"><span>{copy.view}</span><select aria-label={copy.scenario} className={goldenDatasetSelectClassName+' min-w-0 max-w-full'} value={scenario} onChange={event=>onScenario(event.target.value as ResourceWorkloadScenario)}><option value="forecast">{copy.forecast}</option><option value="actual">{copy.operational}</option><option value="both">{copy.comparison}</option></select></label>
 <label className="flex min-w-0 items-center gap-2 text-xs"><span>{copy.unit}</span><select aria-label={copy.workloadUnit} className={goldenDatasetSelectClassName} value={unit} onChange={event=>onUnit(event.target.value as ResourceWorkloadUnit)}><option value="hours">{copy.hours}</option><option value="days">{copy.days}</option><option value="fte">{copy.fte}</option></select></label>
 {representation&&<label className="flex min-w-0 items-center gap-2 text-xs">
  <span>{copy.chartLabel}</span>
  <select aria-label={copy.representation} className={goldenDatasetSelectClassName} value={representation.shape}
   onChange={event=>representation.onShape(event.target.value as ResourceChartShape)}>
   <option value="combined">{copy.shapeCombined}</option>
   <option value="bars">{copy.shapeBars}</option>
   <option value="lines">{copy.shapeLines}</option>
  </select>
 </label>}
 {periodControls}
 <P6Button aria-pressed={focus==='deltas'} variant={focus==='deltas'?'secondary':'ghost'} onClick={()=>onFocus(focus==='deltas'?'loads':'deltas')}>{focus==='deltas'?copy.hideDelta:copy.showDelta}</P6Button>
 {navigation&&!periodDetails&&<div className="ml-auto shrink-0">{navigation}</div>}
 </div>{periodDetails&&<div data-p6-workload-date-navigation className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">{periodDetails}{navigation&&<div className="shrink-0">{navigation}</div>}</div>}
 </div>;
}
