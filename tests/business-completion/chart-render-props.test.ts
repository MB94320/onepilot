import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {Geographies,ComposableMap,ZoomableGroup} from 'react-simple-maps';
import ts from 'typescript';
import {p6ChartExactValue,p6DonutPresentation} from '../../src/lib/p6-ui/chartPresentation.ts';
import {getP6AnalyticsCopy} from '../../src/lib/p6-ui/analyticsCopy.ts';
import {renderToStaticMarkup} from 'react-dom/server';

test('chart enhancement preserves actual map render-prop callbacks and geometry instead of mapping them as children',()=>{
 const source=readFileSync('src/components/p6/P6ChartPlot.tsx','utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 const require=createRequire(import.meta.url),exports:Record<string,unknown>={};
 // Exercise the real TSX implementation without writing compiled artifacts or
 // invoking child components/hooks. Only its presentation helper is injected.
 new Function('require','exports',compiled)((name:string)=>name==='@/lib/p6-ui/chartPresentation'?{p6ChartExactValue}:name==='./p6SelectorLanguage'?{useP6SelectorLanguage:()=>'EN'}:require(name),exports);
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
 assert.match(markup,/Exact values/);assert.match(markup,/125 €/);assert.match(markup,/80 %/);assert.doesNotMatch(markup,/€ \/ %/);
});
