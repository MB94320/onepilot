import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=(file:string)=>readFileSync(new URL(`../../${file}`,import.meta.url),'utf8');
test('process flow is clearly a definition, compact documents use Golden overflow and no invented execution',()=>{
 const s=read('src/components/p6/P6ProcessFlow.tsx');assert.match(s,/pas l’état d’exécution/);assert.match(s,/P6OverflowList/);assert.match(s,/layoutProcess\(process\)/);assert.match(s,/markerEnd=/);assert.match(s,/P6Drawer/);assert.match(s,/e.key==='Enter'/);assert.match(s,/Exporter SVG/);assert.doesNotMatch(s,/fetch\(|mutate\(/);
});
test('workspace help folded by default; Founder catalogue demonstrates processes without dead import controls',()=>{
 const workspace=read('src/components/p6/P6BusinessWorkspace.tsx');
 const processAccordion=workspace.match(/<P6Accordion\b[^>]*\btitle=["']Comprendre le processus métier["'][^>]*>/);
 assert.ok(processAccordion,'Le processus métier utilise l’accordéon Golden.');
 assert.doesNotMatch(processAccordion[0],/\s(?:defaultOpen|open)\b/);
 const primitives=read('src/components/p6/P6Primitives.tsx');
 assert.match(primitives,/function P6Accordion\(\{[^}]*\bdefaultOpen\s*=\s*false\b/);
 assert.match(primitives,/<details\s+data-p6-accordion\s+open=\{open\s*\?\?\s*defaultOpen\}/);
 const h=read('src/components/p6/P6GoldenHarness.tsx');assert.match(h,/ImportTemplateRegistry/);assert.match(h,/P6ProcessFlow/);assert.match(h,/ne propose pas d’import/);assert.doesNotMatch(h,/>Importer<|>Générer le document</);
});
test('process centre and documentary procedures expose separate canonical contextual help',()=>{
 const centre=read('src/components/p6/P6ProcessCenter.tsx');
 assert.match(centre,/\bhelpAction=\{<PageHelp\b[^>]*\bcontent=\{processCenterHelp\}/);
 assert.match(centre,/<DocumentToolsPage\b[^>]*\bmode=["']processes["']/);
 const catalogue=read('src/components/platform/DocumentToolsPage.tsx');
 assert.match(catalogue,/\bhelpAction=\{<PageHelp\b[^>]*\bcontent=\{mode\s*===\s*"automations"\s*\?\s*assistantHelp\s*:\s*catalogueHelp\(mode\)\}/);
 assert.match(catalogue,/const assistantHelp: PageHelpContent[\s\S]*?Question de travail[\s\S]*?Consulter le dossier/);
});
test('the Assistant registry and GED use matching chart, export and alert measures',()=>{
 const catalogue=read('src/components/platform/DocumentToolsPage.tsx');
 assert.match(catalogue,/const catalogueCoverageLabel = config\.agents \? "Assistants actifs" : "Fichiers référencés"/);
 assert.match(catalogue,/filteredRows\.filter\(inCatalogueCoverage\)/);
 assert.match(catalogue,/if \(inCatalogueCoverage\(row\)\) current\.available \+= 1/);
 assert.match(catalogue,/key:"available",label:catalogueCoverageLabel/);
 assert.match(catalogue,/dataKey="available" name=\{catalogueCoverageLabel\}/);
 assert.match(catalogue,/config\.agents \? <>[\s\S]*?title="Erreurs déclarées" counter=\{agentErrors\}[\s\S]*?<\/> : <>[\s\S]*?title="Fichiers manquants"/);
 assert.doesNotMatch(catalogue,/config\.agents \? 0 : filteredRows/);
});
