import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {Geographies,ComposableMap,ZoomableGroup} from 'react-simple-maps';
import {Bar,BarChart,ComposedChart,LineChart,Line,ResponsiveContainer,Tooltip} from 'recharts';
import ts from 'typescript';
import {p6ChartExactValue,p6DonutPresentation} from '../../src/lib/p6-ui/chartPresentation.ts';
import {getP6AnalyticsCopy} from '../../src/lib/p6-ui/analyticsCopy.ts';
import {p6ChartTooltip} from '../../src/lib/p6-ui/chartStyle.ts';
import {renderToStaticMarkup} from 'react-dom/server';

test('chart enhancement preserves actual map render-prop callbacks and geometry instead of mapping them as children',()=>{
 const source=readFileSync('src/components/p6/P6ChartPlot.tsx','utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 const require=createRequire(import.meta.url),exports:Record<string,unknown>={};
 // Exercise the real TSX implementation without writing compiled artifacts or
 // invoking child components/hooks. Only its presentation helper is injected.
 new Function('require','exports',compiled)((name:string)=>name==='@/lib/p6-ui/chartPresentation'?{p6ChartExactValue}:name==='@/lib/p6-ui/chartStyle'?{p6ChartTooltip}:name==='./p6SelectorLanguage'?{useP6SelectorLanguage:()=>'EN'}:require(name),exports);
 const callback=()=>React.createElement('path',{'data-geometry':'unchanged'});
 const original=React.createElement(Geographies,{geography:{type:'FeatureCollection',features:[]}},callback as unknown as React.ReactNode);
 const tree=React.createElement(ComposableMap,null,React.createElement(ZoomableGroup,null,original));
 const enhance=exports.P6ChartPlot as (props:{children:React.ReactNode;config:unknown})=>React.ReactElement<{children:React.ReactNode}>;
 const result=enhance({children:tree,config:{type:'matrix',data:[],series:[]}});
 let preserved:unknown;
 const visit=(node:React.ReactNode)=>React.Children.forEach(node,child=>{if(!React.isValidElement<{children?:React.ReactNode}>(child))return;if(child.type===Geographies)preserved=child;else visit(child.props.children);});
 visit(result);
 const kept=preserved as React.ReactElement<{children:unknown;geography:unknown}>;
 assert.equal(kept.type,original.type);assert.equal(kept.props.geography,original.props.geography);assert.equal(kept.props.children,callback);
});

test('shared responsive plots defer Recharts until the frame reports positive dimensions',()=>{
 const source=readFileSync('src/components/p6/P6ChartPlot.tsx','utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 const require=createRequire(import.meta.url);
 const viewport={clientWidth:0,clientHeight:0};
 let measure:()=>void=()=>assert.fail('The plot must observe a hidden frame');
 let observed=0,disconnected=0;
 class ResizeObserver {
  constructor(callback:()=>void){measure=callback;}
  observe(){observed++;}
  disconnect(){disconnected++;}
 }
 let measured:{width:number;height:number}|null=null;
 let effect:(()=>void|(()=>void))|undefined;
 const dependencies:Record<string,unknown>={
  react:{...React,useRef:()=>({current:viewport}),useState:()=>[measured,(size:typeof measured)=>{measured=size;}],useEffect:(mount:typeof effect)=>{effect=mount;}},
  '@/lib/p6-ui/chartPresentation':{p6ChartExactValue},'@/lib/p6-ui/chartStyle':{p6ChartTooltip},'./p6SelectorLanguage':{useP6SelectorLanguage:()=>'EN'},
 };
 const exports:Record<string,unknown>={};
 new Function('require','exports','ResizeObserver',compiled)((name:string)=>Object.hasOwn(dependencies,name)?dependencies[name]:require(name),exports,ResizeObserver);
 const Plot=exports.P6ChartPlot as React.ComponentType<React.PropsWithChildren<{config:unknown}>>;
 const data=[{name:'ORION',value:17}];
 const line=React.createElement(LineChart,{data},React.createElement(Line,{dataKey:'value',isAnimationActive:false}));
 const chart=React.createElement(ResponsiveContainer,{width:'100%',height:'100%',onResize:()=>{},children:line});
 const config={type:'line',data,series:[{key:'value'}]};
 const render=()=>renderToStaticMarkup(React.createElement(Plot,{config},chart));
 const measuring=render();
 assert.match(measuring,/data-p6-responsive-plot="measuring"/);
 assert.doesNotMatch(measuring,/recharts-responsive-container|<svg/);
 const cleanup=effect?.();
 assert.equal(observed,1);
 viewport.clientWidth=352;
 measure();
 assert.equal(measured,null);
 viewport.clientHeight=298;
 measure();
 assert.deepEqual(measured,{width:352,height:298});
 assert.equal(disconnected,1);
 const ready=render();
 assert.match(ready,/data-p6-responsive-plot="ready"/);
 assert.match(ready,/recharts-responsive-container/);
 assert.match(ready,/width="352" height="298" class="recharts-wrapper"/);
 if(typeof cleanup==='function')cleanup();
});

test('Golden chart follows the bar orientation and preserves custom shapes, stacks and tooltip formatters',()=>{
 const source=readFileSync('src/components/p6/P6ChartPlot.tsx','utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const require=createRequire(import.meta.url),exports:Record<string,unknown>={};
 const dependencies:Record<string,unknown>={
  '@/lib/p6-ui/chartPresentation':{p6ChartExactValue},
  '@/lib/p6-ui/chartStyle':{p6ChartTooltip},
  './p6SelectorLanguage':{useP6SelectorLanguage:()=>'EN'},
 };
 new Function('require','exports',compiled)((name:string)=>Object.hasOwn(dependencies,name)?dependencies[name]:require(name),exports);
 const enhance=exports.P6ChartPlot as (props:{children:React.ReactNode;config:unknown})=>React.ReactElement<{children:React.ReactNode}>;
 const data=[{name:'A',plain:-3,explicit:5,stacked:4,custom:8}];
 const format=():[string,string]=>['EUR 5','Cost'];
 const shape=()=>React.createElement('path');
 const bars=[
  React.createElement(Bar,{key:'plain',dataKey:'plain'}),
  React.createElement(Bar,{key:'explicit',dataKey:'explicit',radius:2}),
  React.createElement(Bar,{key:'stacked',dataKey:'stacked',stackId:'budget'}),
  React.createElement(Bar,{key:'custom',dataKey:'custom',shape}),
  React.createElement(Tooltip,{key:'tooltip',formatter:format,contentStyle:{padding:4}}),
 ];
 for(const [chart,layout,radius] of [[BarChart,'horizontal',[5,5,0,0]],[ComposedChart,'vertical',[0,5,5,0]]] as const){
  const tree=enhance({children:React.createElement(chart,{data,layout},bars),config:{type:'bar',data,series:[]}});
  const [result]=React.Children.toArray(tree.props.children) as React.ReactElement<{children:React.ReactNode;data:unknown}>[];
  assert.equal(result.props.data,data);
  const [plain,explicit,stacked,custom,tooltip]=React.Children.toArray(result.props.children) as React.ReactElement<Record<string,unknown>>[];
  assert.deepEqual(plain.props.radius,radius);
  assert.equal(explicit.props.radius,2);
  assert.equal(stacked.props.radius,undefined);
  assert.equal(custom.props.radius,undefined);
  assert.equal(custom.props.shape,shape);
  assert.equal(tooltip.props.formatter,format);
  assert.deepEqual(tooltip.props.contentStyle,{...p6ChartTooltip.contentStyle,padding:4});
 }
});

test('mixed-unit Pareto declares each series unit and the actual shared readout keeps euros distinct from percentages',()=>{
 const cockpit=readFileSync('src/components/p6/P6CommerceCockpit.tsx','utf8');
 const ast=ts.createSourceFile('cockpit.tsx',cockpit,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 let expression:ts.Expression|undefined;
 const visit=(node:ts.Node)=>{
  if(ts.isJsxOpeningElement(node)&&node.tagName.getText(ast)==='ProjectChartPanel'){
   const attributes=node.attributes.properties;
   if(attributes.some(item=>ts.isJsxAttribute(item)&&item.name.getText(ast)==='title'&&item.initializer?.getText(ast)==='{copy.pareto}')){
    const config=attributes.find(item=>ts.isJsxAttribute(item)&&item.name.getText(ast)==='exportConfig');
    if(config&&ts.isJsxAttribute(config)&&config.initializer&&ts.isJsxExpression(config.initializer))expression=config.initializer.expression;
   }
  }
  ts.forEachChild(node,visit);
 };
 visit(ast);assert.ok(expression);
 const compiledConfig=ts.transpileModule(`return (${expression.getText(ast)});`,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const config=new Function('paretoRows','p6ChartSeries','copy',compiledConfig)([{name:'QA',amount:125,cumulativePercent:80}],{primary:'#4f46e5',secondary:'#0284c7'},{pipeline:'Pipeline',cumulative:'Cumulative (%)',organisation:'Organisation'});
 assert.equal(config.series[0].unit,' €');assert.equal(config.series[1].unit,' %');assert.equal(config.unit,undefined);
 const compiledReadout=ts.transpileModule(readFileSync('src/components/p6/P6ChartComposition.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 const require=createRequire(import.meta.url),exports:Record<string,unknown>={};
 const dependencies:Record<string,unknown>={
  '@/lib/p6-ui/chartPresentation':{p6ChartExactValue,p6DonutPresentation},
  '@/lib/p6-ui/chartStyle':{},
  '@/lib/p6-ui/analyticsCopy':{getP6AnalyticsCopy},
  './p6SelectorLanguage':{useP6SelectorLanguage:()=>'EN'},
 };
 new Function('require','exports',compiledReadout)((name:string)=>Object.hasOwn(dependencies,name)?dependencies[name]:require(name),exports);
 const readout=exports.P6ChartReadout as (props:{config:unknown})=>React.ReactElement;
 const markup=renderToStaticMarkup(readout({config}));
 assert.match(markup,/<details data-p6-surface-legend="true"/);assert.doesNotMatch(markup,/<details[^>]* open=/);
 assert.match(markup,/<summary[^>]*>.*Show data.*Hide data.*<\/summary>/);
 assert.match(markup,/Exact values/);assert.match(markup,/€125/);assert.match(markup,/80 %/);assert.doesNotMatch(markup,/€ \/ %/);
});
