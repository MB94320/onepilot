"use client";
import {createContext, useContext, type ComponentProps} from 'react';
import {Tooltip, XAxis, YAxis} from 'recharts';
import {formatP6Currency, formatP6Number, formatP6Percent} from '@/lib/p6-ui/formatters';
import {p6ChartAxis, p6ChartTooltip} from '@/lib/p6-ui/chartStyle';
import {getP6AnalyticsCopy} from '@/lib/p6-ui/analyticsCopy';
import {useP6SelectorLanguage} from './p6SelectorLanguage';

export const P6ChartUnitContext=createContext<{unit?:string;series:Record<string,string>}>({series:{}});
function display(value:unknown, unit:string|undefined, language:string) {
  if(typeof value!=='number'||!Number.isFinite(value))return getP6AnalyticsCopy(language).missing;
  const locale=language==='EN'?'en':'fr';
  const symbol=unit?.trim();
  return symbol==='€'?formatP6Currency(value,{locale}):symbol==='%'?formatP6Percent(value,{locale}):`${formatP6Number(value,{locale})}${symbol?` ${symbol}`:''}`;
}
/** Presentation-only adapter: the dataset and business calculations stay numeric. */
export function P6ChartXAxis(props:ComponentProps<typeof XAxis>) {
  return <XAxis {...p6ChartAxis} interval="preserveStartEnd" minTickGap={16} {...props} />;
}
export function P6ChartYAxis(props:ComponentProps<typeof YAxis>) {
  const context=useContext(P6ChartUnitContext);
  const language=useP6SelectorLanguage();
  const unit=props.unit??context.unit;
  return <YAxis {...p6ChartAxis} {...props} unit={undefined} tickFormatter={props.tickFormatter??(props.type==='category'?undefined:(value)=>display(value,unit,language))} />;
}
export function P6ChartTooltip(props:ComponentProps<typeof Tooltip>) {
  const context=useContext(P6ChartUnitContext);
  const language=useP6SelectorLanguage();
  return <Tooltip {...p6ChartTooltip} {...props} formatter={props.formatter??((value,name,item)=>[display(value,context.series[String(item.dataKey)]??context.unit,language),name])} />;
}
