'use client';
import {Children,cloneElement,isValidElement,useEffect,useRef,useState,type ComponentProps,type ReactElement,type ReactNode} from 'react';
import {Bar,BarChart,ComposedChart,LabelList,ResponsiveContainer,Tooltip} from 'recharts';
import {p6ChartTooltip} from '@/lib/p6-ui/chartStyle';
import {p6ChartExactValue} from '@/lib/p6-ui/chartPresentation';
import type {P6ChartExportConfig} from './P6ChartCard';
import {useP6SelectorLanguage} from './p6SelectorLanguage';

type ResponsiveChart = ReactElement<ComponentProps<typeof ResponsiveContainer>>;
type PlotSize = {width:number;height:number};

// Recharts keeps widths and heights signed. The same radius therefore follows
// the data end for positive and negative bars on either orientation.
const columnEndRadius: NonNullable<ComponentProps<typeof Bar>['radius']> = [5, 5, 0, 0];
const rowEndRadius: NonNullable<ComponentProps<typeof Bar>['radius']> = [0, 5, 5, 0];

/** Recharts defaults to -1 before its resize observer measures the plot. */
function MeasuredResponsivePlot({container,children}:{container:ResponsiveChart;children:ReactNode}){
 const frame=useRef<HTMLDivElement>(null);
 const [initialDimension,setInitialDimension]=useState<PlotSize|null>(null);
 useEffect(()=>{
  const element=frame.current;
  if(!element)return;
  const measure=()=>{
   const width=element.clientWidth;
   const height=element.clientHeight;
   if(width<=0||height<=0)return false;
   setInitialDimension({width,height});
   return true;
  };
  if(measure()||typeof ResizeObserver==='undefined')return;
  const observer=new ResizeObserver(()=>{
   if(measure())observer.disconnect();
  });
  observer.observe(element);
  return ()=>observer.disconnect();
 },[]);
 return <div ref={frame} data-p6-responsive-plot={initialDimension?'ready':'measuring'} className="h-full min-h-0 w-full min-w-0">
  {initialDimension&&cloneElement(container,{width:'100%',height:'100%',minHeight:1,initialDimension,children})}
 </div>;
}

/** Enhance standard chart JSX, never execute or introspect a child component. */
export function P6ChartPlot({children,config}:{children:ReactNode;config:P6ChartExportConfig}){
 const language=useP6SelectorLanguage();
 const visit=(nodes:ReactNode,vertical=false):ReactNode=>Children.map(nodes,child=>{
  if(!isValidElement<{children?:ReactNode}>(child))return child;
  const nested=child.props.children;
  // Render props are opaque callbacks, not ReactNode collections. Traversing
  // them with Children.map replaces the callback and breaks consumers such as
  // react-simple-maps Geographies ("children is not a function").
  if(typeof nested==='function')return child;
  if(child.type===ResponsiveContainer)return <MeasuredResponsivePlot container={child as ResponsiveChart}>{visit(nested,vertical)}</MeasuredResponsivePlot>;
  if(child.type===BarChart||child.type===ComposedChart){
   const chart=child.props as ComponentProps<typeof BarChart>;
   const horizontalBars=chart.layout==='vertical';
   const margin={...chart.margin,top:Math.max(chart.margin?.top??5,24),right:Math.max(chart.margin?.right??5,horizontalBars?48:8)};
   return cloneElement(child as ReactElement<ComponentProps<typeof BarChart>>,{margin,children:visit(nested,horizontalBars)});
  }
  if (child.type === Tooltip) {
   const tooltip = child as ReactElement<ComponentProps<typeof Tooltip>>;
   const {contentStyle, labelStyle, itemStyle} = tooltip.props;
   return cloneElement(tooltip, {
    contentStyle: {...p6ChartTooltip.contentStyle, ...contentStyle},
    labelStyle: {...p6ChartTooltip.labelStyle, ...labelStyle},
    itemStyle: {...p6ChartTooltip.itemStyle, ...itemStyle},
   });
  }
  if (child.type === Bar) {
   const bar = child as ReactElement<ComponentProps<typeof Bar>>;
   const {dataKey, label, radius, shape, stackId} = bar.props;
   const endRadius = radius ?? (shape == null && stackId == null ? (vertical ? rowEndRadius : columnEndRadius) : undefined);
   const hasLabel = label != null || Children.toArray(nested).some(node => isValidElement(node) && node.type === LabelList);
   if (!hasLabel && config.data.length <= 12) {
    const series = config.series.find(item => item.key === dataKey);
    return cloneElement(bar, {
     radius: endRadius,
     children: <>{visit(nested, vertical)}<LabelList dataKey={dataKey} position={vertical ? 'right' : 'top'} fontSize={11} fill="var(--p6-table-text)" formatter={value => p6ChartExactValue(value, series?.unit ?? config.unit, language)}/></>,
    });
   }
   return cloneElement(bar, {radius: endRadius, children: visit(nested, vertical)});
  }
  return nested===undefined?child:cloneElement(child,{children:visit(nested,vertical)});
 });
 return <>{visit(children)}</>;
}
