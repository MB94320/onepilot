"use client";
import {p6ExportDisplayValue} from '@/lib/p6-ui/exportDisplay';

import { createContext, useContext, useRef, type ReactNode } from "react";
import { BarChart3 } from "lucide-react";
import { goldenPanelClassName } from "@/components/golden/GoldenPage";
import ProjectVisualActions from "@/components/projects/ProjectVisualActions";
import DataExportMenu from "@/components/ui/DataExportMenu";
import { P6FullscreenSurface,exitP6FullscreenSurface,useP6SurfaceLayout } from "./P6FullscreenSurface";
import { P6ChartUnitContext } from "./P6ChartFormatting";
import { P6EmptyState } from "./P6Primitives";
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
  return <P6FullscreenSurface surfaceRef={target} data-p6-expanded-preference={expanded===undefined?'uncontrolled':expanded?'expanded':'normal'} data-p6-chart-card data-p6-chart-width={width} data-p6-chart-type={exportConfig.type} data-p6-chart-sizing={contentSizing} className={`${goldenPanelClassName} flex flex-col${expanded?' project-visual-expanded':''}`} >
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-indigo-100 bg-gradient-to-r from-indigo-50/75 via-white to-white px-4 py-3 dark:border-slate-700 dark:from-indigo-950/35 dark:via-slate-900 dark:to-slate-900">
      <div data-p6-chart-heading style={{flex:'1 1 22rem',minWidth:'min(100%, 22rem)'}} className="flex items-start gap-2"><BarChart3 aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-300"/><div className="min-w-0"><h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3><p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{description}</p></div></div>
      <div className="ml-auto shrink-0"><ProjectVisualActions onExpandedChange={onExpandedChange} canCopy={canCopy&&exportConfig.data.length>0} copyScope={canCopy&&copyData===undefined?JSON.stringify(exportConfig):undefined} copyData={copyData} copyDisabledReason={copy.copyDenied} targetRef={target} label={title} fileName="p6one-analyse" betweenActions={<DataExportMenu data={exportConfig.data} columns={columns} fileName="p6one-analyse" sheetName={title} disabled={!canExport} disabledReason={copy.exportDenied}/>}/></div>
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
