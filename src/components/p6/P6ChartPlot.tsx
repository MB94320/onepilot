'use client';
import {Children,cloneElement,isValidElement,type ComponentProps,type ReactElement,type ReactNode} from 'react';
import {Bar,BarChart,LabelList,ResponsiveContainer} from 'recharts';
import {p6ChartExactValue} from '@/lib/p6-ui/chartPresentation';
import type {P6ChartExportConfig} from './P6ChartCard';
import {useP6SelectorLanguage} from './p6SelectorLanguage';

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
  if(child.type===ResponsiveContainer)return cloneElement(child as ReactElement<ComponentProps<typeof ResponsiveContainer>>,{width:'100%',height:'100%',minHeight:1,children:visit(nested,vertical)});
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
