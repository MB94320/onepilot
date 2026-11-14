import assert from 'node:assert/strict';
import test from 'node:test';
import {existsSync,readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';

// Render the actual compatibility entry point and its actual registry. No
// implementation stubs: this catches props silently discarded by a wrapper.
const root=process.cwd(),cache=new Map<string,Record<string,unknown>>();
const nativeRequire=createRequire(import.meta.url);
function load(file:string):Record<string,unknown>{
 const cached=cache.get(file);if(cached)return cached;
 const exports:Record<string,unknown>={};cache.set(file,exports);
 const compiled=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true,resolveJsonModule:true}}).outputText;
 new Function('require','exports',compiled)((name:string)=>{
  if(!name.startsWith('.')&&!name.startsWith('@/'))return nativeRequire(name);
  const base=name.startsWith('@/')?path.join(root,'src',name.slice(2)):path.resolve(path.dirname(file),name);
  const resolved=[base,base+'.ts',base+'.tsx',path.join(base,'index.ts')].find(candidate=>existsSync(candidate)&&/\.tsx?$/.test(candidate));
  if(!resolved)throw Error('Unresolved source dependency: '+name);
  return load(resolved);
 },exports);
 return exports;
}
const canonical=load(path.join(root,'src/components/p6/P6SemanticBadge.tsx')).P6SemanticBadge as React.ComponentType<Record<string,unknown>>;
const compatibility=load(path.join(root,'src/components/p6/P6BusinessBadge.tsx')).P6SemanticBadge as typeof canonical;
const render=(props:Record<string,unknown>)=>renderToStaticMarkup(React.createElement(compatibility,props));
test('compatibility entry point is the actual canonical badge, without a partial props wrapper',()=>{
 assert.equal(compatibility,canonical);
});
test('measurement categories remain distinct and preserve their French labels',()=>{
 const rows=[['hour','Heures','blue'],['day','Jours','violet'],['half_day','Demi-journées','cyan'],['fte','ETP','teal']];
 const rendered=rows.map(([categoryValue,label])=>render({category:'measurement_unit',categoryValue,label}));
 assert.equal(new Set(rendered.map(markup=>markup.match(/data-p6-badge-category="([^"]+)"/)?.[1])).size,4);
 for(let i=0;i<rows.length;i++){assert.ok(rendered[i].includes(rows[i][1]));assert.ok(rendered[i].includes('data-p6-badge-reference="measurement_unit"'));}
});
test('commercial document categories retain code, colour, detail and accessibility attributes',()=>{
 for(const [categoryValue,label] of [['quote','Devis'],['order','Commande'],['contract','Contrat']]){
  const props={category:'commercial-document-type',categoryValue,label,detail:'Version consultée',id:'badge-'+categoryValue,'aria-label':label,'data-origin':'test'};
  assert.equal(render(props),renderToStaticMarkup(React.createElement(canonical,props)));
  assert.match(render(props),/title="Version consultée"/);assert.match(render(props),/data-origin="test"/);
 }
});
test('canonical workflow semantics are retained rather than treating states as arbitrary categories',()=>{
 const approved=render({label:'Approuvée',semanticValue:'approved'});
 const draft=render({label:'Brouillon',semanticValue:'draft'});
 const cancelled=render({label:'Annulée',semanticValue:'cancelled'});
 assert.match(approved,/data-p6-badge-tone="success"/);
 assert.notEqual(approved,draft);assert.notEqual(draft,cancelled);
 assert.match(approved,/data-p6-badge-value="approved"/);
});
test('unknown category does not acquire an invented colour and an explicit tone is preserved',()=>{
 const unknown=render({label:'Non renseigné',category:'measurement_unit',categoryValue:'unknown'});
 assert.doesNotMatch(unknown,/data-p6-badge-category=/);
 assert.match(render({label:'Attention',tone:'warning','aria-live':'polite'}),/data-p6-badge-tone="warning"/);
});

test('presentation state color is consumed by Golden and never forwarded to the DOM',()=>{
 const markup=render({label:'Actif',tone:'success',badgeColor:'active','aria-label':'Client actif'});
 assert.match(markup,/data-p6-badge-state="active"/);
 assert.doesNotMatch(markup,/\bbadgecolor=/i);
 assert.match(markup,/aria-label="Client actif"/);
});
