import assert from 'node:assert/strict';import test from 'node:test';
import {verifiedSurfacePhase} from '../../src/lib/p6-ui/verifiedSurface.ts';
const same={checking:true,authenticated:true,identityKey:'actor:tenant-a',retainedIdentityKey:'actor:tenant-a'};
test('initial unresolved authentication never mounts business content',()=>assert.equal(verifiedSurfacePhase({...same,authenticated:false,identityKey:null,retainedIdentityKey:null}),'initial'));
test('only an already verified same actor and tenant may retain a hidden tree',()=>assert.equal(verifiedSurfacePhase(same),'rechecking'));
test('different actor, tenant or received membership revision cannot retain the former tree',()=>{for(const identityKey of ['other:tenant-a','actor:tenant-b','actor:tenant-a:changed-membership'])assert.equal(verifiedSurfacePhase({...same,identityKey}),'initial');});
test('logout, expired validation or absent identity unmount content',()=>{assert.equal(verifiedSurfacePhase({...same,checking:false,authenticated:false}),'blocked');assert.equal(verifiedSurfacePhase({...same,checking:false,identityKey:null}),'blocked');assert.equal(verifiedSurfacePhase({...same,authenticated:false}),'initial');});
test('successful normal validation reveals only the current identity',()=>assert.equal(verifiedSurfacePhase({...same,checking:false,retainedIdentityKey:null}),'ready'));
test('pending verification is never treated as successful authentication',()=>assert.notEqual(verifiedSurfacePhase(same),'ready'));

import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';
import type {ComponentType,ReactNode} from 'react';
const require=createRequire(new URL('../../package.json',import.meta.url));
const ts=require('typescript') as typeof import('typescript');
const React=require('react') as typeof import('react');
const {renderToStaticMarkup}=require('react-dom/server') as typeof import('react-dom/server');
const output=ts.transpileModule(readFileSync(new URL('../../src/components/p6/P6VerifiedSurface.tsx',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const loaded={exports:{}} as {exports:{P6VerifiedSurface:ComponentType<{phase:'ready'|'initial'|'rechecking'|'blocked';identityKey:string|null;children?:ReactNode}>}};
new Function('require','module','exports',output)(require,loaded,loaded.exports);
const Surface=loaded.exports.P6VerifiedSurface;
test('real surface does not render child content before initial validation or after rejection',()=>{
 for(const phase of ['initial','blocked'] as const){let renders=0;function Draft(){renders++;return React.createElement('input',{defaultValue:'brouillon synthétique'});}
  const html=renderToStaticMarkup(React.createElement(Surface,{phase,identityKey:null},React.createElement(Draft)));assert.equal(renders,0);assert.doesNotMatch(html,/brouillon/);}
});
test('real retained markup is hidden, inert and busy while rechecking',()=>{
 const html=renderToStaticMarkup(React.createElement(Surface,{phase:'rechecking',identityKey:'actor:tenant-a'},React.createElement('input',{defaultValue:'brouillon synthétique'})));
 assert.match(html,/aria-busy="true"/);assert.match(html,/hidden=""/);assert.match(html,/inert=""/);assert.match(html,/display:none/);assert.match(html,/brouillon synthétique/);
});
test('completed validation exposes the current surface without an inert or hidden gate',()=>{
 const html=renderToStaticMarkup(React.createElement(Surface,{phase:'ready',identityKey:'actor:tenant-a'},'contenu validé'));assert.doesNotMatch(html,/hidden=|inert=/);assert.match(html,/contenu validé/);
});
