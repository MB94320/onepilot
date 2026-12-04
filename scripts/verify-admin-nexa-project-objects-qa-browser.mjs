import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {assertQaBuild,browserArgs,origin,signInSynthetic} from "./admin-qa-synthetic-browser.mjs";
const [build,phase]=process.argv.slice(2);
assert.match(build??'',/^[a-f0-9]{40}$/);
const email='nexa-conseil.approver@demo360.example.test';

assert.ok(['active','revoked'].includes(phase));
assert.equal(origin,'https://demo.p6one.com');
let input='';
for await(const chunk of process.stdin){input+=chunk;if(input.length>4096)throw Error('Invalid input');}
const credential=JSON.parse(input.replace(/^\uFEFF/,''));
input='';
assert.equal(credential.ref,'rstazhtzkfftspusooqc');
assert.equal(credential.email,email);
const {chromium}=createRequire(import.meta.url)(process.env.P6ONE_QA_PLAYWRIGHT_PATH??'playwright');
const browser=await chromium.launch({channel:'chrome',headless:true,args:browserArgs});
try{
 const page=await browser.newPage({locale:'fr-FR'});
 await assertQaBuild(page,build);
 await signInSynthetic(page,email,credential);
 const p=await page.request.get(origin+'/api/account/profile/read');
 assert.equal(p.status(),200);
 const a=await p.json();
 assert.ok(a.account?.email===email&&a.account?.founder===false&&a.security?.aal==='aal2'&&
  a.organizations?.some(o=>o.id==='d3600000-0000-4000-8002-000000000000'&&o.role==='manager'&&o.status==='active'));
 await page.route('**/*',r=>['GET','HEAD','OPTIONS'].includes(r.request().method())?r.continue():r.abort());
 const rows=[
  ['portfolio','b8824d61-7882-4513-b9a2-728836029e83','Portefeuille synthétique de recette V10.4','QA-V104-PORT','Actif'],
  ['lot','daa65dda-71e2-4397-9e57-8810e490a3af','Lot synthétique de recette V10.4','QA-V104-LOT','Planifié']
 ];
 const destination=(scope,id)=>origin+'/nexa-conseil/projects-consultation/'+scope+'/'+id;
 const deny=page.getByRole('heading',{name:'Objet indisponible dans votre périmètre',exact:true});
 for(const [scope,id,name,code,status] of rows){
  await page.goto(destination(scope,id),{waitUntil:'domcontentloaded'});
  for(let i=0;i<2;i++){
   if(phase==='active'){
    await page.getByRole('heading',{name,exact:true}).waitFor();
    const card=page.locator('section[data-block-semantic]').filter({has:page.getByRole('heading',{name:'Identification',exact:true})});
    assert.deepEqual((await card.locator('dd').allTextContents()).map(s=>s.trim()),[code,status]);
   }else await deny.waitFor();
   if(i===0)await page.reload({waitUntil:'domcontentloaded'});
  }
  await page.goto(destination(scope==='portfolio'?'lot':'portfolio',id),{waitUntil:'domcontentloaded'});
  await deny.waitFor();
  console.log('QA_V104_EXACT_PROJECT_OBJECT',{phase,scope,code,aal:'aal2',f5:true,otherKindDenied:true});
 }
 await assertQaBuild(page,build);
}finally{credential.password=credential.totp='';await browser.close();}
