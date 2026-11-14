'use client';
import {Children,cloneElement,isValidElement,useEffect,useRef,useState,type ComponentProps,type ReactElement,type ReactNode} from 'react';
import {Bar,BarChart,LabelList,ResponsiveContainer} from 'recharts';
import {p6ChartExactValue} from '@/lib/p6-ui/chartPresentation';
import type {P6ChartExportConfig} from './P6ChartCard';
import {useP6SelectorLanguage} from './p6SelectorLanguage';

type ResponsiveChart = ReactElement<ComponentProps<typeof ResponsiveContainer>>;
type PlotSize = {width:number;height:number};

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
  if(child.type===BarChart){
   const chart=child.props as ComponentProps<typeof BarChart>;
   const horizontalBars=chart.layout==='vertical';
   const margin={...chart.margin,top:Math.max(chart.margin?.top??5,24),right:Math.max(chart.margin?.right??5,horizontalBars?48:8)};
   return cloneElement(child as ReactElement<ComponentProps<typeof BarChart>>,{margin,children:visit(nested,horizontalBars)});
  }
  if(child.type===Bar&&config.data.length<=12){
   const bar=child.props as ComponentProps<typeof Bar>;
   const labelled=bar.label!=null||Children.toArray(nested).some(node=>isValidElement(node)&&node.type===LabelList);
   if(!labelled){
    const series=config.series.find(item=>item.key===bar.dataKey);
    return cloneElement(child,{children:<>{visit(nested,vertical)}<LabelList dataKey={bar.dataKey} position={vertical?'right':'top'} fontSize={11} fill="var(--p6-table-text)" formatter={value=>p6ChartExactValue(value,series?.unit??config.unit,language)}/></>});
   }
  }
  return nested===undefined?child:cloneElement(child,{children:visit(nested,vertical)});
 });
 return <>{visit(children)}</>;
}
