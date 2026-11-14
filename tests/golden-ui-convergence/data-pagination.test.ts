import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { p6PaginationWindow } from '../../src/lib/p6-ui/dataPagination.ts';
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
