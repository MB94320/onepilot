"use client";
import {p6ExportDisplayValue} from '@/lib/p6-ui/exportDisplay';

import { createContext, useContext, useId, useRef, type ReactNode } from "react";
import { BarChart3 } from "lucide-react";
import { goldenPanelClassName } from "@/components/golden/GoldenPage";
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import DataExportMenu from "@/components/ui/DataExportMenu";
import { P6FullscreenSurface,exitP6FullscreenSurface,useP6SurfaceLayout } from "./P6FullscreenSurface";
import { P6ChartUnitContext } from "./P6ChartFormatting";
import { P6Button, P6EmptyState } from "./P6Primitives";
import {P6ChartReadout,P6DonutPlot} from './P6ChartComposition';
import {P6ChartPlot} from './P6ChartPlot';
import {p6RadarComplete} from '@/lib/p6-ui/chartPresentation';
import {getP6AnalyticsCopy} from '@/lib/p6-ui/analyticsCopy';
import {useP6SelectorLanguage} from './p6SelectorLanguage';

export type P6ChartType = "bar" | "line" | "radar" | "donut" | "matrix";
export type P6ChartSeries = {key: string; label: string; color: string; unit?:string};
export type P6ChartExportConfig = {type: P6ChartType; data: Array<Record<string,string | number | null>>; nameKey: string; series: P6ChartSeries[]; unit?: string; columnLabels?: Readonly<Record<string,string>>};
const P6ChartLayoutContext=createContext({expanded:false,availableHeight:0,exitFullscreen:()=>{}});
export const useP6ChartLayout=()=>useContext(P6ChartLayoutContext);

/** One chart frame and one copy/fullscreen engine. Copy captures the real chart, never a fabricated proxy. */
export function P6ChartCard({title, description, exportConfig, children, contentClassName = "h-[330px] min-h-[330px]",contentSizing='fixed',legend,showMatrixReadout=false,canCopy=true,canExport=true,copyData,readoutContent,expanded,onExpandedChange,width='standard',renderEmptyContent=false}: {title: string; description: string; exportConfig: P6ChartExportConfig; children: ReactNode; contentClassName?: string;contentSizing?:'fixed'|'intrinsic';legend?:ReactNode;showMatrixReadout?:boolean;canCopy?:boolean;canExport?:boolean;copyData?:string;readoutContent?:ReactNode;expanded?:boolean;onExpandedChange?:(expanded:boolean)=>void;width?:'standard'|'full';renderEmptyContent?:boolean}) {
  const target = useRef<HTMLElement>(null);
  const layout=useP6SurfaceLayout(target,32);
  const language = useP6SelectorLanguage();
  const copy = getP6AnalyticsCopy(language);
  const descriptionId = useId();
  const headingId = useId();
  const descriptionPanel = useRef<HTMLDivElement>(null);
  const fallbackColumns = new Map([['from', copy.from], ['to', copy.to], ['forecastComparable', copy.forecastComparable]]);
  const columns = [...new Set(exportConfig.data.flatMap(row => Object.keys(row)))].filter(key=>!['color','tone'].includes(key)).map(key => ({
    key,
    label: (exportConfig.columnLabels && Object.hasOwn(exportConfig.columnLabels, key) ? exportConfig.columnLabels[key] : undefined)
      ?? exportConfig.series.find(series => series.key === key)?.label
      ?? (key === exportConfig.nameKey ? copy.period : fallbackColumns.get(key) ?? key),
    value: (row: Record<string,string | number | null>) => p6ExportDisplayValue(row[key] ?? copy.missing, undefined, language === 'EN' ? 'en' : 'fr'),
  }));
  const readout=contentSizing==='fixed'&&!legend&&(exportConfig.type!=='matrix'||showMatrixReadout);
  const incompleteRadar=exportConfig.type==='radar'&&!p6RadarComplete(exportConfig.data,exportConfig.series.map(series=>series.key));
  const unavailablePlot=['bar','line'].includes(exportConfig.type)&&!exportConfig.data.some(row=>exportConfig.series.some(series=>typeof row[series.key]==='number'&&Number.isFinite(row[series.key])));
  return <P6FullscreenSurface surfaceRef={target} aria-labelledby={headingId} data-p6-expanded-preference={expanded===undefined?'uncontrolled':expanded?'expanded':'normal'} data-p6-chart-card data-p6-chart-width={width} data-p6-chart-type={exportConfig.type} data-p6-chart-sizing={contentSizing} className={`${goldenPanelClassName} flex flex-col${expanded?' project-visual-expanded':''}`} >
    <header className="p6-chart-card-header min-w-0 border-b border-indigo-100 bg-gradient-to-r from-indigo-50/75 via-white to-white px-4 py-3 dark:border-slate-700 dark:from-indigo-950/35 dark:via-slate-900 dark:to-slate-900">
      <div data-p6-chart-heading className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2 gap-y-1">
        <BarChart3 aria-hidden className="mt-0.5 size-4 text-indigo-600 dark:text-indigo-300" />
        <h3 id={headingId} title={title} className="min-w-0 break-words text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
        <div data-p6-chart-actions className="min-w-0 justify-self-end"><ProjectVisualActions onExpandedChange={onExpandedChange} canCopy={canCopy&&exportConfig.data.length>0} copyScope={canCopy&&copyData===undefined?JSON.stringify(exportConfig):undefined} copyData={copyData} copyDisabledReason={copy.copyDenied} targetRef={target} label={title} fileName="p6one-analyse" betweenActions={<DataExportMenu data={exportConfig.data} columns={columns} fileName="p6one-analyse" sheetName={title} disabled={!canExport} disabledReason={copy.exportDenied}/>}/></div>
      </div>
      <div data-p6-chart-description className="mt-1 min-h-10 min-w-0">
        {description && <>
          <button type="button" popoverTarget={descriptionId} title={description}
            onKeyDown={event => { if (event.key === 'Escape' && descriptionPanel.current?.matches(':popover-open')) event.stopPropagation(); }}
            className="line-clamp-2 max-w-full break-words rounded-sm text-left text-xs leading-5 text-slate-600 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-slate-300">
            {description}
          </button>
          <div ref={descriptionPanel} id={descriptionId} popover="auto" aria-labelledby={`${descriptionId}-title`}
            onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation(); }}
            className="fixed inset-0 m-auto max-h-[75vh] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            <h4 id={`${descriptionId}-title`} className="text-sm font-semibold">{title}</h4>
            <p className="my-3 break-words text-sm">{description}</p>
            <P6Button popoverTarget={descriptionId} popoverTargetAction="hide">{language === 'EN' ? 'Close' : 'Fermer'}</P6Button>
          </div>
        </>}
      </div>
    </header>
    {legend&&<div data-p6-surface-legend className="px-4 pt-3">{legend}</div>}
    {exportConfig.data.length === 0 && !renderEmptyContent ? <P6EmptyState title={copy.noData} description={copy.noChartData} /> : <>
      <div style={layout.expanded&&contentSizing==='fixed'?{height:layout.availableHeight}:undefined} className={`project-chart-content min-w-0 w-full shrink-0 p-4 ${contentClassName}`}>
        <P6ChartLayoutContext.Provider value={{...layout,exitFullscreen:()=>exitP6FullscreenSurface(target.current)}}>
          <P6ChartUnitContext.Provider value={{unit:exportConfig.unit,series:Object.fromEntries(exportConfig.series.filter(series=>series.unit).map(series=>[series.key,series.unit!]))}}>
            {exportConfig.type==='donut'?<P6DonutPlot config={exportConfig}/>:incompleteRadar?<P6EmptyState title={copy.radarUnavailable} description={copy.radarDetails}/>:contentSizing==='fixed'&&unavailablePlot?<P6EmptyState title={copy.measuresUnavailable} description={copy.measuresDetails}/>:contentSizing==='fixed'?<P6ChartPlot config={exportConfig}>{children}</P6ChartPlot>:children}
          </P6ChartUnitContext.Provider>
        </P6ChartLayoutContext.Provider>
      </div>
      {readoutContent??(readout&&<P6ChartReadout config={exportConfig}/>)}
    </>}
  </P6FullscreenSurface>;
}
