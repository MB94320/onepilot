import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const read=(path:string)=>readFileSync(path,'utf8');

test('V2 stylesheet reset cannot override canonical button typography or dark panels',()=>{
  const css=read('src/app/globals.css');
  assert.match(css,/@layer base\s*\{[\s\S]*font: inherit/);
  assert.doesNotMatch(css,/\.dark main \.bg-white/);
});
test('V2 chart metadata formats axes and tooltips without changing numeric datasets',()=>{
  const source=read('src/components/p6/P6ChartFormatting.tsx');
  for(const name of ['formatP6Currency','formatP6Number','formatP6Percent'])assert.ok(source.includes(name));
  assert.match(source,/props\.tickFormatter\?\?/);
  assert.match(source,/props\.formatter\?\?/);
  assert.match(read('src/components/p6/P6ChartCard.tsx'),/P6ChartUnitContext\.Provider/);
});
test('V2 confirmed map click opens the country directly and never spreads national totals to regions',()=>{
  const source=read('src/components/p6/P6WorldChoropleth.tsx');
  assert.match(source,/setScope\(\{ level: "country", continent: country.continent, alpha3: country.alpha3 \}\)/);
  assert.doesNotMatch(source,/passer de Monde à Continent puis Pays/);
  assert.match(source,/fill=\{fill\(region.measure\)\}/);
  assert.ok(read('src/lib/p6-ui/geographyCopy.ts').includes('Aucun total national n’est attribué aux régions'));
});

test('V2 shared surfaces replace module-level card and toolbar framing',()=>{
  const golden=read('src/components/golden/GoldenPage.tsx');
  assert.match(golden,/goldenPanelClassName/);
  assert.match(golden,/goldenExcelButtonClassName = `\$\{goldenButtonClassName\} border border-emerald-200/);
  assert.match(golden,/goldenPdfButtonClassName = goldenSecondaryButtonClassName/);
  for(const file of ['P6Primitives','P6ChartCard','P6DataTable','P6Kanban'])assert.match(read(`src/components/p6/${file}.tsx`),/goldenPanelClassName/);
});
test('V2 collapsible filters retain mounted form controls and accessible expanded state',()=>{
  const golden=read('src/components/golden/GoldenPage.tsx');
  assert.match(golden,/responsiveInline = false, defaultOpen = false/);
  assert.match(golden,/useState\(defaultOpen\)/);
  assert.match(golden,/hidden=\{!responsiveInline&&!open\}/);
  assert.match(golden,/responsiveInline\?' xl:border-0 xl:p-0'\+\(!open\?' hidden xl:block':''\):''/);
  assert.match(golden,/aria-expanded=\{open\}/);
  assert.match(read('src/components/p6/P6ScopeFilterPanel.tsx'),/GoldenFilterPanel/);
  assert.match(read('src/components/p6/P6TableToolbar.tsx'),/GoldenFilterPanel embedded/);
});
test('V2 dataset navigation delegates to one keyboard-aware view switcher',()=>{
  assert.match(read('src/components/golden/GoldenPage.tsx'),/<P6ViewSwitcher/);
  const view=read('src/components/p6/P6ViewSwitcher.tsx');
  for(const key of ['ArrowLeft','ArrowRight','Home','End'])assert.ok(view.includes(key));
  assert.match(view,/aria-pressed=/);
  assert.match(view,/buttons\[next\]\?\.focus/);
});
test('V2 Home is an operational read-only composition, not the executive dashboard',()=>{
  const page=read('src/app/[orgId]/(protected)/dashboard/page.tsx');
  assert.match(page,/P6HomeWorkspace/);assert.doesNotMatch(page,/PilotageModulePage/);
  const home=read('src/components/p6/P6HomeWorkspace.tsx');
  for(const section of ['now','resume','spaces','shortcuts','upcoming','alerts','history','milestones','meetings'])assert.ok(home.includes(`copy.sections.${section}`));
  assert.match(home,/review\.canApprove/);assert.match(home,/allowedModules\.includes/);
  assert.match(read('src/components/p6/P6HomeCopy.ts'),/Aucune absence de tâche n’en est déduite/);
  assert.doesNotMatch(home,/method:\s*["'](?:POST|PUT|PATCH|DELETE)|PilotageModulePage|CA pondéré|marge consolidée/);
});
test('V2 recent activity stores actual route visits scoped to both user and tenant',()=>{
  const history=read('src/components/p6/P6NavigationHistory.tsx');
  assert.match(history,/p6-recent-routes:\$\{user\.id\}:\$\{active\.id\}/);
  assert.match(history,/href: path/);assert.match(history,/allowedModules\.includes/);
  assert.match(history,/useSyncExternalStore/);
});
test('V2 project editors use the shared async confirmation without missing module aliases',()=>{
  for(const name of ['ProjectEntityForm','ProjectManagementPage','ProjectSkillRequirementsForm','ProjectTaskEditDrawer']){
    const source=read(`src/components/projects/${name}.tsx`);
    assert.match(source,/useP6CanonicalDirtyGuard/);
    assert.match(source,/from ["']@\/components\/p6\/useP6DirtyGuard["']/);
    assert.match(source,/\{confirmation\}/);
  }
});
