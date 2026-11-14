import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {commercialDocumentSelection} from '../../src/lib/business/commercialDocumentSelection.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const id='e1111111-1111-4111-8111-111111111111';
const other='f2222222-2222-4222-8222-222222222222';
const rows=[{id,title:'Order A',canWrite:true},{id:other,title:'Order B',canWrite:false}];
const params=(fields:Record<string,string>)=>new URLSearchParams(fields);

test('document links resolve the exact authorized page record after reload only from a fresh read',()=>{
 const search=params({documentDetailId:id.toUpperCase(),documentOffset:'50',documentKind:'order'});
 assert.equal(commercialDocumentSelection(params({documentId:id}),rows,true).row,rows[0]);
 assert.equal(commercialDocumentSelection(new URLSearchParams(search.toString()),rows,true).row,rows[0]);
 assert.equal(commercialDocumentSelection(search,rows,false).row,null);
 assert.equal(commercialDocumentSelection(search,[rows[1]],true).row,null);
 assert.equal(commercialDocumentSelection(search,[rows[0],rows[0]],true).row,null);
 assert.deepEqual(commercialDocumentSelection(search,[{...rows[0],canWrite:false}],true).row,{...rows[0],canWrite:false});
 for(const query of [params({documentDetailId:'../other'}),params({documentDetailId:id,documentId:other}),new URLSearchParams(`documentId=${id}&documentId=${id}`)]){
  assert.deepEqual(commercialDocumentSelection(query,rows,true),{requested:true,valid:false,row:null});
 }
});

test('closing either exact link preserves the current search, kind and page across F5',()=>{
 const defaults={documentId:'',documentDetailId:''};
 const selection={documentSearch:'Project Alpha',documentOffset:'50',documentKind:'contract'};
 for(const key of ['documentId','documentDetailId']){
  const selected=params({...selection,[key]:id});
  const closed=new URLSearchParams(mergeWorkspaceQuery(selected,defaults,defaults));
  assert.deepEqual(Object.fromEntries(closed),selection);
  assert.deepEqual(commercialDocumentSelection(closed,rows,true),{requested:false,valid:false,row:null});
 }
});

test('canonical quotes on the historical path still use the route ID and stay closed after an explicit return',()=>{
 const history=readFileSync('src/components/p6/P6CommercialHistory.tsx','utf8');
 const route=readFileSync('src/app/[orgId]/(protected)/avant-vente/[id]/page.tsx','utf8');
 assert.match(route,/<P6CommercialHistory \{\.\.\.await params\} kind="quote"/);
 assert.match(history,/if\(canonical\.data\)return <P6BusinessWorkspace [^>]* document=\{\{id,type:kind\}\}/);
 assert.equal(commercialDocumentSelection(params({}),rows,true,id).row,rows[0]);
 const closed=params({documentDetailClosed:'1',documentSearch:'Project Alpha'});
 assert.deepEqual(commercialDocumentSelection(new URLSearchParams(closed.toString()),rows,true,id),
  {requested:false,valid:false,row:null});
 closed.set('documentDetailId',other);
 assert.equal(commercialDocumentSelection(closed,rows,true,id).row,rows[1]);
 closed.append('documentDetailId',id);
 assert.deepEqual(commercialDocumentSelection(closed,rows,true,id),{requested:true,valid:false,row:null});
});

test('mounted Orders and Quotes use the same scoped selection and clear it on navigation without replaying mutations',()=>{
 const page=readFileSync('src/components/p6/P6CommercialDocuments.tsx','utf8');
 const workspace=readFileSync('src/components/p6/P6BusinessWorkspace.tsx','utf8');
 assert.match(workspace,/<P6CommercialDocuments orgId=\{orgId\}/);
 assert.match(workspace,/sourceFresh=\{query\.isSuccess&&query\.isFetchedAfterMount&&!query\.isFetching&&!query\.isPlaceholderData\}/);
 assert.match(page,/const detailReady=registerType&&!canReuseSource[\s\S]{0,180}:sourceFresh;/);
 assert.match(page,/commercialDocumentSelection\(params,visible,detailReady,document\?\.id\)/);
 assert.match(page,/register\.isSuccess&&!register\.isFetching&&!register\.isPlaceholderData&&searchTerm===debouncedSearch/);
 assert.match(page,/onSelect=\{setDetail\} selectedId=\{detail\?\.id\}/);
 assert.match(page,/if\(id&&detailReady\)updateContext\(\{documentDetailId:id,documentId:'',documentDetailClosed:''\}\)/);
 assert.match(page,/onClose=\{closeDetail\} footer=\{<P6Button onClick=\{closeDetail\}>\{copy\.returnRegister\}/);
 assert.match(page,/onPageChange:\(page:number\)=>updateContext\(\{\.\.\.clearDetail,documentOffset:/);
 assert.match(page,/onChange:\(value:string\)=>updateContext\(\{\.\.\.clearDetail,documentSearch:/);
 assert.doesNotMatch(page,/\[selectedDetail|\[requestedDetailId/);
});
