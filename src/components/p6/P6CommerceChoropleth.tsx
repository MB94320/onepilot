'use client';
import type {GeographicMeasure} from '@/lib/business/commerceGeography';
import {getP6GeographyCopy} from '@/lib/p6-ui/geographyCopy';
import {P6WorldChoropleth} from './P6WorldChoropleth';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
import {useWorkspaceQuery} from './useWorkspaceQuery';
import type {ComponentProps} from 'react';
import {goldenDatasetSelectClassName} from '@/components/golden/GoldenPage';
const mapMetricContext = {geoMetric:'pipeline'};

/** Commerce adapter over the shared ISO/world Golden map. */
export function P6CommerceChoropleth({measures,scopeLabel,periodLabel,unlocated=0,partialSource=false,canExport,renderSelection}:{measures:readonly GeographicMeasure[];scopeLabel?:string;periodLabel?:string;unlocated?:number;partialSource?:boolean;canExport?:boolean;renderSelection?:ComponentProps<typeof P6WorldChoropleth>['renderSelection']}){
 const copy=getP6GeographyCopy(useP6SelectorLanguage());
 const [context,updateContext]=useWorkspaceQuery(mapMetricContext);
 const volume=context.geoMetric==='opportunities';
 const metricLabel=volume?copy.opportunityVolume:copy.pipeline;
 return <P6WorldChoropleth
  title={volume ? metricLabel : copy.pipelineTitle}
  description={`${scopeLabel?`${scopeLabel} · `:''}${volume?copy.opportunityDetails:copy.pipelineDetails}`}
  period={periodLabel??copy.accessibleDates}
  unlocated={unlocated}
  partialSource={partialSource}
  canExport={canExport}
  renderSelection={renderSelection}
  indicatorControl={<label className="grid gap-1"><span>{copy.indicator}</span>
    <select className={goldenDatasetSelectClassName} value={volume?'opportunities':'pipeline'} onChange={event=>updateContext({geoMetric:event.target.value==='opportunities'?'opportunities':'pipeline'})}>
      <option value="pipeline">{copy.pipeline}</option><option value="opportunities">{copy.opportunityVolume}</option>
    </select>
  </label>}
  measures={measures.map(measure=>({country:measure.country,region:measure.region,count:measure.count,value:volume?measure.count:measure.amount,knownValue:volume?undefined:measure.knownAmount}))}
  metricLabel={metricLabel}
  metricFormat={volume?{unit:'count'}:{unit:'currency',currency:'EUR',precision:0}}
 />;
}
