const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('C:/Users/moham/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base=process.env.P6_ADMIN_PROOF_URL || 'http://127.0.0.1:3011';
const out=process.argv[2];
if(!out)throw new Error('EVIDENCE_DIRECTORY_REQUIRED');
const specs=[['ASTERIA','owner','asteria-industries','nexa-conseil',true],['ASTERIA','admin','asteria-industries','nexa-conseil',true],['NEXA','admin','nexa-conseil','asteria-industries',true],['ASTERIA','manager','asteria-industries','nexa-conseil',false],['ASTERIA','member','asteria-industries','nexa-conseil',false],['ORION','owner','orion-freelance','asteria-industries',true]];
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const credentials=JSON.parse(await fs.readFile('C:/ONEPILOT_PRIVATE/P6ONE_V18_LOT1/20260930T101058Z/synthetic-user-credentials.json','utf8'));
 const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true});
 const results=[];
 try{
  for(const [tenant,role,slug,foreign,allowed] of specs){
   if(process.env.P6_ADMIN_PROOF_ROLE && role!==process.env.P6_ADMIN_PROOF_ROLE)continue;
   const record={tenant,role,checks:{}};results.push(record);
   const qa=credentials.find(r=>String(r.tenant).includes(tenant) && r.role===role);
   if(!qa){record.error='SECURE_QA_ACCOUNT_NOT_FOUND';continue;}
   const ctx=await browser.newContext({viewport:{width:1440,height:900}});
   const page=await ctx.newPage();
   record.client_errors=[];
   const safeError=message=>String(message).replaceAll(qa.password,'[REDACTED]').replaceAll(qa.email,'[QA]').replace(/eyJ[A-Za-z0-9_.-]+/g,'[TOKEN]').slice(0,350);
   page.on('pageerror',error=>record.client_errors.push(safeError(error.message)));
   page.on('console',message=>{if(message.type()==='error')record.client_errors.push(safeError(message.text()));});
   try{
    await page.goto(base+'/login',{waitUntil:'networkidle'});
    await page.getByLabel('Adresse e-mail professionnelle',{exact:true}).fill(qa.email);
    await page.getByLabel('Mot de passe',{exact:true}).fill(qa.password);
    await page.getByRole('button',{name:'Se connecter',exact:true}).click();
    await page.waitForURL(url=>url.pathname.startsWith('/'+slug+'/'),{timeout:45000});
    await page.getByRole('combobox',{name:'Organisation active',exact:true}).waitFor({state:'visible',timeout:30000});
    const tenants=await page.getByRole('combobox',{name:'Organisation active',exact:true}).locator('option').allTextContents();
    record.checks.switcher_only_own_tenant=tenants.length===1 && !tenants.some(s=>s.includes(tenant==='ASTERIA'?'NEXA':'ASTERIA'));
    record.checks.sidebar_visibility=(await page.getByRole('link',{name:'Administration de l’organisation',exact:true}).count()>0)===allowed;
    record.phase='own_admin';const ownResponse=await page.goto(base+'/'+slug+'/admin/seats',{waitUntil:'networkidle'});record.own_http_status=ownResponse?.status();
    if(allowed){await page.getByRole('heading',{name:'Seats & utilisation',exact:true,level:1}).waitFor({state:'visible',timeout:30000});record.checks.own_admin_allowed=true;record.checks.no_foreign_rows=!(await page.locator('main').innerText()).includes(foreign==='nexa-conseil'?'NEXA CONSEIL':'ASTERIA INDUSTRIES');}
    else{await page.getByRole('heading',{name:'Accès refusé',exact:true,level:1}).waitFor({state:'visible',timeout:30000});record.denial_code=await page.locator('[data-admin-denial]').getAttribute('data-admin-denial');record.checks.own_admin_denied=record.denial_code==='ROLE_DENIED' && (await page.getByRole('heading',{name:'Seats & utilisation',exact:true,level:1}).count())===0;}
    await page.screenshot({path:path.join(out,`${tenant.toLowerCase()}-${role}-admin.png`),fullPage:false});
    await page.goto(base+'/'+foreign+'/admin/seats',{waitUntil:'networkidle'});
    await page.waitForURL(url=>url.pathname==='/access-denied',{timeout:30000});record.checks.foreign_route_denied=page.url().includes('TENANT_DENIED');
    await page.goto(base+'/platform/admin',{waitUntil:'networkidle'});
    await page.waitForURL(url=>url.pathname==='/access-denied',{timeout:30000});record.checks.platform_denied=page.url().includes('ROLE_DENIED') || page.url().includes('FORBIDDEN');
    const response=await ctx.request.post(base+'/api/organizations/'+foreign+'/admin/commands',{headers:{Origin:base,'Content-Type':'application/json'},data:{action:'suspend_membership',tenantId:qa.tenant_id,targetId:qa.user_id,reason:'Negative cross-tenant route test'}});
    const error=await response.json();record.api_status=response.status();record.api_error=error.error;record.checks.cross_tenant_api_denied=response.status()===403 && error.error==='TENANT_DENIED';
   }catch(error){record.error=error.name==='TimeoutError'?'BROWSER_EXPECTATION_TIMEOUT':'BROWSER_CHECK_ERROR';record.last_path=new URL(page.url()).pathname;record.denial_code=new URL(page.url()).searchParams.get('code');if(!record.last_path.includes('login')){record.headings=await page.locator('h1,h2').allTextContents().catch(()=>[]);await page.screenshot({path:path.join(out,`${tenant.toLowerCase()}-${role}-failure.png`)}).catch(()=>{});}}
   finally{await ctx.close();}
   record.pass=!record.error && Object.values(record.checks).every(Boolean);
   console.log(JSON.stringify(record));
  }
 }finally{await browser.close();await fs.writeFile(path.join(out,'role-matrix.json'),JSON.stringify(results,null,2));}
 process.exitCode=results.every(r=>r.pass)?0:1;
})().catch(()=>{console.error('BROWSER_VERIFICATION_FAILED');process.exitCode=1;});
