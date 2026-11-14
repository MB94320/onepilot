import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { LANGUAGE_CHANGE_EVENT, LANGUAGE_STORAGE_KEY, type LanguageCode } from '../../src/config/translations.ts';
import { p6WorkflowLabel } from '../../src/lib/p6-ui/cellPresentation.ts';
import { getP6SurfaceCopy } from '../../src/lib/p6-ui/surfaceCopy.ts';
import { p6PaginationWindow, p6RequestedPage } from '../../src/lib/p6-ui/dataPagination.ts';

const fallback = createRequire(import.meta.url);
const golden = { goldenButtonClassName: '', goldenDatasetSelectClassName: '', goldenSelectedButtonClassName: '', goldenPanelClassName: '' };

function load(file: string, dependencies: Record<string, unknown>, browser?: object) {
  const url = new URL('../../src/components/p6/' + file, import.meta.url);
  const source = ts.transpileModule(readFileSync(url, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports: Record<string, unknown> = {};
  new Function('require', 'exports', 'window', source)(
    (name: string) => Object.hasOwn(dependencies, name) ? dependencies[name] : fallback(name), exports, browser,
  );
  return exports;
}

function languageModule(read: () => LanguageCode, useSyncExternalStore: unknown, browser?: object) {
  return load('p6SelectorLanguage.ts', {
    react: { useSyncExternalStore },
    '@/config/translations': { getStoredLanguage: read, LANGUAGE_CHANGE_EVENT, LANGUAGE_STORAGE_KEY },
  }, browser);
}

function renderSelectors(language: LanguageCode) {
  const locale = languageModule(() => language, (_subscribe: unknown, snapshot: () => LanguageCode) => snapshot());
  const View = load('P6ViewSwitcher.tsx', {
    '@/components/golden/GoldenPage': golden,
    './p6SelectorLanguage': locale,
    './P6FormDraftContext': { P6FormDraftContext: React.createContext(null) },
  }).P6ViewSwitcher as React.ComponentType<Record<string, unknown>>;
  const Workflow = load('P6LocalSectionSelect.tsx', {
    '@/components/golden/GoldenPage': golden,
    '@/lib/p6-ui/cellPresentation': { p6WorkflowLabel },
    './p6SelectorLanguage': locale,
    './P6FormDraftContext': { P6FormDraftContext: React.createContext(null) },
    './P6Primitives': { P6Button: ({ children, onClick, 'aria-pressed': pressed }: React.ComponentProps<'button'>) =>
      React.createElement('button', { onClick, 'aria-pressed': pressed }, children) },
  }).P6WorkflowSelector as React.ComponentType<Record<string, unknown>>;
  const onChange = () => {};
  const view = renderToStaticMarkup(React.createElement(View, {
    value: 'table', onChange, items: [
      { key: 'table', label: 'Tableau' },
      { key: 'cards', label: 'Cartes' },
      { key: 'business', label: 'Dossier technique' },
    ],
  }));
  const workflowProps = { value: 'analysis', onChange, items: [
    { key: 'analysis', label: 'Analyses', group: 'Registre' },
    { key: 'alerts', label: 'Alertes', group: 'Registre' },
    { key: 'reviewgeneric', label: 'Revue' },
    { key: 'review', label: 'Revue Qualité' },
  ] };
  const workflow = renderToStaticMarkup(React.createElement(Workflow, workflowProps));
  const segmented = renderToStaticMarkup(React.createElement(Workflow, { ...workflowProps, presentation: 'segmented' }));
  return { view, workflow, segmented };
}

test('English selector labels match on mobile and desktop, with stable option values', () => {
  const { view } = renderSelectors('EN');
  assert.equal((view.match(/aria-label="View"/g) ?? []).length, 2);
  assert.match(view, /<option value="table" selected="">Table<\/option>/);
  assert.match(view, /data-view="table" aria-pressed="true"[^>]*>[\s\S]*?<\/svg>Table<\/button>/);
  assert.match(view, /<option value="cards">Cards<\/option>/);
  assert.match(view, /grid-flow-col auto-cols-fr/);
  assert.match(view, /data-view="cards" aria-pressed="false" tabindex="-1" class="[^"]*border-transparent/);
  assert.match(view, /data-view="table" aria-pressed="true" tabindex="0"/);
  assert.match(view, /<option value="business">Dossier technique<\/option>/);
});

test('the mounted view switcher moves focus by keyboard and keeps the selected mode on discard refusal', async () => {
  let allow=false;
  const changes:string[]=[];
  const view = load('P6ViewSwitcher.tsx', {
    react: {...React,useContext:()=>({canChangeSection:async()=>allow})},
    '@/components/golden/GoldenPage': golden,
    './p6SelectorLanguage': languageModule(()=>'EN',(_subscribe:unknown,snapshot:()=>LanguageCode)=>snapshot()),
    './P6FormDraftContext': {P6FormDraftContext: React.createContext(null)},
  }).P6ViewSwitcher as (props:object)=>React.ReactElement<{children:React.ReactNode}>;
  const items=[{key:'table',label:'Tableau'},{key:'cards',label:'Cartes'},{key:'kanban',label:'Kanban'}];
  const props={value:'table',items,onChange:(value:string)=>changes.push(value)};
  const tree=view(props);
  const [,groupElement]=React.Children.toArray(tree.props.children) as React.ReactElement<{onKeyDown:(event:object)=>void}>[];
  const ownerDocument={activeElement:null as unknown,body:{}};
  const buttons=items.map(({key})=>({key,focus(){ownerDocument.activeElement=this;}}));
  const group={
    ownerDocument,
    contains:(node:unknown)=>buttons.some(button=>node===button),
    querySelectorAll:()=>buttons,
    querySelector:()=>buttons[0],
  };
  let prevented=0;
  const keydown=(key:string,index:number,options:Record<string,boolean>={})=>groupElement.props.onKeyDown({
    key,currentTarget:group,target:buttons[index],preventDefault:()=>prevented++,...options,
  });
  keydown('ArrowRight',0);
  assert.equal(ownerDocument.activeElement,buttons[1]);
  await Promise.resolve();
  assert.deepEqual(changes,[]);
  assert.equal(ownerDocument.activeElement,buttons[0]);
  allow=true;
  keydown('End',0);
  await Promise.resolve();
  assert.equal(ownerDocument.activeElement,buttons[2]);
  assert.deepEqual(changes,['kanban']);
  keydown('Home',2,{shiftKey:true});
  assert.equal(prevented,2);
  assert.equal(ownerDocument.activeElement,buttons[2]);
  const invalid=renderToStaticMarkup(React.createElement(React.Fragment,null,view({...props,value:'removed-mode'})));
  assert.match(invalid,/<option value="table" selected="">Table<\/option>/);
  assert.match(invalid,/data-view="table" aria-pressed="true" tabindex="0"/);
});

test('the real data table renders localized Table, Cards and Kanban from the supported consumer modes', () => {
  const locale = languageModule(() => 'EN', (_subscribe: unknown, snapshot: () => LanguageCode) => snapshot());
  const View = load('P6ViewSwitcher.tsx', {
    '@/components/golden/GoldenPage': golden,
    './p6SelectorLanguage': locale,
    './P6FormDraftContext': {P6FormDraftContext: React.createContext(null)},
  }).P6ViewSwitcher;
  const pass = ({children}:{children?:React.ReactNode}) => React.createElement(React.Fragment,null,children);
  const marker = (value:string) => React.createElement('span',{'data-test-mode':value});
  const table = (savedView:string) => load('P6DataTable.tsx', {
    './P6PageFilterContext': {useP6PageFilterContext:()=>null},
    '@/components/golden/GoldenTable': {GoldenTable:()=>marker('table')},
    '@/components/golden/GoldenPage': {...golden,formatGoldenResultCount:()=>''},
    '@/components/projects/ProjectVisualActions': {default:()=>null},
    '@/components/ui/DataExportMenu': {default:()=>null},
    './P6FullscreenSurface': {P6FullscreenSurface:pass},
    './P6TableToolbar': {P6Pagination:()=>null,P6TableToolbar:({actions}:{actions:React.ReactNode})=>actions},
    './P6Primitives': {P6Button:'button',P6EmptyState:()=>null,P6SearchField:()=>null,P6Loading:()=>null},
    './P6ViewSwitcher': {P6ViewSwitcher:View},
    './P6ColumnFilter': {P6ColumnFilter:()=>null},
    './P6ExportPolicy': {useP6ExportPolicy:()=>null},
    './useWorkspaceQuery': {useWorkspaceQuery:()=>[{view:savedView,sort:'',direction:'asc',filters:'',search:'',page:''},()=>{}]},
    './p6SelectorLanguage': locale,
    '@/lib/p6-ui/surfaceCopy': {getP6SurfaceCopy},
    '@/lib/p6-ui/analyticsCopy': {getP6AnalyticsCopy:()=>({})},
    '@/lib/p6-ui/formatters': {formatP6Number:(n:number)=>String(n)},
    '@/lib/p6-ui/columnFilters': {isColumnFilterActive:()=>false,matchesColumnFilter:()=>true},
    '@/lib/p6-ui/exportDisplay': {p6ExportDisplayValue:(value:unknown)=>value},
    '@/lib/p6-ui/tableSearch': {p6TableMatchesSearch:()=>true},
    '@/lib/p6-ui/workspaceQuery': {readWorkspaceColumnFilters:()=>({})},
    '@/lib/p6-ui/dataPagination': {p6PaginationWindow,p6RequestedPage},
    '@/lib/p6-ui/exportAuthorization': {},
    '@/lib/p6-ui/copyData': {},
    '@/lib/projects/goldenModel': {},
  }).P6DataTable as React.ComponentType<Record<string, unknown>>;
  const render=(mode:string,withBoard=true) => renderToStaticMarkup(React.createElement(table(mode),{
    label:'Register',contextKey:'mount', rows:[{id:'record', name:'Visible record'}],
    columns:[{key:'name',label:'Name',value:(row:{name:string})=>row.name}],
    renderCard:()=>marker('cards'),
    renderBoard:withBoard?()=>marker('kanban'):undefined,
  }));
  for(const mode of ['table','cards','kanban']){
    const html=render(mode);
    assert.match(html,/aria-label="View"/);
    for(const [value,label] of [['table','Table'],['cards','Cards'],['kanban','Kanban']]){
      assert.ok(html.includes(`<option value="${value}"${mode===value?' selected=""':''}>${label}</option>`));
    }
    assert.match(html,new RegExp(`data-view="${mode}" aria-pressed="true" tabindex="0"`));
    assert.match(html,new RegExp(`data-test-mode="${mode}"`));
  }
  assert.match(render('unsupported'),/data-test-mode="table"/);
  for(const [path,contract] of [
    ['src/components/p6/P6BusinessWorkspace.tsx',/renderCard=\{entityCard\} renderBoard=\{module==='commerce'/],
    ['src/components/hr/ResourceRecruitmentPage.tsx',/renderCard=\{row=>[\s\S]*renderBoard=\{rows=>/],
  ] as const) assert.match(readFileSync(path,'utf8'),contract);
});

test('English workflow translates canonical options and groups across both presentations', () => {
  const { workflow, segmented } = renderSelectors('EN');
  assert.match(workflow, /aria-label="Workflow section"/);
  assert.match(workflow, /<optgroup label="Register">/);
  assert.match(workflow, /<option value="analysis" selected="">Charts<\/option>/);
  assert.match(workflow, /<option value="alerts">Alerts<\/option>/);
  assert.match(workflow, /<option value="reviewgeneric">Review<\/option>/);
  assert.match(workflow, /<option value="review">Revue Qualité<\/option>/);
  assert.match(segmented, />Workflow section<\/legend>/);
  assert.match(segmented, /aria-pressed="true">Charts<\/button>/);
});

test('French and the current Spanish fallback preserve the canonical French wording', () => {
  for (const language of ['FR', 'ES'] as const) {
    const { view, workflow } = renderSelectors(language);
    assert.match(view, /aria-label="Vue"/);
    assert.match(view, /<option value="table" selected="">Tableau<\/option>/);
    assert.match(workflow, /aria-label="Section du workflow"/);
    assert.match(workflow, /<option value="analysis" selected="">Graphiques<\/option>/);
  }
});

test('the selector listens to the same preference event and relevant storage updates', () => {
  type Callback = (event: { key?: string | null }) => void;
  const listeners = new Map<string, Callback>();
  const browser = {
    addEventListener: (type: string, callback: Callback) => listeners.set(type, callback),
    removeEventListener: (type: string, callback: Callback) => { if (listeners.get(type) === callback) listeners.delete(type); },
  };
  let stored: LanguageCode = 'FR';
  let updates = 0;
  let unsubscribe: (() => void) | undefined;
  let snapshot: (() => LanguageCode) | undefined;
  const languageStore = languageModule(() => stored, (
    subscribe: (listener: () => void) => () => void,
    getSnapshot: () => LanguageCode,
    serverSnapshot: () => LanguageCode,
  ) => {
    assert.equal(serverSnapshot(), 'FR');
    unsubscribe = subscribe(() => updates++);
    snapshot = getSnapshot;
    return getSnapshot();
  }, browser);
  const useLanguage = languageStore.useP6SelectorLanguage as () => LanguageCode;
  assert.equal(useLanguage(), 'FR');
  stored = 'EN';
  listeners.get(LANGUAGE_CHANGE_EVENT)?.({});
  assert.equal(snapshot?.(), 'EN');
  assert.equal(updates, 1);
  listeners.get('storage')?.({ key: 'other' });
  assert.equal(updates, 1);
  listeners.get('storage')?.({ key: LANGUAGE_STORAGE_KEY });
  listeners.get('storage')?.({ key: null });
  assert.equal(updates, 3);
  unsubscribe?.();
  assert.equal(listeners.size, 0);
});

test('representation and workflow changes both honor the form scope before switching', async () => {
  let allow = false;
  let checks = 0;
  const changes: string[] = [];
  const dependencies = {
    react: { useContext: () => ({ canChangeSection: async () => { checks++; return allow; } }) },
    '@/components/golden/GoldenPage': golden,
    '@/lib/p6-ui/cellPresentation': { p6WorkflowLabel },
    './p6SelectorLanguage': { p6SelectorLabel: (label: string) => label, useP6SelectorLanguage: () => 'FR' },
    './P6FormDraftContext': { P6FormDraftContext: React.createContext(null) },
    './P6Primitives': { P6Button: 'button' },
  };
  type Element = React.ReactElement<{ children?: React.ReactNode; onChange?: (event: {currentTarget: {value: string}; target: {value: string}}) => void }>;
  function findSelect(node: React.ReactNode): Element | undefined {
    if (!React.isValidElement(node)) return undefined;
    const element = node as Element;
    if (element.type === 'select') return element;
    return React.Children.toArray(element.props.children).map(findSelect).find(Boolean);
  }
  const props = { value: 'table', items: [{key:'table',label:'Tableau'},{key:'cards',label:'Cartes'}], onChange:(value:string)=>changes.push(value) };
  for (const [file, name] of [['P6ViewSwitcher.tsx','P6ViewSwitcher'],['P6LocalSectionSelect.tsx','P6WorkflowSelector']] as const) {
    const selector=load(file,dependencies)[name] as (props:object)=>React.ReactNode;
    const onChange=findSelect(selector(props))?.props.onChange;
    assert.ok(onChange);
    const change=(value:string)=>onChange({target:{value},currentTarget:{value}});
    allow=false;
    const before=changes.length;
    change('cards');
    await Promise.resolve();
    assert.equal(changes.length,before);
    change('forged');
    await Promise.resolve();
    assert.equal(changes.length,before);
    allow=true;
    change('cards');
    await Promise.resolve();
    assert.equal(changes.length,before+1);
  }
  assert.equal(checks,4);
});
