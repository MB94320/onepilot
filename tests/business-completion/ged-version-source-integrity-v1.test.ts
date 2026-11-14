import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {documentVersionReadProjection} from '../../src/lib/business/documentReferences.ts';

const row={id:'f5800000-0000-4000-8000-000000000042',version_number:2,status:'review',created_at:'2026-11-14T09:00:00.000Z'};

test('the GED version projection refuses an ambiguous or malformed history as one unavailable source',()=>{
 assert.deepEqual(documentVersionReadProjection([row]),[{id:row.id,number:2,status:'review',createdAt:row.created_at}]);
 for(const rows of [
  [row,{...row,id:'f5800000-0000-4000-8000-000000000043'}],
  [row,{...row,version_number:1}],
  [{...row,status:'  '}],
  [{...row,created_at:'not-a-date'}],
  [{...row,id:'  '}],
 ])assert.throws(()=>documentVersionReadProjection(rows),/DOCUMENT_VERSION_SOURCE_INCOMPATIBLE/);
});

test('the protected route and active history fail closed with a retry instead of rendering partial versions',()=>{
 const route=readFileSync('src/app/api/organizations/[orgId]/documents/versions/route.ts','utf8');
 const history=readFileSync('src/components/p6/P6DocumentVersionHistory.tsx','utf8');
 assert.match(route,/versions:documentVersionReadProjection\(rows\)/);
 assert.match(route,/return NextResponse\.json\(\{message:status===401[\s\S]*?'Le registre des versions est indisponible\.'\},\{status,headers\}\)/);
 assert.match(history,/versions\.isError\?<div className="space-y-2">/);
 assert.match(history,/onClick=\{\(\)=>void versions\.refetch\(\)\}/);
 assert.match(history,/const confirmed=versions\.isSuccess&&!versions\.isFetching&&!versions\.isPlaceholderData/);
 assert.doesNotMatch(route,/service_role|SUPABASE_SERVICE/);
});
