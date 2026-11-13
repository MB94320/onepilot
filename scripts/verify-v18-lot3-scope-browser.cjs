const fs=require('node:fs/promises');const path=require('node:path');
const {chromium}=require('C:/Users/moham/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base='http://127.0.0.1:3011';const out=process.argv[2];if(!out)throw new Error('EVIDENCE_DIRECTORY_REQUIRED');
// Read only the AdminWorkspace public RSC props, never cookies/JWT/storage state.
function adminProjection(html){
 const chunks=[];
 for(const match of html.matchAll(/self\.__next_f\.push\((\[.*?\])\)/g)){try{const data=JSON.parse(match[1]);if(data[0]===1 && typeof data[1]==='string')chunks.push(data[1]);}catch{}}
 const walk=value=>{if(!value || typeof value!=='object')return null;if(value.context && value.model && value.section)return {context:value.context,model:value.model,section:value.section};for(const child of Object.values(value)){const found=walk(child);if(found)return found;}return null;};
 for(const line of chunks.join('').split('\n')){const index=line.indexOf(':');if(index<0)continue;try{const found=walk(JSON.parse(line.slice(index+1)));if(found)return found;}catch{}}
 throw new Error('ADMIN_SERIALIZED_PROJECTION_NOT_FOUND');
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const credentials=JSON.parse(await fs.readFile('C:/ONEPILOT_PRIVATE/P6ONE_V18_LOT1/20260930T101058Z/synthetic-user-credentials.json','utf8'));
 const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true});const results=[];
 try{for(const [tenant,role,slug] of [['ASTERIA','admin','asteria-industries'],['NEXA','admin','nexa-conseil'],['ORION','owner','orion-freelance']]){
  const qa=credentials.find(r=>String(r.tenant).includes(tenant) && r.role===role);if(!qa)throw new Error('PRIVATE_ACCOUNT_REQUIRED');
  const ctx=await browser.newContext({viewport:{width:1440,height:900}});const page=await ctx.newPage();const record={tenant,role,checks:{},clientErrors:[]};results.push(record);
  page.on('pageerror',error=>record.clientErrors.push(String(error.message).replaceAll(qa.password,'[REDACTED]').replaceAll(qa.email,'[QA]').replace(/eyJ[\w.-]+/g,'[TOKEN]').slice(0,250)));
  try{
   await page.goto(base+'/login',{waitUntil:'networkidle'});await page.getByLabel('Adresse e-mail professionnelle',{exact:true}).fill(qa.email);await page.getByLabel('Mot de passe',{exact:true}).fill(qa.password);await page.getByRole('button',{name:'Se connecter',exact:true}).click();await page.waitForURL(url=>url.pathname.startsWith('/'+slug+'/'),{timeout:45000});
   const foreign=credentials.filter(r=>!String(r.tenant).includes(tenant));const ids=[...new Set(foreign.map(r=>r.tenant_id))];const names=['ASTERIA INDUSTRIES','NEXA CONSEIL','ORION FREELANCE'].filter(n=>!n.includes(tenant));
   for(const section of ['', '/seats','/subscriptions','/abonnements','/parametrage','/audit','/identities','/utilisateurs','/securite']){
    const response=await page.goto(base+'/'+slug+'/admin'+section,{waitUntil:'networkidle'});await page.locator('[data-admin-scope="tenant"]').waitFor();
    const projection=adminProjection(await response.text());const serialized=JSON.stringify(projection.model);const text=await page.locator('[data-admin-scope]').innerText();
    record.checks[section || 'root']=projection.context.scope==='tenant' && projection.context.activeTenantId===qa.tenant_id && projection.model.activeTenantId===qa.tenant_id && !names.some(n=>serialized.includes(n) || text.includes(n)) && !ids.some(id=>serialized.includes(id)) && !text.includes('Control Plane') && !text.includes('Tenants & consommation');
    if(!section){record.checks.local_kpis=!('organizations' in projection.model.metrics) && projection.model.rows.length===1 && projection.model.rows[0].organization_id===qa.tenant_id;await page.screenshot({path:path.join(out,tenant.toLowerCase()+'-tenant-root.png'),fullPage:true});}
   }
   await page.goto(base+'/'+slug+'/admin/organisations',{waitUntil:'networkidle'});record.checks.global_alias_denied=await page.locator('[data-admin-denial="ROLE_DENIED"]').isVisible();
  }catch(error){record.error=error.message==='ADMIN_SERIALIZED_PROJECTION_NOT_FOUND' ? error.message : error.name==='TimeoutError'?'BROWSER_EXPECTATION_TIMEOUT':'BROWSER_CHECK_ERROR';}
  finally{await ctx.close();}record.pass=!record.error && record.clientErrors.length===0 && Object.values(record.checks).every(Boolean);console.log(JSON.stringify(record));
 }}finally{await browser.close();await fs.writeFile(path.join(out,'scope-matrix.json'),JSON.stringify(results,null,2));}
 process.exitCode=results.length===3 && results.every(r=>r.pass)?0:1;
})().catch(()=>{console.error('SCOPE_BROWSER_VERIFICATION_FAILED');process.exitCode=1;});
