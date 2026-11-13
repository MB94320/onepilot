
import {createRequire} from 'node:module';
import {readFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import assert from 'node:assert/strict';

const {values}=parseArgs({options:{
 base:{type:'string',default:'http://127.0.0.1:3003'},org:{type:'string'},
 only:{type:'string'},bindings:{type:'string'},captures:{type:'string'},level:{type:'string',default:'golden'},
 'staffing-writer':{type:'boolean'},'wait-login':{type:'boolean'},'self-test':{type:'boolean'},'matrix-only':{type:'boolean'},
}});
if(!['smoke','golden'].includes(values.level))throw Error('Niveaux automatisés : smoke ou golden. Les E2E métier ont leur propre scénario.');
const allowedOrigins=new Set(['http://localhost:3000','http://127.0.0.1:3003']);
if(!allowedOrigins.has(values.base))throw Error('Utiliser uniquement le Founder ou le banc QA local.');
if(values['staffing-writer']&&values.base!=='http://127.0.0.1:3003')throw Error('La recette Writer est réservée au banc synthétique.');

function parseMatrix(text){
 const table=[];
 let cells=[],cell='',quoted=false;
 for(let index=0;index<text.length;index++){
  const char=text[index];
  if(char==='"'){
   if(quoted&&text[index+1]==='"'){cell+='"';index++;}
   else quoted=!quoted;
  }else if(!quoted&&(char===','||char==='\n')){
   cells.push(cell);cell='';
   if(char==='\n'){table.push(cells);cells=[];}
  }else if(char!=='\r'||quoted)cell+=char;
 }
 if(cell||cells.length)table.push([...cells,cell]);
 const columns=table.shift();
 return table.filter(row=>row.length>1).map(row=>{
  if(row.length!==columns.length)throw Error('Ligne CSV de largeur inattendue.');
  return Object.fromEntries(columns.map((name,index)=>[name,row[index]]));
 });
}

const matrix=parseMatrix(readFileSync(new URL('../docs/p6one-v18/P6ONE_ALL_ROUTES_GOLDEN_ACCEPTANCE_MATRIX.csv',import.meta.url),'utf8').replace(/^\uFEFF/,''));
const routes=new Set(matrix.map(row=>row.ROUTE));
const unique=(values)=>new Set(values).size;
const forms=unique(matrix.flatMap(row=>JSON.parse(row.V10_3_FORMULAIRES||'[]').map(item=>item.FORM_ID)));
const actions=unique(matrix.flatMap(row=>JSON.parse(row.V10_3_SURFACES_ACTIONS||'[]')));
console.log(JSON.stringify({routes:routes.size,views:matrix.length,formCandidates:forms,actionCandidates:actions,matrixVerdicts:Object.fromEntries([...new Set(matrix.map(row=>row.VERDICT))].map(verdict=>[verdict,matrix.filter(row=>row.VERDICT===verdict).length]))}));
if(values['matrix-only'])process.exit(0);

const require=createRequire(import.meta.url);
let playwright;
try{playwright=require('playwright');}
catch(error){
 const bundled=process.env.P6ONE_PLAYWRIGHT_MODULE??(process.env.USERPROFILE&&join(process.env.USERPROFILE,'.cache','codex-runtimes','codex-primary-runtime','dependencies','node','node_modules','playwright'));
 if(!bundled)throw error;
 playwright=require(bundled);
}

function inspectComposition(){
 const main=document.querySelector('main')??document.body;
 const shell=main.querySelector('[data-p6-page-composition="structured"]');
 const slots=shell?[...shell.children].map(el=>el.getAttribute('data-p6-page-slot')).filter(Boolean):[];
 const order=['navigation','header','form','kpis','scope','selector','content'];
 const header=(shell??main).querySelector('[data-p6-page-header]');
 const headerSlots=[...(header?.querySelectorAll('[data-p6-header-slot]')??[])].map(el=>el.getAttribute('data-p6-header-slot'));
 const actionSlots=['help','secondary','primary'];
 const primary=header?.querySelector('[data-p6-header-slot="primary"]');
 const scope=shell?.querySelector('[data-p6-page-slot="scope"]');
 const selector=shell?.querySelector('[data-p6-page-slot="selector"]');
 const chartGrids=[...main.querySelectorAll('.p6-analytics-grid')].filter(grid=>grid.getClientRects().length).map(grid=>{
  const style=getComputedStyle(grid),bounds=grid.getBoundingClientRect();
  const minCardWidth=31.875*parseFloat(getComputedStyle(document.documentElement).fontSize);
  const gap=parseFloat(style.columnGap)||0;
  const twoColumns=bounds.width>=2*minCardWidth+gap;
  const expected=twoColumns?(bounds.width-gap)/2:bounds.width;
  const cards=[...grid.children].filter(el=>el.getClientRects().length&&el.matches('[data-p6-chart-card], [data-p6-chart-width]'));
  return cards.map(card=>{
   const full=card.getAttribute('data-p6-chart-width')==='full';
   const width=card.getBoundingClientRect().width;
   return {width,expected:full?bounds.width:expected,full};
  });
 }).flat();
 const errors=[];
 const inOrder=(values,expected)=>values.every((value,index)=>expected.includes(value)&&(index===0||expected.indexOf(values[index-1])<expected.indexOf(value)));
 if(!shell)errors.push('SHELL_LEGACY_OR_ABSENT');
 if(!slots.includes('header')||!inOrder(slots,order))errors.push('SLOT_ORDER');
 if(!headerSlots.includes('help')||!inOrder(headerSlots,actionSlots))errors.push('HEADER_ACTION_ORDER');
 if(document.querySelectorAll('[data-p6-module-nav]').length>1)errors.push('DUPLICATE_MODULE_NAV');
 if(header?.querySelector('[data-p6-chart-card], [data-p6-chart-heading]'))errors.push('CHART_IN_PAGE_HEADER');
 if([...header?.querySelectorAll('button, a')??[]].some(el=>/^(copier|agrandir|exporter)\b/i.test((el.getAttribute('aria-label')??el.textContent??'').trim())))errors.push('VISUAL_ACTION_IN_PAGE_HEADER');
 if(scope?.querySelector('[data-p6-filter-panel] button[aria-expanded="true"]'))errors.push('SCOPE_OPEN_AFTER_LOAD');
 if(shell?.querySelector('[data-p6-page-workflow]')&&!selector?.querySelector('[data-p6-page-workflow]'))errors.push('BUSINESS_WORKFLOW_OUTSIDE_SELECTOR');
 if(chartGrids.some(card=>Math.abs(card.width-card.expected)>2))errors.push('CHART_WIDTH');
 const selectors=[...selector?.querySelectorAll('[data-p6-workflow-selector]')??[]].map(el=>el.querySelector('legend')?.textContent);
 if(new Set(selectors).size!==selectors.length)errors.push('DUPLICATE_WORKFLOW');
 if(shell&&shell.querySelector(':scope > [data-p6-page-slot="kpis"]')&&shell.querySelector('[data-p6-page-slot="header"] [data-p6-workflow-selector]'))errors.push('WORKFLOW_BEFORE_KPI');
 return {errors,slots,chartGrids,title:header?.querySelector('h1')?.textContent?.trim()??null,primary:!!primary?.querySelector('button, a'),width:document.documentElement.clientWidth,contentWidth:document.documentElement.scrollWidth};
}

async function checkStaffingOpenings(page,overview){
 for(const [label,view] of [["Nouveau besoin","needs"],["Nouvelle affectation","assignments"]]){
  await page.goto(overview.href,{waitUntil:"domcontentloaded"});
  const header=page.locator("[data-p6-page-header]");
  const create=header.getByRole("button",{name:label,exact:true});
  await create.click();
  const dialog=page.getByRole("dialog").filter({has:page.getByRole("button",{name:/Enregistrer/})});
  await dialog.waitFor({state:"visible"});
  assert.equal(await dialog.getByRole("button",{name:/Enregistrer/}).first().isEnabled(),false);
  await dialog.getByRole("button",{name:"Fermer",exact:true}).click();
  await dialog.waitFor({state:"hidden"});
  const selector=page.getByRole("combobox",{name:"Espace Staffing",exact:true});
  await page.reload({waitUntil:"domcontentloaded"});
  await selector.waitFor({state:"visible"});
  assert.equal(await selector.inputValue(),view);
  assert.equal(await dialog.isVisible(),false);
 }
 await page.goto(overview.href,{waitUntil:"domcontentloaded"});
 await page.locator("main h1").first().waitFor({state:"visible"});
}

const browser=await playwright.chromium.launch({channel:'chrome',headless:!values['wait-login']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 if(values['self-test']){
  await page.setContent('<main><div data-p6-page-composition="structured"><div data-p6-page-slot="header"><header data-p6-page-header><h1>Fixture</h1><span data-p6-header-slot="help"><button>Aide</button></span><span data-p6-header-slot="primary"><button>Nouveau</button></span></header></div><div data-p6-page-slot="kpis"></div><div data-p6-page-slot="selector"></div><div data-p6-page-slot="content"></div></div></main>');
  assert.deepEqual((await page.evaluate(inspectComposition)).errors,[]);
  await page.locator('[data-p6-header-slot="primary"]').evaluate(element=>element.parentElement.prepend(element));
  assert.ok((await page.evaluate(inspectComposition)).errors.includes('HEADER_ACTION_ORDER'));
  await page.locator('[data-p6-page-slot="selector"]').evaluate(element=>element.parentElement.prepend(element));
  assert.ok((await page.evaluate(inspectComposition)).errors.includes('SLOT_ORDER'));
  const css=readFileSync(new URL('../src/components/p6/p6.css',import.meta.url),'utf8');
  await page.setContent('<style>'+css+'</style><main><div class="p6-analytics-grid"><section data-p6-chart-card data-p6-chart-width="standard">Simple</section><section data-p6-chart-card data-p6-chart-width="full">Complexe</section></div></main>');
  for(const width of [390,768,1440]){
   await page.setViewportSize({width,height:900});
   const actual=await page.evaluate(inspectComposition);
   assert.equal(actual.errors.includes('CHART_WIDTH'),false);
   assert.equal(actual.chartGrids.length,2);
   const [standard,full]=actual.chartGrids;
   assert.equal(standard.width+2<full.width,width===1440);
  }
  console.log(JSON.stringify({browserProbe:'PASS',scope:'DOM positif et négatif, grille CSS réelle à 390 / 768 / 1440'}));
 }else{
  if(!values.org||!/^[\w-]+$/.test(values.org))throw Error('Indiquer --org avec le slug autorisé.');
  const bindings=values.bindings?JSON.parse(readFileSync(values.bindings,'utf8')):{};
  const targetRoutes=[...routes].filter(route=>!values.only||route.includes(values.only));
  const results=[];
  const pageFailures=[];
  page.on('pageerror',()=>pageFailures.push('CLIENT_RUNTIME_ERROR'));
  page.on('response',response=>{if(new URL(response.url()).origin===values.base&&response.status()>=500)pageFailures.push('LOCAL_SERVER_ERROR_'+response.status());});
  const sizes=[{width:390,height:844},{width:768,height:1024},{width:1440,height:900}];
  const blockedPath=/\/(?:login|select-organization|access-denied)(?:\/|$)/;
  const isBlocked=()=>new URL(page.url()).origin!==values.base||blockedPath.test(new URL(page.url()).pathname);
  for(const route of targetRoutes){
   const concrete=route.replaceAll('[orgId]',encodeURIComponent(values.org)).replace(/\[([^\]]+)\]/g,(marker,key)=>{
    const value=bindings[route]?.[key];
    return typeof value==='string'&&value.length?encodeURIComponent(value):marker;
   });
   if(concrete.includes('[')||!concrete.startsWith('/')||concrete.startsWith('//')){results.push({route,status:'BLOCKED',reason:'FIXTURE_ID_REQUIRED'});continue;}
   pageFailures.length=0;
   try{
    const url=new URL(concrete,values.base);
    let response=await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:30000});
    if(isBlocked()&&values['wait-login']&&results.every(result=>result.status==='BLOCKED')){
     console.log('Terminer la connexion dans la fenêtre Chrome ouverte.');
     await page.waitForURL(current=>current.origin===values.base&&!blockedPath.test(current.pathname),{timeout:180000});
     response=await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:30000});
    }
    if(isBlocked()){results.push({route,status:'BLOCKED',reason:'NORMAL_SESSION_REQUIRED'});continue;}
    if(response&&response.status()>=400){results.push({route,status:'FAIL',reason:'HTTP_'+response.status()});continue;}
    await page.locator('main h1').first().waitFor({state:'visible',timeout:25000});
    const baseline=await page.evaluate(inspectComposition);
    const destination=new URL(page.url()).pathname;
    const available=await page.locator('main').innerText();
    const state=/indisponible|non calculable|non renseigné/i.test(available)?'LIMITATION_VISIBLE'
     :/aucun(?:e)? (?:donnée|résultat)/i.test(available)?'EMPTY_VISIBLE':'UNCLASSIFIED';
    if(values.level==='smoke'){
     const issues=[...new Set(pageFailures)];
     results.push({route,destination,status:issues.length?'FAIL':'PARTIAL',smoke:issues.length?'FAIL':'PASS',golden:'NOT_RUN',e2e:'NOT_RUN',state,issues});
     continue;
    }
    if(values['staffing-writer']&&route.endsWith('/rh/charge'))await checkStaffingOpenings(page,url);
    const issues=new Set(baseline.errors);
    const expectedPrimary=bindings[route]?.expectedPrimary;
    if(expectedPrimary===true&&!baseline.primary)issues.add('PRIMARY_ACTION_MISSING');
    if(expectedPrimary===false&&baseline.primary)issues.add('UNEXPECTED_PRIMARY_ACTION');
    for(const theme of ['clair','sombre']){
     const toggle=page.getByRole('button',{name:theme==='clair'?'Activer le thème clair':'Activer le thème sombre',exact:true});
     if(await toggle.isVisible())await toggle.click();
     const opposite=page.getByRole('button',{name:theme==='clair'?'Activer le thème sombre':'Activer le thème clair',exact:true});
     if(!await opposite.isVisible())issues.add('THEME_NOT_VERIFIED');
     for(const viewport of sizes){
      await page.setViewportSize(viewport);
      const sample=await page.evaluate(inspectComposition);
      for(const issue of sample.errors)issues.add(issue);
      if(sample.contentWidth>sample.width+1)issues.add('OVERFLOW_'+viewport.width);
      if(values.captures){
       mkdirSync(values.captures,{recursive:true});
       await page.screenshot({path:join(values.captures,(concrete.replace(/[^\w-]+/g,'_')||'_home')+'_'+theme+'_'+viewport.width+'.png')});
      }
     }
    }
    const workflow=page.locator('[data-p6-page-slot="selector"] [data-p6-workflow-selector] select');
    let workflowVisits=0;
    if(await workflow.count()===1&&await workflow.isEnabled()){
     const original=await workflow.inputValue();
     const choices=await workflow.locator("option:not(:disabled)").evaluateAll(items=>items.map(item=>item.value));
     for(const choice of choices.filter(choice=>choice&&choice!==original)){
      await workflow.selectOption(choice);
      await page.waitForFunction(expected=>document.querySelector('[data-p6-page-slot="selector"] [data-p6-workflow-selector] select')?.value===expected,choice);
      workflowVisits++;
      if(await page.getByRole("dialog",{name:/Build Error|Runtime Error/i}).isVisible())issues.add("WORKFLOW_OVERLAY");
     }
     if(original)await workflow.selectOption(original);
    }
    await page.reload({waitUntil:'domcontentloaded',timeout:30000});
    await page.locator('main h1').first().waitFor({state:'visible',timeout:25000});
    if(await page.getByRole('dialog',{name:/Build Error|Runtime Error/i}).isVisible())issues.add('NEXT_ERROR_OVERLAY');
    if((await page.evaluate(inspectComposition)).title!==baseline.title)issues.add('RELOAD_TITLE_CHANGED');
    for(const issue of pageFailures)issues.add(issue);
    results.push({route,destination,status:issues.size?'FAIL':'PARTIAL',smoke:pageFailures.length?'FAIL':'PASS',golden:issues.size?'FAIL':'PASS_SCOPED',e2e:'NOT_RUN',state,issues:[...issues],workflowVisits,coverage:'shell, tailles, thèmes et F5 ; métier par scénario'});
   }catch(error){const accessPath=blockedPath.test(new URL(page.url()).pathname);results.push({route,status:accessPath?'BLOCKED':'FAIL',reason:accessPath?'NORMAL_SESSION_REQUIRED':error.name});}
  }
  console.log(JSON.stringify({results},null,2));
  if(results.some(result=>result.status==='FAIL'||result.status==='BLOCKED'))process.exitCode=1;
 }
}finally{await browser.close();}

