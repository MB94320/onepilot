import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=(file:string)=>readFileSync(new URL(`../../${file}`,import.meta.url),'utf8');
test('process flow is clearly a definition, compact documents use Golden overflow and no invented execution',()=>{
 const s=read('src/components/p6/P6ProcessFlow.tsx');assert.match(s,/pas l’état d’exécution/);assert.match(s,/P6OverflowList/);assert.match(s,/layoutProcess\(process\)/);assert.match(s,/markerEnd=/);assert.match(s,/P6Drawer/);assert.match(s,/e.key==='Enter'/);assert.match(s,/Exporter SVG/);assert.doesNotMatch(s,/fetch\(|mutate\(/);
});
test('workspace help folded by default; Founder catalogue demonstrates processes without dead import controls',()=>{
 const workspace=read('src/components/p6/P6BusinessWorkspace.tsx');
 const processAccordion=workspace.match(/<P6Accordion\b[^>]*\btitle=\{text\('Comprendre le processus métier','Understand the business process'\)\}[^>]*>/);
 assert.ok(processAccordion,'Le processus métier utilise l’accordéon Golden.');
 assert.doesNotMatch(processAccordion[0],/\s(?:defaultOpen|open)\b/);
 const primitives=read('src/components/p6/P6Primitives.tsx');
 assert.match(primitives,/function P6Accordion\(\{[^}]*\bdefaultOpen\s*=\s*false\b/);
 assert.match(primitives,/<details\s+id=\{id\}\s+data-p6-accordion\s+open=\{open\s*\?\?\s*defaultOpen\}/);
 const h=read('src/components/p6/P6GoldenHarness.tsx');assert.match(h,/ImportTemplateRegistry/);assert.match(h,/P6ProcessFlow/);assert.match(h,/ne propose pas d’import/);assert.doesNotMatch(h,/>Importer<|>Générer le document</);
});
test('process centre and documentary procedures expose separate canonical contextual help',()=>{
 const centre=read('src/components/p6/P6ProcessCenter.tsx');
 assert.match(centre,/\bhelpAction=\{<PageHelp\b[^>]*\bcontent=\{processCenterHelp\}/);
 assert.match(centre,/<DocumentToolsPage\b[^>]*\bmode=["']processes["']/);
 const catalogue=read('src/components/platform/DocumentToolsPage.tsx');
 assert.match(catalogue,/const config=\{\.\.\.modeBehavior\[mode\],\.\.\.copy\.modes\[mode\]\}/);
 assert.match(catalogue,/\bhelpAction=\{<PageHelp\b[^>]*\bcontent=\{config\.help\}/);
 const copy=read('src/components/platform/documentToolsCopy.ts');
 assert.match(copy,/const help = mode === "automations"\s*\? seed\.assistantHelp\s*:\s*\{ \.\.\.seed\.catalogueHelp, \.\.\.current\.help \}/);
 assert.match(copy,/processes: \{[\s\S]*?help: \{[\s\S]*?preuves à réunir avant un contrôle/);
 assert.match(copy,/assistantHelp: \{[\s\S]*?P6ONE Pulse prépare le contexte et ouvre les sources autorisées/);
});
test('the Assistant registry and GED use matching chart, export and alert measures',()=>{
 const catalogue=read('src/components/platform/DocumentToolsPage.tsx');
 assert.match(catalogue,/const catalogueCoverageLabel = config\.agents \? copy\.kpis\.assistants\.active : copy\.kpis\.documents\.files/);
 assert.match(catalogue,/filteredRows\.filter\(inCatalogueCoverage\)/);
 assert.match(catalogue,/if \(inCatalogueCoverage\(row\)\) current\.available \+= 1/);
 assert.match(catalogue,/<DataExportMenu data=\{filteredRows\} columns=\{exportColumns\}/);
 assert.match(catalogue,/exportConfig=\{\{type:"bar",data:analysisData,nameKey:"name",series:\[\{key:"total"[\s\S]*?\{key:"available",label:config\.agents\?copy\.analysis\.assistantsCoverageSeries:copy\.analysis\.documentsCoverageSeries/);
 assert.match(catalogue,/dataKey="available" name=\{catalogueCoverageLabel\}/);
 assert.match(catalogue,/config\.agents \? <>[\s\S]*?title=\{copy\.alerts\.assistants\.inactive\} counter=\{filteredRows\.length-catalogueCoverage\}[\s\S]*?title=\{copy\.alerts\.assistants\.errors\} counter=\{agentErrors\}[\s\S]*?<\/> : <>[\s\S]*?title=\{copy\.alerts\.documents\.missingFiles\} counter=\{filteredRows\.length-catalogueCoverage\}/);
 assert.doesNotMatch(catalogue,/config\.agents \? 0 : filteredRows/);
});
