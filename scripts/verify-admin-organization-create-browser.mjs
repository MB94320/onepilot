import assert from "node:assert/strict";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {tmpdir} from "node:os";
import {dirname,isAbsolute,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";

const require=createRequire(import.meta.url);
const repo=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const playwright=process.env.P6ONE_QA_PLAYWRIGHT_PATH;
if(playwright)assert.ok(isAbsolute(playwright),"Playwright must be an absolute trusted installation path.");
const {chromium}=require(playwright??"playwright");
const {webpack}=require("next/dist/compiled/webpack/webpack");
const fixtureRoot=resolve(process.env.P6ONE_BROWSER_FIXTURE_TEMP??tmpdir());
assert.ok(!fixtureRoot.includes("!"),"Set P6ONE_BROWSER_FIXTURE_TEMP to a writable temporary folder with no exclamation mark.");
const fixturePrefix=join(fixtureRoot,"p6one-organization-browser-");
const fixture=await mkdtemp(fixturePrefix);
assert.ok(resolve(fixture).startsWith(fixturePrefix));
const formPath="/platform/admin/organizations/create";
const commandPath="/api/platform/admin/organizations/create";
const actor="10000000-0000-4000-8000-000000000001";
const owner="10000000-0000-4000-8000-000000000002";

async function buildFixture(){
 const entry=join(fixture,"entry.tsx");
 const loader=join(fixture,"transpile.cjs");
 await writeFile(loader,`const ts=require(${JSON.stringify(require.resolve("typescript"))});
  module.exports=source=>ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;`);
 await writeFile(entry,`import {createRoot} from "react-dom/client";
  import {AppRouterContext} from "next/dist/shared/lib/app-router-context.shared-runtime";
  import {AdminPlatformOrganizationCreate} from "@/components/admin/AdminPlatformOrganizationCreate";
  const router={push(){},replace(){},back(){},forward(){},refresh(){},prefetch(){return Promise.resolve()}};
  createRoot(document.getElementById("fixture")).render(<AppRouterContext.Provider value={router}>
   <AdminPlatformOrganizationCreate actorId=${JSON.stringify(actor)} verified={true}/>
  </AppRouterContext.Provider>);`);
 const compiler=webpack({
  mode:"production",context:repo,entry,output:{path:fixture,filename:"fixture.js"},optimization:{minimize:false},
  module:{rules:[{test:/\.tsx?$/,use:loader},{test:/\.css$/,type:"asset/source"}]},
  resolve:{alias:{"@":join(repo,"src")},extensions:[".tsx",".ts",".mjs",".js"],modules:[join(repo,"node_modules")]},
 });
 await new Promise((resolveBuild,reject)=>compiler.run((error,stats)=>compiler.close(closeError=>{
  if(error||closeError)return reject(error??closeError);
  if(stats.hasErrors())return reject(new Error(stats.toString({all:false,errors:true})));
  resolveBuild();
 })));
 return readFile(join(fixture,"fixture.js"));
}

let browser;
try{
 const bundle=await buildFixture();
 const origin="http://localhost";
 browser=await chromium.launch({channel:"chrome",headless:true,args:["--disable-sync"]});
 const page=await browser.newPage({serviceWorkers:"block"});
 page.setDefaultTimeout(10000);
 page.on("pageerror",error=>console.error("Browser fixture error",error.message));
 const requests=[];
 await page.route("**/*",async route=>{
  const request=route.request();
  const url=new URL(request.url());
  if(url.origin!==origin)return route.abort();
  if(request.method()==="GET"&&url.pathname===formPath)return route.fulfill({contentType:"text/html; charset=utf-8",
   body:'<!doctype html><html lang="fr"><div id="fixture"></div><script>window.process={env:{}};</script><script src="/fixture.js"></script></html>'});
  if(request.method()==="GET"&&url.pathname==="/fixture.js")return route.fulfill({contentType:"application/javascript",body:bundle});
  if(url.pathname!==commandPath||request.method()!=="POST")return route.abort();
  const submitted=request.postDataJSON();
  requests.push(submitted);
  if(requests.length<3)return route.abort("failed");
  const {id,name,slug}=submitted;
  return route.fulfill({status:200,json:{id,name,slug}});
 });
 const values={name:"QA Entreprise navigateur",slug:"qa-recette-navigateur",ownerId:owner,reason:"Vérification locale du rechargement"};
 async function submit(overrides={}){
  for(const [field,value] of Object.entries({...values,...overrides}))await page.locator(`[name="${field}"]`).fill(value);
  await page.getByRole("button",{name:"Créer l’entreprise",exact:true}).click();
 }
 const pending=page.getByRole("link",{name:"Vérifier la référence dans le registre",exact:true});
 const registryLink=id=>`/platform/admin/organizations?org_field=reference&org_query=${id}&admin_organization=${id}`;
 await page.goto(origin+formPath);
 await submit();
 await pending.waitFor();
 await page.getByRole("alert").waitFor();
 assert.match(await page.getByRole("alert").innerText(),/Création indisponible/);
 const first=requests[0];
 assert.match(first.id,/^[a-f0-9-]{36}$/);
 assert.equal(await pending.getAttribute("href"),registryLink(first.id));
 const stored=await page.evaluate(key=>JSON.parse(sessionStorage.getItem(key)),`p6one.organization-create.${actor}`);
 assert.deepEqual(Object.keys(stored).sort(),["fingerprint","id"]);
 assert.equal(stored.id,first.id);
 assert.match(stored.fingerprint,/^[a-f0-9]{64}$/);

 await page.reload();
 await pending.waitFor();
 assert.equal(await pending.getAttribute("href"),registryLink(first.id));
 assert.equal(await page.locator('[name="reason"]').inputValue(),"");
 await submit({name:` ${values.name} `});
 await page.getByRole("alert").waitFor();
 assert.deepEqual(requests[1],first);

 const changedReason="Vérification locale d’une demande modifiée";
 await submit({reason:changedReason});
 const created=page.getByRole("link",{name:"Afficher l’entreprise dans le registre",exact:true});
 await created.waitFor();
 assert.equal(requests.length,3);
 assert.notEqual(requests[2].id,first.id);
 assert.equal(requests[2].reason,changedReason);
 assert.equal(await created.getAttribute("href"),registryLink(requests[2].id));
 await page.reload();
 await page.getByRole("button",{name:"Créer l’entreprise",exact:true}).waitFor();
 assert.equal(await pending.count(),0);
 assert.equal(await page.evaluate(key=>sessionStorage.getItem(key),`p6one.organization-create.${actor}`),null);
 console.log("ADM02_BROWSER_SIMULATED",{browser:"Chrome",component:"AdminPlatformOrganizationCreate",requestsIntercepted:requests.length,
  forwardedMutations:0,exactRegistryReferenceAfterReload:true,sameRequestIdAfterReload:true,newIdForModifiedRequest:true,
  referenceClearedOnValidReceipt:true,authorizationAndPersistence:"not exercised by this local fixture"});
}finally{
 await browser?.close();
 await rm(fixture,{recursive:true,force:true});
}
