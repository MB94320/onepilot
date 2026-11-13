import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const source=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');

test('a failed governed review read exposes an explicit retry without changing context',()=>{
 assert.match(source,/enabled:reviewOpen&&canReadDocuments/);
 assert.match(source,/review\.isError\?<div className="space-y-2"><p role="alert">\{reviewErrorLabel\(review\.error,copy\)\}<\/p><P6Button variant="ghost" onClick=\{\(\)=>void review\.refetch\(\)\}>\{copy\.retry\}<\/P6Button><\/div>/);
 assert.match(source,/queryKey:\['assistant-document-review',tenant\?\.id\]/);
 const errorBranch=source.slice(source.indexOf('review.isError?'),source.indexOf(':entries.length===0?'));
 assert.doesNotMatch(errorBranch,/(?:updateWorkspace|\bfetch\(|mutate\()/);
});

test('review and catalogue retries share explicit FR and EN copy',()=>{
 assert.match(source,/retry:'Réessayer'/);
 assert.match(source,/retry:'Retry'/);
 assert.match(source,/documentSearch\.refetch\(\)\}>\{copy\.retry\}/);
 assert.match(source,/review\.refetch\(\)\}>\{copy\.retry\}/);
});
