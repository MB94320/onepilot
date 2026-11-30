import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { getP6AnalyticsCopy, p6ExportFailure } from "../../src/lib/p6-ui/analyticsCopy.ts";
import { isColumnFilterActive, matchesColumnFilter, nextColumnSort } from "../../src/lib/p6-ui/columnFilters.ts";
import { p6CopyDataText } from "../../src/lib/p6-ui/copyData.ts";
import { p6PaginationWindow, p6RequestedPage } from "../../src/lib/p6-ui/dataPagination.ts";
import { authorizeP6Export, type P6ExportPolicy } from "../../src/lib/p6-ui/exportAuthorization.ts";
import { p6ExportDisplayValue } from "../../src/lib/p6-ui/exportDisplay.ts";
import { formatP6Number } from "../../src/lib/p6-ui/formatters.ts";
import { getP6SurfaceCopy } from "../../src/lib/p6-ui/surfaceCopy.ts";
import { p6TableMatchesSearch } from "../../src/lib/p6-ui/tableSearch.ts";
import { readWorkspaceColumnFilters } from "../../src/lib/p6-ui/workspaceQuery.ts";
const read = (path: string) => readFileSync(path, "utf8");
const require = createRequire(import.meta.url);
type Component = React.ComponentType<Record<string, unknown>>;

function loadComponent(path: string, name: string, dependencies: Record<string, unknown>): Component {
  const result = ts.transpileModule(read(path),{
   compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true},
  }).outputText;
  const exports:Record<string,unknown>={};
  new Function("require","exports",result)(
    (id:string)=>Object.hasOwn(dependencies,id)?dependencies[id]:require(id),
    exports,
  );
  assert.equal(typeof exports[name],"function");
  return exports[name] as Component;
}

const noRender=()=>null;
const language={useP6SelectorLanguage:()=>"EN"};
const sortGoldenRows=<T,>(rows:T[])=>rows;

function loadGoldenTable(overrides: Record<string, unknown> = {}) {
  return loadComponent("src/components/golden/GoldenTable.tsx","GoldenTable",{
    "./golden.css":{},
    "@/components/p6/P6Progress":{P6Progress:noRender},
    "@/components/p6/P6SemanticBadge":{P6SemanticBadge:noRender},
    "@/components/p6/p6SelectorLanguage":language,
    "@/components/ui/ActionMenu":noRender,
    "@/lib/p6-ui/cellPresentation":{p6CalendarDisplay:()=>null,p6ProgressValue:()=>undefined},
    "@/lib/p6-ui/columnFilters":{nextColumnSort},
    "@/lib/p6-ui/tableFocus":{},
    "@/lib/business/semantics":{businessBadgeMetadata:()=>undefined},
    "@/lib/projects/goldenModel":{sortGoldenRows},
    "@/lib/p6-ui/surfaceCopy":{getP6SurfaceCopy},
    ...overrides,
  });
}

function loadDataTable(primitiveOverrides:Record<string,unknown>={}, overrides:Record<string,unknown>={}) {
  const Shell=({children,surfaceRef:omitted,...props}:React.ComponentProps<'div'>&{surfaceRef?:unknown})=>{
    void omitted;
    return React.createElement("div",props,children);
  };
  return loadComponent("src/components/p6/P6DataTable.tsx","P6DataTable",{
    "./P6PageFilterContext":{useP6PageFilterContext:()=>null},
    "@/components/golden/GoldenTable":{GoldenTable:loadGoldenTable()},
    "@/components/golden/GoldenPage":{formatGoldenResultCount:()=>'',goldenPanelClassName:'',goldenDatasetSelectClassName:''},
    "@/components/projects/ProjectVisualActions":({betweenActions}:{betweenActions:React.ReactNode})=>betweenActions,
    "@/components/ui/DataExportMenu":noRender,
    "./P6FullscreenSurface":{P6FullscreenSurface:Shell},
    "./P6TableToolbar":{P6Pagination:noRender,P6ViewToggle:noRender,P6TableToolbar:({actions}:{actions:React.ReactNode})=>actions},
    "./P6Primitives":{P6Button:noRender,P6EmptyState:noRender,P6SearchField:noRender,P6Loading:noRender,...primitiveOverrides},
    "./P6ViewSwitcher":{P6ViewSwitcher:noRender},
    "./P6ColumnFilter":{P6ColumnFilter:noRender},
    "./P6ExportPolicy":{useP6ExportPolicy:()=>null},
    "./useWorkspaceQuery":{useWorkspaceQuery:()=>[{view:'table',sort:'',direction:'asc',filters:'',search:'',page:''},()=>{}]},
    "./p6SelectorLanguage":language,
    "@/lib/p6-ui/surfaceCopy":{getP6SurfaceCopy},
    "@/lib/p6-ui/analyticsCopy":{getP6AnalyticsCopy,p6ExportFailure},
    "@/lib/p6-ui/formatters":{formatP6Number},
    "@/lib/p6-ui/columnFilters":{isColumnFilterActive,matchesColumnFilter},
    "@/lib/p6-ui/exportDisplay":{p6ExportDisplayValue},
    "@/lib/p6-ui/tableSearch":{p6TableMatchesSearch},
    "@/lib/p6-ui/workspaceQuery":{readWorkspaceColumnFilters},
    "@/lib/p6-ui/dataPagination":{p6PaginationWindow,p6RequestedPage},
    "@/lib/p6-ui/exportAuthorization":{authorizeP6Export},
    "@/lib/p6-ui/copyData":{p6CopyDataText},
    "@/lib/projects/goldenModel":{sortGoldenRows},
    ...overrides,
  });
}

test("Table tokens exist for both themes, with distinct hover/selected/focus", () => {
  const css = read("src/components/p6/p6.css");
  for (const name of ["background", "header", "border", "row-hover", "row-selected", "row-focus", "action", "toolbar"]) {
    assert.equal([...css.matchAll(new RegExp(`--p6-table-${name}:`, "g"))].length, 2, name);
  }
  for (const block of [":root", "\\.dark"].map(selector => [...css.matchAll(new RegExp(`${selector} \\{([^}]+)\\}`, "g"))].map(match => match[1]).join(";"))) {
    assert.ok(block);
    const states = ["hover", "selected", "focus"].map(state => block.match(new RegExp(`--p6-table-row-${state}: ([^;]+)`))?.[1]);
    assert.equal(new Set(states).size, 3);
    assert.ok(states.every(Boolean));
  }
  assert.match(read("src/app/layout.tsx"), /p6\/p6.css/);
});

test('shared bounded tables fit short registers and scroll long registers', () => {
  const css = read('src/components/p6/p6.css');
  assert.match(css, /\.p6-data-table \[data-golden-table-viewport\] \{ height: auto; max-height: var\(--p6-table-height\); \}/);
  assert.match(css, /\[data-height-mode="content"\][^{]+\{ max-height: none; \}/);
  assert.match(css, /\.p6-data-table\.project-visual-expanded \[data-golden-table-viewport\][^{]*\{[^}]*max-height: none;[^}]*overflow: auto;/);
  assert.match(read('src/components/golden/GoldenTable.tsx'), /<div data-golden-table-viewport[^>]*overflow-auto/);
});

test("Short direct Golden registers fit their content and localize the empty row", () => {
  for (const [locale, empty] of [["FR", "Aucun résultat"], ["EN", "No results"]]) {
    const Table = loadGoldenTable({"@/components/p6/p6SelectorLanguage":{useP6SelectorLanguage:()=>locale}});
    const markup = renderToStaticMarkup(React.createElement(Table,{label:"Register",rows:[],columns:[]}));
    assert.match(markup, /max-h-\[316px\]/);
    assert.ok(markup.includes(empty));
    assert.ok(renderToStaticMarkup(React.createElement(Table,{label:"Register",rows:[],columns:[],emptyMessage:"Custom state"})).includes("Custom state"));
  }
});

test("Golden row selection does not intercept nested actions, links or portal events", t => {
  type RowProps = {onClick?:(event:unknown)=>void; "aria-selected"?:boolean};
  const rowProps: RowProps[] = [];
  function jsx(tag:string, props:RowProps) {
    if(tag==="tr"&&props.onClick)rowProps.push(props);
    return {tag,props};
  }
  const Table = loadGoldenTable({
    react:{useState:(initial:unknown)=>[initial,()=>{}]},
    "react/jsx-runtime":{jsx,jsxs:jsx},
  });
  const render = Table as (props:Record<string,unknown>)=>unknown;
  const record = {title:"First"};
  const selections: unknown[] = [];
  render({rows:[record],columns:[],label:"Register",onSelect:(item:unknown)=>selections.push(item)});
  assert.equal(rowProps.length,1);
  const row = rowProps[0];
  class MockElement {
    interactive: boolean;
    constructor(interactive=false) { this.interactive=interactive; }
    closest() { return this.interactive ? this : null; }
  }
  const elementDescriptor=Object.getOwnPropertyDescriptor(globalThis,"Element");
  Object.defineProperty(globalThis,"Element",{configurable:true,value:MockElement});
  t.after(()=>{
    if(elementDescriptor)Object.defineProperty(globalThis,"Element",elementDescriptor);
    else Reflect.deleteProperty(globalThis,"Element");
  });
  const click=(target:MockElement,contained=true,defaultPrevented=false)=>row.onClick!({
    target,currentTarget:{contains:()=>contained},defaultPrevented,
  });
  assert.equal(row["aria-selected"],undefined);
  click(new MockElement(true));
  click(new MockElement(),false);
  click(new MockElement(),true,true);
  assert.deepEqual(selections,[]);
  click(new MockElement());
  assert.deepEqual(selections,[record]);
});

test("Golden business form holds its submission lock before React renders and releases it after a failure",async()=>{
  const status:unknown[]=[];
  let handle:((event:{preventDefault:()=>void})=>Promise<void>)|undefined;
  function jsx(tag:string, props:{onSubmit?:typeof handle}){
    if(tag==="form")handle=props.onSubmit;
    return {tag,props};
  }
  const Form=loadComponent("src/components/p6/P6BusinessForm.tsx","P6BusinessForm",{
    react:{useState:(initial:unknown)=>[initial,(value:unknown)=>status.push(value)],useId:()=>"form",useRef:(current:unknown)=>({current})},
    "react/jsx-runtime":{jsx,jsxs:jsx,Fragment:Symbol()},
    "./P6FormDraftContext":{P6FormDraftContext:{Provider:noRender},useP6FormDraftScope:()=>({hasInvalidDateDraft:false})},
    "./P6FormFooter":{P6FormFooter:noRender},
    "./useP6DirtyGuard":{useP6CanonicalDirtyGuard:()=>({canDiscard:async()=>true})},
    "./p6SelectorLanguage":language,
    "@/lib/p6-ui/surfaceCopy":{getP6SurfaceCopy},
  });
  let submissions=0,prevented=0;
  const first=Promise.withResolvers<void>();
  (Form as (props:Record<string,unknown>)=>unknown)({dirty:true,valid:true,onSave:async()=>{
    submissions+=1;
    if(submissions===1)await first.promise;
  }});
  assert.ok(handle);
  const event={preventDefault:()=>{prevented+=1;}};
  const pending=handle(event);
  await handle(event);
  assert.equal(submissions,1);
  first.reject(Error("Unconfirmed"));
  await pending;
  await handle(event);
  assert.equal(submissions,2);
  assert.equal(prevented,3);
  assert.deepEqual(status,[true,"","Unconfirmed",false,true,"",false]);
});

test("Canonical registers pin actions while legacy callers can keep the unpinned layout", () => {
  const table = read("src/components/golden/GoldenTable.tsx");
  assert.match(table, /stickyActions = false/);
  assert.match(table, /data-sticky-actions=\{stickyActions\}/);
  assert.match(read("src/components/golden/golden.css"), /\[data-sticky-actions="true"\]\s*\{\s*position: sticky; inset-inline-end: 0/);
  const Table=loadDataTable();
  const row={id:"one",name:"NEXA"};
  const props={
    label:"Directory",
    rows:[row],
    columns:[{key:"name",label:"Name",value:(item:typeof row)=>item.name}],
    actions:()=>React.createElement("button",null,"Open"),
  };
  const compact=renderToStaticMarkup(React.createElement(Table,props));
  assert.match(compact,/min-w-\[28rem\]/);
  assert.match(compact,/<td[^>]+data-sticky-actions="true"[^>]*><button>Open<\/button>/);
  assert.match(renderToStaticMarkup(React.createElement(Table,{...props,stickyActions:false})),/data-sticky-actions="false"/);
  const legacy = read("src/app/globals.css");
  assert.doesNotMatch(legacy.match(/main table th:last-child,[\s\S]*?\}/)?.[0] ?? "", /position:\s*sticky/);
});

test("Toolbar, view toggle and icon actions reuse the validated Project engine", () => {
  assert.match(read("src/components/p6/P6TableToolbar.tsx"), /return <P6ViewSwitcher value=\{value\} onChange=\{onChange\}/);
  const view=read('src/components/p6/P6ViewSwitcher.tsx');
  for(const token of ['goldenSelectedButtonClassName','aria-pressed','ArrowLeft','ArrowRight','Home','End'])assert.ok(view.includes(token));
  assert.match(read("src/components/p6/P6TableToolbar.tsx"), /<GoldenControlRow/);
  assert.match(read("src/components/projects/ProjectVisualActions.tsx"), /<P6IconButton/);
  const icon = read("src/components/p6/P6IconButton.tsx");
  assert.match(icon, /aria-label=\{label\} title=\{tooltip\}/);
  const table = read("src/components/p6/P6DataTable.tsx");
  for (const component of ["DataExportMenu", "P6TableToolbar", "ProjectVisualActions", "P6ViewToggle", "P6Pagination"]) assert.ok(table.includes(`<${component}`));
});

test("Register reset stays in the collapsed filter header and clears the register scope", () => {
  type ToolbarProps = {
    filtersActive: boolean;
    onResetFilters?: () => void;
    filters?: React.ReactNode;
  };
  let toolbarProps: ToolbarProps | undefined;
  const workspaceUpdates: Record<string, string>[] = [];
  let pageResets = 0;
  const Table = loadDataTable({}, {
    "./useWorkspaceQuery": {
      useWorkspaceQuery: () => [{
        view: "table", sort: "", direction: "asc", filters: "", search: "invoice", page: "2",
      }, (fields: Record<string, string>) => workspaceUpdates.push(fields)],
    },
    "./P6TableToolbar": {
      P6Pagination: noRender,
      P6ViewToggle: noRender,
      P6TableToolbar: (props: ToolbarProps) => { toolbarProps = props; return null; },
    },
  });
  const filter = React.createElement("select", {"aria-label": "Accounting period"});
  renderToStaticMarkup(React.createElement(Table, {
    label: "Invoices", rows: [], columns: [], contextKey: "invoices", filters: filter,
    onResetFilters: () => { pageResets += 1; },
  }));
  assert.equal(toolbarProps?.filtersActive, true);
  assert.equal(toolbarProps?.filters, filter);
  assert.equal(typeof toolbarProps?.onResetFilters, "function");
  toolbarProps?.onResetFilters?.();
  assert.deepEqual(workspaceUpdates, [{search: ""}, {filters: ""}, {page: ""}]);
  assert.equal(pageResets, 1);

  let panelReset: (() => void) | undefined;
  const Toolbar = loadComponent("src/components/p6/P6TableToolbar.tsx", "P6TableToolbar", {
    "@/lib/p6-ui/typography": { p6Typography: { sectionTitle: "title" } },
    "@/components/golden/GoldenPage": {
      GoldenControlRow: noRender,
      GoldenFilterPanel: ({onReset}: {onReset?: () => void}) => {
        panelReset = onReset;
        return null;
      },
    },
    "./P6Primitives": { P6Button: noRender },
    "./P6ViewSwitcher": { P6ViewSwitcher: noRender },
    "./p6SelectorLanguage": language,
    "@/lib/p6-ui/surfaceCopy": { getP6SurfaceCopy },
  });
  renderToStaticMarkup(React.createElement(Toolbar, {
    title: "Invoices", filters: filter, onResetFilters: toolbarProps?.onResetFilters,
  }));
  assert.equal(panelReset, toolbarProps?.onResetFilters);
});

test("App expansion enlarges the existing surface, supports Escape and redraw without native fullscreen", () => {
  const source = read("src/components/p6/P6FullscreenSurface.tsx");
  for (const token of ['event.key === "Escape"', 'new Event("resize")', 'document.body.style.overflow=overflow', "target.dataset.p6Expanded='app'"]) assert.ok(source.includes(token));
  assert.doesNotMatch(source, /createPortal|fetch\(|structuredClone\(|\.requestFullscreen\(|\.exitFullscreen\(/);
  assert.match(source, /Boolean\(target\?\.classList.contains/);
  assert.match(source, /setExpanded\(active\)/);
  assert.match(source, /new MutationObserver\(update\)/);
  assert.match(read("src/components/p6/P6DataTable.tsx"), /<P6FullscreenSurface surfaceRef=\{target\}/);
});

test('shared density bounds narrative rows without replacing their full business values',()=>{
 const css=read('src/components/p6/p6.css');
 const Table=loadDataTable();
 const raw="Field note with every canonical character and the final verification sentence.";
 const translated="Note complète comprenant la phrase finale.";
 for(const density of ['comfortable','compact']){
  const html=renderToStaticMarkup(React.createElement(Table,{
   label:'Notes',initialDensity:density,rows:[{id:'note',raw}],
   columns:[
    {key:'raw',label:'Original',value:(row:{raw:string})=>row.raw},
    {key:'localized',label:'Localized',value:(row:{raw:string})=>row.raw,displayValue:()=>translated,render:()=>translated},
   ],
  }));
  assert.ok(html.includes(`data-density="${density}"`));
  assert.match(html,/class="[^"]*p6-data-table/);
  assert.match(html,/<table[^>]+class="golden-table/);
  for(const text of [raw,translated]){
   assert.ok(html.includes(`title="${text}"`));
   assert.ok(html.includes(`<span data-golden-cell-text="true">${text}</span>`));
  }
 }
 assert.match(css,/\.p6-data-table table\.golden-table \[data-golden-cell-text\][^}]+-webkit-line-clamp: 2/);
 assert.match(css,/\.p6-data-table\[data-density='compact'\] table\.golden-table \[data-golden-cell-text\][^}]+-webkit-line-clamp: 1/);
});

test('shared tables export the filtered register, including matches outside the rendered page',()=>{
 type Row={id:string;note:string;date:string};
 type ExportMenu={data:Row[];columns:{key:string;label:string;value:(row:Row)=>unknown}[];fileName:string;disabled:boolean};
 const exports:ExportMenu[]=[];
 const Table=loadDataTable({},{
  "@/components/ui/DataExportMenu":(props:ExportMenu)=>{exports.push(props);return null;},
 });
 const rows=[
  {id:'a',note:'Keep first and the whole note',date:'2026-11-01'},
  {id:'b',note:'Different scope',date:'2026-11-02'},
  {id:'c',note:'Keep second and the whole note',date:'2026-11-03'},
 ];
 const render=(canExport:boolean,search='Keep')=>renderToStaticMarkup(React.createElement(Table,{
  label:'Notes',rows,pageSize:1,searchControl:{value:search,onChange:()=>{}},canExport,
  columns:[{key:'note',label:'Note',value:(row:Row)=>row.note},{key:'date',label:'Date',value:(row:Row)=>row.date,filter:{kind:'date'}}],
 }));
 const html=render(true);
 assert.match(html,/Keep first and the whole note/);
 assert.doesNotMatch(html,/Keep second and the whole note|Different scope/);
 assert.equal(exports[0].disabled,false);
 assert.equal(exports[0].fileName,'p6one-notes');
 assert.deepEqual(exports[0].data.map(row=>row.id),['a','c']);
 assert.equal(exports[0].columns[0].value(rows[2]),rows[2].note);
 assert.equal(exports[0].columns[1].value(rows[2]),'2026/11/03');
 render(false);
 assert.equal(exports[1].disabled,true);
 render(true,'no match');
 assert.deepEqual(exports[2].data,[]);
 assert.equal(exports[2].disabled,true);
});

test('custom table export checks current authority before dispatch and preserves the displayed server batch',async()=>{
 let authoritative=true,checks=0,commands=0;
 let trigger:{disabled:boolean;onClick:()=>Promise<void>}|undefined;
 const policy:P6ExportPolicy={allowed:true,authorize:async()=>{checks++;if(!authoritative)throw Error('revoked');}};
 const Table=loadDataTable({P6Button:(props:{disabled:boolean;onClick:()=>Promise<void>})=>{trigger=props;return null;}},{
  "./P6ExportPolicy":{useP6ExportPolicy:()=>policy},
 });
 const html=renderToStaticMarkup(React.createElement(Table,{
  label:'Notes',rows:[{id:'a',name:'A'}],columns:[{key:'name',label:'Name',value:(row:{name:string})=>row.name}],
  onExport:async()=>{commands++;},
  serverPagination:{page:0,pageSize:1,total:3,onPageChange:()=>{}},
 }));
 assert.ok(trigger);
 assert.equal(trigger.disabled,false);
 assert.match(html,/aria-label="Notes"/);
 await trigger.onClick();
 authoritative=false;
 await trigger.onClick();
 assert.equal(checks,2);
 assert.equal(commands,1);

 const batches:string[][]=[];
 const NativeTable=loadDataTable({},{
  "@/components/ui/DataExportMenu":({data}:{data:{id:string}[]})=>{batches.push(data.map(row=>row.id));return null;},
 });
 const serverMarkup=renderToStaticMarkup(React.createElement(NativeTable,{
  label:'Notes',rows:[{id:'latest',name:'Current server page'}],
  columns:[{key:'name',label:'Name',value:(row:{name:string})=>row.name}],
  serverPagination:{page:1,pageSize:1,total:3,onPageChange:()=>{}},
 }));
 assert.match(serverMarkup,/The export contains the displayed rows from this page/);
 assert.deepEqual(batches,[['latest']]);
});

test("Table selection and keyboard sorting are accessible", () => {
  const table = read("src/components/golden/GoldenTable.tsx");
  for (const token of ["aria-sort", "aria-selected", "ArrowDown", "ArrowUp", "Home", "End"]) assert.ok(table.includes(token));
  const page = read("src/components/golden/GoldenPage.tsx");
  for (const token of ["ArrowLeft", "ArrowRight", "tabIndex={value === key ? 0 : -1}"]) assert.ok(page.includes(token));
});

test("Empty harness scenarios are explicitly local and do not mutate tenant data", () => {
  const harness = read("src/components/p6/P6GoldenHarness.tsx");
  assert.match(harness, /sans changement de tenant/);
  assert.match(harness, /état UI simulé/);
  assert.match(harness, /exportConfig=\{\{fileName: "p6-golden-catalogue"\}\}/);
});

test("the active RH register uses the Golden table and readable light and dark contrast", () => {
  const route=read("src/app/[orgId]/(protected)/rh/ressources/page.tsx");
  assert.match(route,/<HrDirectory\s+employees=\{/);
  const capabilities={useResourceCapabilities:()=>({canExport:false})};
  const ResourceDataTable=loadComponent("src/components/hr/ResourceDataTable.tsx","ResourceDataTable",{
    "@/components/p6/P6DataTable":{P6DataTable:loadDataTable()},
    "./ResourceCapabilities":capabilities,
  });
  const Directory=loadComponent("src/components/hr/HrDirectory.tsx","default",{
    "./ResourceDataTable":{ResourceDataTable},
    "./ResourceCapabilities":capabilities,
    "@/components/p6/P6Primitives":{P6SemanticBadge:noRender,P6ActionMenu:noRender},
    "@/lib/business/taxonomies":{semanticEntry:()=>undefined},
    "@/lib/hr/resourceMoney":{formatResourceMoney:()=>''},
  });
  const html=renderToStaticMarkup(React.createElement(Directory,{
    employees:[{id:'r',employee_number:'E001',full_name:'Sample Resource',employment_status:'active'}],
    onEmployeeClick:()=>{},
  }));
  assert.match(html,/data-density="compact"/);
  assert.match(html,/<table aria-label="Registre des ressources" class="golden-table/);
  assert.match(html,/<tbody>.*?<tr[^>]+class="[^"]*\btext-slate-700\b[^"]*\bdark:text-slate-200\b/);
  assert.match(html,/<span data-golden-cell-text="true">Sample Resource<\/span>/);

  const css=read("src/components/p6/p6.css");
  const goldenCss=read("src/components/golden/golden.css");
  const theme=read("node_modules/tailwindcss/theme.css");
  assert.match(goldenCss,/\.golden-table \{[^}]*--golden-row: var\(--p6-table-background\)[^}]*--golden-head: var\(--p6-table-header\)/);
  assert.match(goldenCss,/table\.golden-table thead th\s*\{\s*background: var\(--golden-head\); color: var\(--p6-table-header-text\)/);
  assert.match(goldenCss,/table\.golden-table tbody td\s*\{ background: var\(--golden-row\)/);

  const hexLuminance=(color:string)=>{
    const [r,g,b]=color.match(/[0-9a-f]{2}/gi)!.map(channel=>{
      const s=parseInt(channel,16)/255;
      return s<=0.04045?s/12.92:((s+0.055)/1.055)**2.4;
    });
    return 0.2126*r+0.7152*g+0.0722*b;
  };
  const tailwindLuminance=(shade:string)=>{
    const value=theme.match(new RegExp(`--color-slate-${shade}: oklch\\(([\\d.]+)% ([\\d.]+) ([\\d.]+)\\)`));
    assert.ok(value);
    const lightness=Number(value[1])/100,chroma=Number(value[2]),hue=Number(value[3])*Math.PI/180;
    const a=chroma*Math.cos(hue),b=chroma*Math.sin(hue);
    const l=(lightness+0.3963377774*a+0.2158037573*b)**3;
    const m=(lightness-0.1055613458*a-0.0638541728*b)**3;
    const s=(lightness-0.0894841775*a-1.2914855480*b)**3;
    const clip=(x:number)=>Math.max(0,Math.min(1,x));
    return 0.2126*clip(4.0767416621*l-3.3077115913*m+0.2309699292*s)
      +0.7152*clip(-1.2684380046*l+2.6097574011*m-0.3413193965*s)
      +0.0722*clip(-0.0041960863*l-0.7034186147*m+1.7076147010*s);
  };
  const contrast=(a:number,b:number)=>(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
  for(const [selector,shade] of [[':root','700'],['\\.dark','200']]){
    const rules=[...css.matchAll(new RegExp(`(?:^|\\n)${selector} \\{([^}]+)\\}`,'g'))].map(match=>match[1]).join(';');
    const token=(name:string)=>{
      const value=rules.match(new RegExp(`--p6-table-${name}:\\s*(#[0-9a-f]{6})`,'i'))?.[1];
      assert.ok(value,name);
      return value;
    };
    const headerColor=shade==='700'?token('header-text'):goldenCss.match(/\.dark main table\.golden-table thead th \{ color: (#[0-9a-f]{6})/i)?.[1];
    assert.ok(headerColor);
    assert.ok(contrast(hexLuminance(headerColor),hexLuminance(token('header')))>=4.5, 'header');
    for(const state of ['background','row-hover','row-selected','row-focus']){
      assert.ok(contrast(tailwindLuminance(shade),hexLuminance(token(state)))>=4.5,`${selector} ${state}`);
    }
  }
});
