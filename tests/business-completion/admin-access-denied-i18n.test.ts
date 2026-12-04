import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import * as React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import ts from "typescript";

const code=ts.transpileModule(readFileSync("src/components/admin/AdminAccessDenied.tsx","utf8"),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},
}).outputText;

test("the administrative rejection follows the shell language without changing code or destination",()=>{
 const fallback=createRequire(import.meta.url);
 const component={} as {AdminAccessDenied:React.ComponentType<{code:string;reference?:string}>};
 let language="FR";
 const modules:Record<string,unknown>={
  "next/link":{default:({href,children}:{href:string;children:React.ReactNode})=>React.createElement("a",{href},children)},
  "@/components/p6/p6SelectorLanguage":{useP6SelectorLanguage:()=>language},
 };
 new Function("require","exports",code)((name:string)=>modules[name]??fallback(name),component);
 const props={code:"ROLE_DENIED",reference:"asteria-industries"};
 const render=()=>renderToStaticMarkup(React.createElement(component.AdminAccessDenied,props));
 const french=render();
 assert.match(french,/<h1[^>]*>Accès refusé<\/h1>/);
 assert.match(french,/>Revenir à mon espace<\/a>/);
 language="EN";
 const english=render();
 assert.match(english,/<h1[^>]*>Access denied<\/h1>/);
 assert.match(english,/>Return to my workspace<\/a>/);
 assert.doesNotMatch(english,/Accès refusé/);
 for(const html of [french,english]){
  assert.match(html,/data-admin-denial="ROLE_DENIED"/);
  assert.match(html,/href="\/asteria-industries\/dashboard"/);
 }
});
