import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { p6PaginationWindow, p6RequestedPage } from '../../src/lib/p6-ui/dataPagination.ts';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import * as columnFilters from '../../src/lib/p6-ui/columnFilters.ts';
import { p6TableMatchesSearch } from '../../src/lib/p6-ui/tableSearch.ts';
import { getP6AnalyticsCopy } from '../../src/lib/p6-ui/analyticsCopy.ts';
import { getP6SurfaceCopy } from '../../src/lib/p6-ui/surfaceCopy.ts';
import { formatP6Number } from '../../src/lib/p6-ui/formatters.ts';
import { authorizeP6Export } from '../../src/lib/p6-ui/exportAuthorization.ts';
import { p6ExportDisplayValue } from '../../src/lib/p6-ui/exportDisplay.ts';
import { p6CopyDataText } from '../../src/lib/p6-ui/copyData.ts';
import { sortGoldenRows } from '../../src/lib/projects/goldenModel.ts';
import { readWorkspaceColumnFilters } from '../../src/lib/p6-ui/workspaceQuery.ts';

type Row = { id: string; name: string };
type DatasetChangeHandler=(event:{target:{value:string}})=>void;

export type TableActions = { canCopy?: boolean; copyText?:string; exportDisabled?: boolean; exportRows?:unknown[][]; returnToPage?: () => void; navigatePage?: (page: number) => void; switchView?: (view: "table"|"cards") => void; workspaceUpdates?: Record<string,string>[]; controls?:Map<string,DatasetChangeHandler> };

export function renderTable(props: Record<string, unknown>, actions: TableActions = {}, language = 'FR', workspace:Record<string,string>={}) {
  const read = (file: string) => readFileSync(file, 'utf8');
  const compile = (source: string) => ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const golden = ts.createSourceFile('GoldenPage.tsx', read('src/components/golden/GoldenPage.tsx'), ts.ScriptTarget.Latest, true);
  const formatter = golden.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'formatGoldenResultCount');
  assert.ok(formatter);
  const goldenExports: Record<string, unknown> = {};
  new Function('exports', compile(formatter.getText(golden)))(goldenExports);
  const fallback = createRequire(import.meta.url);
  const empty = () => null;
  const deps: Record<string, unknown> = {
    './P6PageFilterContext': { useP6PageFilterContext: () => undefined },
    '@/components/golden/GoldenPage': goldenExports,
    '@/components/golden/GoldenTable': { GoldenTable: ({ rows, columns }: { rows: Row[]; columns:{key:string;displayValue:(row:Row)=>string|number|null|undefined}[] }) =>
      React.createElement('ul', null, rows.map(row => React.createElement('li', { key: row.id }, row.name,columns.filter(column=>column.key!=='name').map(column=>React.createElement('span',{key:column.key,title:String(column.displayValue(row)??'')}))))) },
    '@/components/projects/ProjectVisualActions': { default: ({ canCopy, copyData,betweenActions }: { canCopy: boolean;copyData?:string; betweenActions: React.ReactNode }) => {
      actions.canCopy = canCopy;
      actions.copyText=copyData;
      return betweenActions;
    } },
    '@/components/ui/DataExportMenu': { default: ({ disabled,data,columns }: { disabled: boolean;data:Row[];columns:{value:(row:Row)=>unknown}[] }) => {
      actions.exportDisabled = disabled;
      actions.exportRows=data.map(row=>columns.map(column=>column.value(row)));
      return null;
    } },
    './P6FullscreenSurface': { P6FullscreenSurface: ({ children,'data-density':density }: { children: React.ReactNode;'data-density':string }) =>
      React.createElement('section',{'data-density':density},children) },
    './P6TableToolbar': {
      P6TableToolbar: ({ summary, actions:toolbarActions, controls }: { summary: React.ReactNode; actions: React.ReactNode; controls:React.ReactElement<{children:React.ReactNode}> }) => {
        React.Children.forEach(controls.props.children, child=>{
          if(!React.isValidElement<{children:React.ReactNode}>(child)||child.type!=='label')return;
          React.Children.forEach(child.props.children,control=>{
            if(React.isValidElement<{'aria-label':string;onChange:DatasetChangeHandler}>(control)&&control.type==='select')actions.controls?.set(control.props['aria-label'],control.props.onChange);
          });
        });
        return React.createElement(React.Fragment, null, React.createElement('header', null, summary), React.createElement('nav', null, controls,toolbarActions));
      },
      P6ViewToggle: ({onChange}:{onChange:(view:'table'|'cards')=>void})=>{actions.switchView=onChange;return null;},
      P6Pagination: ({ count, pages, onPage }: { count: number; pages: number; onPage: (page:number)=>void }) => {
        actions.navigatePage=onPage;
        return React.createElement('footer', { 'data-total': count, 'data-pages': pages });
      },
    },
    '@/lib/projects/goldenModel': {sortGoldenRows},
    './P6Primitives': {
      P6Button: ({ children, onClick }: { children: React.ReactNode; onClick: () => void }) => {
        if (Array.isArray(children) && children[0] === getP6SurfaceCopy(language).returnToPage) actions.returnToPage = onClick;
        return React.createElement('button', null, children);
      },
      P6SearchField: empty,
      P6Loading: () => React.createElement('p', null, 'Chargement'),
      P6EmptyState: ({ title, description, action }: { title: React.ReactNode; description: string; action: React.ReactNode }) =>
        React.createElement('div', null, title, ' ', description, action),
    },
    './P6ViewSwitcher': {},
    './P6ColumnFilter': {},
    '@/lib/p6-ui/columnFilters': columnFilters,
    '@/lib/p6-ui/dataPagination': { p6PaginationWindow, p6RequestedPage },
    '@/lib/p6-ui/exportAuthorization': { authorizeP6Export },
    './P6ExportPolicy': { useP6ExportPolicy: () => null },
    '@/lib/p6-ui/exportDisplay': { p6ExportDisplayValue },
    '@/lib/p6-ui/copyData': {p6CopyDataText},
    '@/lib/p6-ui/tableSearch': { p6TableMatchesSearch },
    './useWorkspaceQuery': { useWorkspaceQuery: (defaults: Record<string,string>,aliases:Record<string,string>) => [
      Object.fromEntries(Object.entries(defaults).map(([key,value])=>[key,workspace[aliases[key]]??workspace[key]??value])),
      (change:Record<string,string>)=>actions.workspaceUpdates?.push(change),
    ] },
    '@/lib/p6-ui/workspaceQuery': {readWorkspaceColumnFilters},
    '@/lib/p6-ui/analyticsCopy': { getP6AnalyticsCopy },
    '@/lib/p6-ui/surfaceCopy': { getP6SurfaceCopy },
    '@/lib/p6-ui/formatters': { formatP6Number },
    './p6SelectorLanguage': { useP6SelectorLanguage: () => language },
  };
  const exports: Record<string, unknown> = {};
  new Function('require', 'exports', compile(read('src/components/p6/P6DataTable.tsx')))(
    (name: string) => Object.hasOwn(deps, name) ? deps[name] : fallback(name), exports,
  );
  const Table = exports.P6DataTable as React.ComponentType<Record<string, unknown>>;
  return renderToStaticMarkup(React.createElement(Table, {
    label: 'Documents', rows: [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Bravo' }],
    columns: [{ key: 'name', label: 'Nom', value: (row: Row) => row.name }],
    ...props,
  }));
}
