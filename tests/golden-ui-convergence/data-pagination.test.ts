import React from 'react';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { p6PaginationWindow } from '../../src/lib/p6-ui/dataPagination.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
import { renderTable, type TableActions } from './render-data-table.ts';

test('local tables keep their client pagination', () => {
  assert.deepEqual(p6PaginationWindow(60, 1, 25), { total:60, pages:3, currentPage:1, start:25, end:50 });
});

test('server batches are not sliced a second time', () => {
  assert.deepEqual(p6PaginationWindow(50, 0, 25, {page:1,pageSize:50,total:120}), { total:120, pages:3, currentPage:1, start:0, end:50 });
});

test('a standard client table renders ten rows and still exports the complete filtered dataset', () => {
  const rows=Array.from({length:17},(_,i)=>({id:String(i),name:'Record '+(i+1)}));
  const actions: TableActions={};
  const html=renderTable({rows},actions,'EN');
  assert.equal((html.match(/<li>/g)??[]).length,10);
  assert.match(html,/17 results · 10 rows displayed on this page/);
  assert.match(html,/data-total="17" data-pages="2"/);
  assert.equal(actions.exportRows?.length,17);
});

test('F5 ignores sort keys for non-sortable columns and preserves display and export order', () => {
  const actions: TableActions = {};
  const rows = [{id:'a',name:'Zulu'},{id:'b',name:'Alpha'}];
  const columns = [{key:'name',label:'Name',value:(row:{name:string})=>row.name,sortable:false}];
  const html = renderTable({rows, columns, contextKey:'non-sortable-register', serverPagination:page}, actions, 'EN', {sort:'name'});
  assert.match(html, /<li>Zulu<\/li><li>Alpha<\/li>/);
  assert.doesNotMatch(html, /Sorting applies to the loaded page/);
  assert.deepEqual(actions.exportRows, [['Zulu'], ['Alpha']]);
});

test('a valid sort orders the whole register before paginating and exporting', () => {
  const rows = [10,1,2].map(value=>({id:String(value),name:'Document '+value}));
  const actions: TableActions = {};
  const html = renderTable({rows, pageSize:2, contextKey:'sorted-register'}, actions, 'EN', {sort:'name',direction:'desc',page:'1'});
  assert.match(html, /<li>Document 1<\/li>/);
  assert.doesNotMatch(html, /<li>Document 10<\/li>/);
  assert.deepEqual(actions.exportRows, [['Document 10'], ['Document 2'], ['Document 1']]);
});

test('filtering a server batch does not hide navigation to other batches', () => {
  const window = p6PaginationWindow(0, 0, 25, {page:1,pageSize:50,total:120});
  assert.equal(window.pages,3);
  assert.equal(window.currentPage,1);
  assert.equal(window.end,0);
});

test('empty and stale pages are bounded', () => {
  assert.deepEqual(p6PaginationWindow(0, 7, 25), { total:0, pages:1, currentPage:0, start:0, end:25 });
  assert.equal(p6PaginationWindow(2, 99, 25, {page:99,pageSize:50,total:52}).currentPage,1);
});

test('Commerce uses only shared pagination and labels loaded-batch operations', () => {
  for(const file of ['P6BusinessWorkspace','P6CommercialDocuments']) {
    const source=readFileSync(`src/components/p6/${file}.tsx`,'utf8');
    assert.match(source,/serverPagination=/);
    assert.doesNotMatch(source,/Lot précédent|Lot suivant/);
  }
  const table=readFileSync('src/components/p6/P6DataTable.tsx','utf8');
  assert.match(table,/<DataExportMenu data=\{visible\}/);
  assert.match(table,/serverPagination\.total > serverPagination\.pageSize && canExport/);
  assert.match(table,/copy.pageExport/);
  assert.match(readFileSync('src/components/p6/P6TableToolbar.tsx','utf8'),/if \(pages <= 1\) return null/);
});

const page = { page: 1, pageSize: 2, total: 5, onPageChange: () => {} };

test('English table describes partial pagination and export scope in the current language', () => {
  const html=renderTable({serverPagination:page}, {}, 'EN');
  assert.match(html,/5 results in the paginated scope · 2 rows displayed on this page/);
  assert.match(html,/The export contains the displayed rows from this page/);
  assert.doesNotMatch(html,/résultats|périmètre paginé/);
});

test('server count and current page stay distinct with or without a local search', () => {
  const unfiltered = renderTable({ serverPagination: page });
  assert.match(unfiltered, /5 résultats dans le périmètre paginé · 2 lignes affichées sur cette page/);
  assert.match(unfiltered, /<li>Alpha<\/li><li>Bravo<\/li>/);
  assert.doesNotMatch(unfiltered, /La recherche porte sur la page chargée/);
  const filtered = renderTable({ serverPagination: page, searchControl: { value: 'Bravo', onChange: () => {} } });
  assert.match(filtered, /5 résultats dans le périmètre paginé · 1 ligne affichée sur cette page/);
  assert.doesNotMatch(filtered, /<li>Alpha<\/li>/);
  assert.match(filtered, /role="status"[^>]*>La recherche porte sur la page chargée/);
  assert.match(filtered, /data-total="5" data-pages="3"/);
  const empty = renderTable({ serverPagination: page, searchControl: { value: 'Aucun', onChange: () => {} } });
  assert.match(empty, /5 résultats dans le périmètre paginé · 0 lignes affichées sur cette page/);
  assert.match(empty, /Aucun résultat sur cette page/);
  assert.match(empty, /data-total="5" data-pages="3"/);
});

test('a server-filtered register identifies the scope of its count and keeps its matching rows', () => {
  const html = renderTable({
    serverPagination: { ...page, totalScopeLabel: 'dans le registre filtré' },
    searchControl: { value: 'identifiant traité sur le serveur', onChange: () => {}, rowsAlreadyFiltered: true },
  });
  assert.match(html, /5 résultats dans le registre filtré · 2 lignes affichées sur cette page/);
  assert.match(html, /<li>Alpha<\/li><li>Bravo<\/li>/);
  assert.doesNotMatch(html, /La recherche porte sur la page chargée/);
});

test('local table counts filtered results against the loaded scope and identifies the visible page', () => {
  const filtered = renderTable({ searchControl: { value: 'Bravo', onChange: () => {} } });
  assert.match(filtered, /<header>1 résultat sur 2<\/header>/);
  assert.match(filtered, /<li>Bravo<\/li>/);
  const paged = renderTable({ pageSize: 1 });
  assert.match(paged, /2 résultats · 1 ligne affichée sur cette page/);
  assert.match(paged, /<li>Alpha<\/li>/);
  assert.doesNotMatch(paged, /<li>Bravo<\/li>/);
});

test('a pending or failed load does not announce a stale or zero total', () => {
  for (const state of [{ loading: true }, { error: 'Lecture interrompue' }]) {
    const actions: TableActions = {};
    const html = renderTable({ serverPagination: page, ...state }, actions);
    assert.doesNotMatch(html, /résultats|data-total|<li>|L’export porte/);
    assert.equal(actions.canCopy, false);
    assert.equal(actions.exportDisabled, true);
  }
  assert.match(renderTable({ rows: [] }), /<header>0 résultats<\/header>/);
});

test('an out-of-range server page can return to the available page without showing or exporting stale rows', () => {
  for (const { total, expectedPage } of [{ total: 1, expectedPage: 0 }, { total: 5, expectedPage: 2 }]) {
    const visited: number[] = [];
    const actions: TableActions = {};
    const html = renderTable({ serverPagination: { ...page, page: 7, total, onPageChange: (next: number) => visited.push(next) } }, actions);
    assert.match(html, /Page indisponible dans le registre actuel/);
    assert.match(html, new RegExp('<button>Revenir à la page ' + (expectedPage + 1) + '</button>'));
    assert.doesNotMatch(html, /résultats|data-total|<li>|L’export porte/);
    assert.equal(actions.canCopy, false);
    assert.equal(actions.exportDisabled, true);
    assert.ok(actions.returnToPage);
    actions.returnToPage();
    assert.deepEqual(visited, [expectedPage]);
  }
});

test('a successfully loaded page retains independent copy and export permissions', () => {
  const actions: TableActions = {};
  renderTable({ serverPagination: page, canCopy: true, canExport: false }, actions);
  assert.equal(actions.canCopy, true);
  assert.equal(actions.exportDisabled, true);
  renderTable({ serverPagination: page, canCopy: false, canExport: true }, actions);
  assert.equal(actions.canCopy, false);
  assert.equal(actions.exportDisabled, false);
});

test('client page survives a fresh render, still exporting the complete filtered set', () => {
  const actions: TableActions={workspaceUpdates:[]};
  const rows=Array.from({length:17},(_,i)=>({id:String(i),name:'Record '+(i+1)}));
  const props={rows,contextKey:'commerce-map-opportunities'};
  renderTable(props,actions,'EN');
  actions.navigatePage?.(1);
  assert.deepEqual(actions.workspaceUpdates,[{page:'1'}]);
  const html=renderTable(props,actions,'EN',actions.workspaceUpdates![0]);
  assert.match(html,/<li>Record 11<[/]li>/);
  assert.doesNotMatch(html,/<li>Record 10<[/]li>/);
  assert.equal(actions.exportRows?.length,17);
  actions.navigatePage?.(0);
  assert.deepEqual(actions.workspaceUpdates?.at(-1),{page:''});
  assert.match(renderTable(props,{},'EN',{page:'-2'}),/<li>Record 1<[/]li>/);
  assert.match(renderTable(props,{},'EN',{page:'99'}),/<li>Record 11<[/]li>/);
});

test('an opted-in server register keeps its authoritative page callback', () => {
  const actions: TableActions={workspaceUpdates:[]};
  const visited:number[]=[];
  renderTable({contextKey:'commercial-documents',serverPagination:{...page,onPageChange:(value:number)=>visited.push(value)}},actions,'EN',{page:'7'});
  actions.navigatePage?.(2);
  assert.deepEqual(visited,[2]);
  assert.deepEqual(actions.workspaceUpdates,[]);
});

test('the Admin table changes density and row count, restores both from its URL, and preserves the filtered export',()=>{
  const rows=Array.from({length:23},(_,index)=>({id:String(index),name:`Person ${index+1}`}));
  const props={rows,contextKey:'admin-users',selectablePageSize:true,copyMode:'data'};
  const actions:TableActions={controls:new Map(),workspaceUpdates:[]};
  const initial=renderTable(props,actions,'FR',{page:'1'});
  assert.match(initial,/aria-label="Lignes par page"/);
  assert.match(initial,/<option value="10" selected="">10 lignes par page<\/option>/);
  assert.match(initial,/<li>Person 11<\/li>/);
  assert.equal(actions.controls?.size,2);
  actions.controls?.get('Lignes par page')?.({target:{value:'15'}});
  actions.controls?.get('Densité du tableau')?.({target:{value:'compact'}});
  assert.deepEqual(actions.workspaceUpdates,[{pageSize:'15',page:''},{density:'compact'}]);
  const params=new URLSearchParams('admin_user=authorised-selection&table.admin-audit.density=compact&table.admin-users.page=1');
  const merged=actions.workspaceUpdates!.reduce((query,patch)=>new URLSearchParams(mergeWorkspaceQuery(query,
    {page:'',pageSize:'',density:''},patch,{page:'table.admin-users.page',pageSize:'table.admin-users.pageSize',density:'table.admin-users.density'})),params);
  assert.equal(merged.get('admin_user'),'authorised-selection');
  assert.equal(merged.get('table.admin-audit.density'),'compact');
  assert.equal(merged.has('table.admin-users.page'),false);
  const afterReload=renderTable(props,actions,'EN',Object.fromEntries(merged));
  assert.match(afterReload,/data-density="compact"/);
  assert.match(afterReload,/aria-label="Rows per page"/);
  assert.match(afterReload,/<option value="15" selected="">15 rows per page<\/option>/);
  assert.equal((afterReload.match(/<li>/g)??[]).length,15);
  assert.equal(actions.exportRows?.length,23);
  assert.match(actions.copyText??'',/Person 23/);
  const limited=renderTable({...props,serverPagination:page},{},'EN',Object.fromEntries(merged));
  assert.doesNotMatch(limited,/aria-label="Rows per page"/);
  assert.equal((limited.match(/<li>/g)??[]).length,rows.length);
  const invalid=renderTable(props,{},'EN',{'table.admin-users.pageSize':'99','table.admin-users.density':'unknown'});
  assert.equal((invalid.match(/<li>/g)??[]).length,10);
  assert.match(invalid,/data-density="comfortable"/);
  assert.match(readFileSync('src/components/admin/AdminWorkspace.tsx','utf8'),/selectablePageSize=\{!model\.limited&&model\.page===0\}/);
});

test('the Finance register keeps its controlled view and exports the full filtered scope',()=>{
  const rows=Array.from({length:18},(_,index)=>({id:String(index),name:'Finance record '+(index+1)}));
  const views:string[]=[];
  const actions:TableActions={workspaceUpdates:[]};
  const props={rows,contextKey:'finance-expenses',selectablePageSize:true,
    renderCard:(row:{name:string})=>React.createElement('article',null,row.name)};
  const viewControl={value:'cards',onChange:(next:string)=>views.push(next)};
  const workspace={'table.finance-expenses.view':'table','table.finance-expenses.page':'1','table.finance-expenses.pageSize':'5'};
  const cards=renderTable({...props,viewControl},actions,'EN',workspace);
  assert.match(cards,/<article>Finance record 6<\/article>/);
  assert.doesNotMatch(cards,/<article>Finance record 11<\/article>/);
  assert.equal((cards.match(/<article>/g)??[]).length,5);
  assert.equal(actions.exportRows?.length,18);
  assert.ok(actions.switchView);
  actions.switchView('table');
  assert.deepEqual(views,['table']);
  assert.deepEqual(actions.workspaceUpdates,[]);
  const table=renderTable({...props,viewControl:{...viewControl,value:'table'}},actions,'FR',workspace);
  assert.match(table,/<li>Finance record 6<\/li>/);
  assert.equal(actions.exportRows?.length,18);
  const page=readFileSync('src/components/finance/FinanceOperationsPage.tsx','utf8');
  assert.match(page,/viewControl=\{\{value:view,onChange:finance_layout=>setWorkspace\(\{finance_layout\}\)\}\}/);
  assert.match(page,/headerAddon:<P6ColumnFilter/);
  assert.match(page,/columnFilters\[column\.key\]\.includes\(registerFilterValue\(column,row\)\)/);
  assert.match(page,/if \(column\.key === 'status'\) return row\.displayStatusKey/);
  assert.match(page,/JSON\.stringify\(\[currency,measuredAmount\(row\)\?\?null\]\)/);
});
