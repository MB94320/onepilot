import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

type ShellModule = typeof import("../../src/lib/p6-ui/shellCopy.ts");

const fallback = createRequire(import.meta.url);
const shellSource = ts.transpileModule(
  readFileSync(new URL("../../src/lib/p6-ui/shellCopy.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;
const shellExports: Record<string, unknown> = {};
new Function("require", "exports", shellSource)(
  (name: string) => name.includes("p6SelectorLanguage")
    ? { useP6SelectorLanguage: () => "FR" }
    : fallback(name),
  shellExports,
);

const {
  APP_NAV_ROUTES,
  SHELL_LOCAL_ROUTE_KEYS,
  SHELL_MODULE_KEYS,
  getResourcePrimaryLabel,
  getResourceSecondaryLabel,
  getShellCopy,
  getShellModuleLabel,
  getShellRouteLabel,
  getShellRecentRouteLabel,
  resolveShellLanguage,
} = shellExports as unknown as ShellModule;

const source = (path: string) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("global shell copy covers the same modules in French and English", () => {
  const fr = getShellCopy("FR");
  const en = getShellCopy("EN");

  assert.deepEqual(Object.keys(fr.modules), [...SHELL_MODULE_KEYS]);
  assert.deepEqual(Object.keys(en.modules), [...SHELL_MODULE_KEYS]);
  for (const key of SHELL_MODULE_KEYS) {
    assert.ok(fr.modules[key].length > 0, `FR module ${key}`);
    assert.ok(en.modules[key].length > 0, `EN module ${key}`);
  }
  assert.equal(fr.modules.ai, "P6ONE AI");
  assert.equal(en.modules.ai, "P6ONE AI");
  assert.equal(en.modules.commerce, "Sales");
  assert.equal(en.modules.pilotage, "Management");
});

test("local navigation labels change language without changing route values", () => {
  const fr = getShellCopy("FR");
  const en = getShellCopy("EN");

  assert.deepEqual(Object.keys(fr.localNavigation.routeLabels), [...SHELL_LOCAL_ROUTE_KEYS]);
  assert.deepEqual(Object.keys(en.localNavigation.routeLabels), [...SHELL_LOCAL_ROUTE_KEYS]);
  assert.equal(getShellRouteLabel(fr, "/avant-vente", "fallback"), "Offres & devis");
  assert.equal(getShellRouteLabel(en, "/avant-vente", "fallback"), "Offers & quotes");
  assert.equal(getShellRouteLabel(en, "/documents/modeles", "fallback"), "Templates");
  assert.equal(getShellRouteLabel(en, "/documents/bibliotheque", "fallback"), "Library & PDF");
  assert.equal(getShellRouteLabel(en, "/not-registered", "fallback"), "fallback");
  assert.equal(getShellModuleLabel(en, "unknown", "fallback"), "fallback");
});

test("resource workspace primary and secondary labels are fully localized", () => {
  const fr = getShellCopy("FR");
  const en = getShellCopy("EN");

  assert.equal(getResourcePrimaryLabel(fr, "/rh/onboarding", "fallback"), "Parcours RH");
  assert.equal(getResourcePrimaryLabel(en, "/rh/onboarding", "fallback"), "HR journey");
  assert.equal(getResourceSecondaryLabel(fr, "/rh/architecture", "fallback"), "Référentiels & organisation");
  assert.equal(getResourceSecondaryLabel(en, "/rh/architecture", "fallback"), "References & organization");
});

test("unsupported shell locales retain the French product default", () => {
  assert.equal(resolveShellLanguage("ES"), "FR");
  assert.equal(getShellCopy("ES").language, "FR");
  assert.equal(getShellCopy("ES").sidebar.help, "Aide");
});

test("legacy AppNav routes are invariant while their labels are localized", () => {
  assert.deepEqual(APP_NAV_ROUTES, [
    "/",
    "/dashboard",
    "/projects",
    "/tasks",
    "/access-denied",
  ]);
  assert.equal(getShellCopy("FR").appNav.routeLabels["/tasks"], "Tâches");
  assert.equal(getShellCopy("EN").appNav.routeLabels["/tasks"], "Tasks");
});

test("tenant switcher status, labels and access failure are localized", () => {
  const fr = getShellCopy("FR").tenantSwitcher;
  const en = getShellCopy("EN").tenantSwitcher;

  assert.equal(fr.platformView, "Vue plateforme");
  assert.equal(en.platformView, "Platform view");
  assert.equal(en.activeOrganization, "Active organization");
  assert.equal(en.chooseOrganization, "Choose an organization");
  assert.equal(en.contextUnavailable, "Context unavailable");
  assert.equal(en.inaccessibleOrganization, "This organization is not accessible.");
});

test("the Founder home shares shell locale and keeps the guarded organization projection", () => {
  const page = source("src/app/platform/page.tsx");
  const home = source("src/components/platform/PlatformHome.tsx");
  const fr = getShellCopy("FR").platformHome;
  const en = getShellCopy("EN").platformHome;

  assert.deepEqual(Object.keys(fr), Object.keys(en));
  for (const key of Object.keys(fr) as (keyof typeof fr)[]) {
    assert.ok(fr[key].length > 0 && en[key].length > 0);
    assert.notEqual(fr[key], en[key]);
  }
  assert.match(home, /getShellCopy\(useShellLanguage\(\)\)/);
  assert.match(home, /tenantId=\{tenant.id\}/);
  assert.match(page, /if \(!context.isFounder\) redirect/);
  assert.match(page, /context.tenants.map\(\(\{ id, name \}\) => \(\{ id, name \}\)\)/);
});

test("shell consumers keep their existing authorization and routing guards", () => {
  const sidebar = source("src/components/layout/Sidebar.tsx");
  const topbar = source("src/components/layout/Topbar.tsx");
  const localNavigation = source("src/components/layout/BusinessLocalNav.tsx");
  const appNavigation = source("src/components/layout/AppNav.tsx");
  const tenantContext = source("src/components/p6/P6TenantContext.tsx");

  for (const text of [sidebar, topbar, localNavigation, appNavigation]) {
    assert.match(text, /useShellLanguage/);
    assert.match(text, /getShellCopy/);
  }
  assert.match(sidebar, /visibleBusinessNavigation\(context\.allowedModules,!simulation\?\.active&&context\.canAccessPilotageRegistry,simulation\?\.active\?null:context\.scopedProjectNavigation\)/);
  assert.match(sidebar, /adminNavigationTarget\(\{reference:orgId,canAdmin:context\.canAdmin,founder:context\.isFounder,[^\n]+inSimulation:simulation\?\.active\}/);
  assert.match(sidebar, /navigationSectionsForPersona/);
  assert.match(topbar, /navigationModules\(tenantContext\.allowedModules,scoped\)/);
  assert.match(topbar, /adminNavigationTarget\(\{ reference: orgId, canAdmin: tenantContext\.canAdmin, founder: tenantContext\.isFounder, inSimulation: props\.inRoleSimulation,/);
  assert.equal(topbar.match(/getShellRouteLabel\(shellCopy, chapter\.href,/g)?.length, 2);
  assert.match(localNavigation, /ctx\.allowedModules\.includes/);
  assert.match(localNavigation, /links\.some/);
  assert.match(localNavigation, /router\.push/);
  assert.match(appNavigation, /APP_NAV_ROUTES\.map/);
  assert.match(tenantContext, /useShellLanguage/);
  assert.match(tenantContext, /copy\.tenantSwitcher/);
  assert.match(tenantContext, /contextDestination\(tenants, data\?\.isFounder === true, id\)/);
  assert.match(tenantContext, /clearContextCache\(cache\)/);
  assert.match(tenantContext, /router\.push\(destination\)/);
});

test('authorized navigation search uses the same localized combobox in the compact and wide shell',()=>{
 const topbar=source('src/components/layout/Topbar.tsx');
 assert.equal(getShellCopy('FR').topbar.searchResults,'Pages autorisées trouvées');
 assert.equal(getShellCopy('EN').topbar.searchResults,'Matching authorized pages');
 assert.match(topbar,/ref=\{searchTrigger\}[\s\S]*?aria-expanded=\{compactSearchOpen\}[\s\S]*?aria-controls=\{searchPanelId\}/);
 assert.match(topbar,/id=\{searchPanelId\}/);
 assert.equal((topbar.match(/ref=\{searchInput\}/g)??[]).length,1);
 assert.match(topbar,/role="combobox" aria-autocomplete="list" aria-expanded=\{searchVisible\}/);
 assert.match(topbar,/aria-activedescendant=\{activeSearchIndex>=0\?searchOptionId\(activeSearchIndex\):undefined\}/);
 assert.match(topbar,/id=\{searchOptionId\(index\)\} role="option" aria-selected=\{activeSearchIndex===index\} tabIndex=\{-1\}/);
 assert.match(topbar,/event\.key==='Escape'&&\(searchVisible\|\|compactSearchOpen\)[\s\S]*?closeSearch\(\)/);
 assert.match(topbar,/function closeSearch[\s\S]*?searchTrigger\.current\.focus\(\);[\s\S]*?setCompactSearchOpen\(false\);/);
 assert.match(topbar,/const normalizedSearch = normalizeSearch\(searchValue\)/);
});

test('search shortcut exposes the compact field and preserves desktop focus without capturing platform shortcuts',()=>{
 const topbar=source('src/components/layout/Topbar.tsx');
 const script=topbar.match(/const shortcut=\(event:KeyboardEvent\)=>\{([\s\S]+?)\n    \};/)?.[1];
 assert.ok(script);
 const run=new Function('event','orgId','searchInput','searchTrigger','setSearchOpen','setCompactSearchOpen','requestAnimationFrame',script);
 const calls:string[]=[];
 const target=(visible:boolean)=>({getClientRects:()=>visible?[{}]:[],focus:()=>calls.push('focus')});
 const press=(orgId:string,inputVisible:boolean,triggerVisible:boolean)=>{
  run({key:'k',ctrlKey:true,preventDefault:()=>calls.push('prevent')},orgId,{current:target(inputVisible)},{current:target(triggerVisible)},
   ()=>calls.push('wide'),()=>calls.push('compact'),(callback:()=>void)=>callback());
 };
 press('nexa',true,false);
 press('nexa',false,true);
 press('',false,true);
 press('nexa',false,false);
 assert.deepEqual(calls,['prevent','focus','wide','prevent','compact','focus']);
});

test('search key events select only an open permitted result and cycle from the current option',()=>{
 const topbar=source('src/components/layout/Topbar.tsx').replace(/\r\n/g,'\n');
 const start=topbar.indexOf('onKeyDown={event=>{\n                if(event.nativeEvent.isComposing)return;');
 assert.ok(start>=0);
 const end=topbar.indexOf('\n              }}',start);
 const script=topbar.slice(start+'onKeyDown={event=>{'.length,end);
 const items=[{id:'a'},{id:'b'},{id:'c'}];
 const events:string[]=[];
 const press=(key:string,activeSearchIndex:number,searchVisible:boolean,searchResults=items,isComposing=false)=>{
  const run=new Function('event','activeSearchIndex','searchVisible','searchResults','setSearchOpen','setActiveSearchResult','selectSearchResult',script);
  run({key,nativeEvent:{isComposing},preventDefault:()=>events.push('prevent')},activeSearchIndex,searchVisible,searchResults,
    (value:boolean)=>events.push('open:'+value),(id:string)=>events.push('option:'+id),(result:{id:string})=>events.push('selected:'+result.id));
 };
 press('ArrowDown',-1,true);
 press('ArrowDown',0,true);
 press('ArrowUp',-1,true);
 press('Enter',1,true);
 press('Enter',1,false);
 press('Enter',-1,true,[]);
 press('Enter',0,true,items,true);
 assert.deepEqual(events,['prevent','open:true','option:a','prevent','open:true','option:b','prevent','open:true','option:c','prevent','selected:b']);
});

test("actual visit destinations use current-locale labels without retaining recorded page text",()=>{
 const fr=getShellCopy("FR"),en=getShellCopy("EN");
 assert.equal(getShellRecentRouteLabel(fr,"/commandes","Commerce"),"Commandes & contrats");
 assert.equal(getShellRecentRouteLabel(en,"/commandes/history","Sales"),"Orders & contracts");
 assert.equal(getShellRecentRouteLabel(fr,"/documents/bibliotheque","Documents"),"Bibliothèque & PDF");
 assert.equal(getShellRecentRouteLabel(en,"/documents/bibliotheque","Documents"),"Library & PDF");
 assert.equal(getShellRecentRouteLabel(en,"/projects/unknown","Projects"),"Portfolio");
 const history=source("src/components/p6/P6NavigationHistory.tsx");
 assert.match(history,/const language = useShellLanguage\(\);\s+const copy = getShellCopy\(language\)/);
 assert.match(history,/const visit = \{ href, visitedAt:/);
 assert.match(history,/recentBusinessRoute\(path,search,tenant\.allowedModules/);
 assert.doesNotMatch(history,/querySelector|item\.label/);
});
