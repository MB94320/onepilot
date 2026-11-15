import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {sortGoldenRows} from '../../src/lib/projects/goldenModel.ts';
import {getP6SurfaceCopy} from '../../src/lib/p6-ui/surfaceCopy.ts';
import {tableFocusScrollDelta} from '../../src/lib/p6-ui/tableFocus.ts';
test('Keyboard focus is revealed beside the actual sticky first column',()=>{
 assert.equal(tableFocusScrollDelta(368,546,180,370),176);
 assert.equal(tableFocusScrollDelta(100,278,180,370),-80);
 assert.equal(tableFocusScrollDelta(184,362,180,370),0);
});
test('An oversized field aligns its start and an impossible viewport does not jump',()=>{
 assert.equal(tableFocusScrollDelta(300,700,180,370),120);
 assert.equal(tableFocusScrollDelta(368,546,380,370),0);
});

test('Golden table leaves focused sticky actions in place and reveals ordinary cells',()=>{
 const table=readFileSync(new URL('../../src/components/golden/GoldenTable.tsx',import.meta.url),'utf8');
 assert.ok(table.includes("pinnedCell=cell.dataset.stickyColumn==='true'||cell.dataset.stickyActions==='true'"));
 assert.ok(table.includes("if(pinnedCell&&getComputedStyle(cell).position==='sticky')return"));
 assert.ok(table.includes('viewport.scrollLeft+=tableFocusScrollDelta'));
});

test('keyboard rows remain below the sticky header and inside the viewport',()=>{
 assert.equal(tableFocusScrollDelta(112,142,140,320),-28);
 assert.equal(tableFocusScrollDelta(305,335,140,320),15);
 assert.equal(tableFocusScrollDelta(140,172,140,320),0);
 const table=readFileSync(new URL('../../src/components/golden/GoldenTable.tsx',import.meta.url),'utf8');
 assert.match(table,/viewport\.scrollTop\+=tableFocusScrollDelta[\s\S]+header\?\.bottom/);
 assert.match(table,/sibling\.focus\(\{ preventScroll: true \}\)/);
});

test('GoldenTable keeps the caller order when sorting was done before pagination',()=>{
 const source=readFileSync(new URL('../../src/components/golden/GoldenTable.tsx',import.meta.url),'utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const localRequire=createRequire(import.meta.url);
 const deps:Record<string,unknown>={
  '@/components/p6/P6Progress':{},
  '@/lib/p6-ui/cellPresentation':{p6CalendarDisplay:()=>null,p6ProgressValue:()=>undefined},
  '@/components/p6/P6SemanticBadge':{},
  '@/lib/business/semantics':{businessBadgeMetadata:()=>null},
  '@/components/ui/ActionMenu':{},
  '@/lib/projects/goldenModel':{sortGoldenRows},
  './golden.css':{},
  '@/lib/p6-ui/columnFilters':{},
  '@/lib/p6-ui/tableFocus':{tableFocusScrollDelta},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=> 'EN'},
  '@/lib/p6-ui/surfaceCopy':{getP6SurfaceCopy},
 };
 const exports:Record<string,unknown>={};
 new Function('require','exports',compiled)((name:string)=>Object.hasOwn(deps,name)?deps[name]:localRequire(name),exports);
 const GoldenTable=exports.GoldenTable as React.ComponentType<Record<string,unknown>>;
 const props={label:'Records',rows:[{id:'1',name:'Zulu'},{id:'2',name:'Alpha'}],
  columns:[{key:'name',label:'Name',value:(row:{name:string})=>row.name}],sortState:{key:'name',direction:'asc'}};
 const render=(overrides:Record<string,unknown>)=>renderToStaticMarkup(React.createElement(GoldenTable,{...props,...overrides}));
 assert.match(render({rowsAlreadySorted:true}),/aria-sort="ascending"[\s\S]+Zulu[\s\S]+Alpha/);
 assert.match(render({}),/aria-sort="ascending"[\s\S]+Alpha[\s\S]+Zulu/);
 const forbidden=render({columns:[{...props.columns[0],sortable:false}]});
 assert.match(forbidden,/Zulu[\s\S]+Alpha/);
 assert.doesNotMatch(forbidden,/aria-sort=|<button/);
});
