import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const read = (file: string) => readFileSync(file, 'utf8');

test('shared contextual help uses the canonical drawer and collapsed chapters', () => {
  const page = read('src/components/golden/GoldenPage.tsx');
  assert.match(page, /icon\?: LucideIcon/);
  assert.match(page, /\{Icon && <span/);
  const help = read('src/components/ui/PageHelp.tsx');
  assert.match(help, /<P6HeaderHelp title=\{title\}/);
  assert.match(help, /<nav aria-label=\{labels.contentsLabel\}/);
  assert.match(help, /details.open = true/);
  assert.match(help, /querySelector\("summary"\)\?\.focus/);
  assert.match(help, /<P6Accordion key=\{key\} id=\{id\+"-"\+key\} title=\{title\}/);
  assert.match(help, /tenant.allowedModules.includes\(moduleKey\)/);
  assert.doesNotMatch(help, /<P6Accordion[^>]*\b(?:open|defaultOpen)\b/);
  const tutorial = read('src/components/ui/PageTutorial.tsx');
  assert.match(tutorial, /<PageHelp title=\{title\} content=\{content\}/);
  assert.doesNotMatch(tutorial, /P6Drawer|<details/);
  assert.match(read('src/components/p6/P6Primitives.tsx'), /function P6Accordion\(\{[^}]*\bdefaultOpen\s*=\s*false\b/);
  assert.doesNotMatch(help, /font-(?:bold|black|extrabold)|bg-gradient/);
});

test('Home keeps its layout and uses only official welcome artwork and semantic subtle headers', () => {
  const home = read('src/components/p6/P6HomeWorkspace.tsx');
  assert.match(home, /BrandWelcomeAccent/);
  assert.match(home, /title=\{copy\.sections\.history\.title\} headerTone="neutral"/);
  assert.match(home, /title=\{copy\.sections\.resume\.title\} headerTone="primary"/);
  assert.match(home, /item.tone === "critical"/);
  const brand = read('src/components/branding/BrandWelcomeAccent.tsx');
  assert.match(brand, /\/brand\/p6one-saas\/wallpaper-light.png/);
  assert.match(brand, /\/brand\/p6one-saas\/wallpaper-dark.png/);
  assert.match(brand, /aria-hidden="true"/);
});

test('AVV Delivery delegates to the frozen shared geometry and keeps truthful score thresholds', () => {
  const arrow = read('src/components/quality/AuditComplianceBoard.tsx');
  assert.match(arrow, /goldenPanelHeaderClassName/);
  assert.match(arrow, /<AuditSegmentedProcess/);
  const process=read('src/components/quality/AuditSegmentedProcess.tsx');
  assert.match(process,/auditArrowGeometry\(Object.keys\(assessments \?\? scores\)\)/);
  assert.match(process,/score >= 80 \? 'conform' : score >= 65 \? 'partial' : 'nonconform'/);
  assert.match(process,/p6DiagramTones/);
  assert.match(process,/viewBox=\{auditArrowViewBox\}/);
  const reference=JSON.parse(read('tests/business-completion/fixtures/audit-arrow-reference.json'));
  assert.deepEqual(reference.map((segment:{key:string})=>segment.key),['AVV-OPP','AVV-CTR','AVV-REP','AVV-PRO',...'ABCDEFGHIJKLMNOPQR']);
});

test('strict typography reserves weight 700 for the approved record title role', () => {
  const registry = read('src/lib/p6-ui/typography.ts');
  assert.match(registry, /cardTitle: "text-sm font-bold /);
  assert.doesNotMatch(registry.replace(/cardTitle: "[^"]*"/, ''), /font-(?:bold|extrabold|black)/);
  for (const role of ['pageTitle', 'sectionTitle', 'cardTitle', 'body', 'metadata', 'label', 'control', 'kpiValue', 'data']) assert.ok(registry.includes(role));
  assert.match(read('src/components/golden/GoldenPage.tsx'), /p6Typography\.pageTitle/);
  assert.match(read('src/components/p6/P6TableToolbar.tsx'), /p6Typography\.sectionTitle/);
});
test('strict shared styles need neither important nor module-specific table overrides', () => {
  for (const file of ['src/app/globals.css', 'src/components/golden/golden.css', 'src/components/p6/p6.css']) assert.doesNotMatch(read(file), /!important/);
  const table = read('src/components/golden/golden.css');
  assert.match(table, /tbody td \{ font-weight: 400;/);
  assert.doesNotMatch(table, /admin[^\n]*\.golden-table|project-module[^\n]*\.golden-table/);
});
test('strict exporter is single-sourced compact green', () => {
  const golden = read('src/components/golden/GoldenPage.tsx');
  assert.match(golden, /goldenExcelButtonClassName = `\$\{goldenButtonClassName\} border border-emerald-200/);
  assert.match(read('src/components/ui/DataExportMenu.tsx'), /goldenExcelButtonClassName/);
});
test('strict Home uses genuine project milestones in the authorized project set', () => {
  const home = read('src/components/p6/P6HomeWorkspace.tsx');
  assert.match(home, /loadGoldenProjects\(orgId\)/);
  assert.match(home, /visibleProjectIds\.has\(row\.project_id\)/);
  assert.match(home, /row\.forecast_date \|\| row\.planned_date/);
  assert.match(home, /row\.due\?\.startsWith\(month\)/);
  assert.match(home, /copy\.sections\.meetings\.unavailable/);
  assert.match(home, /buildGoldenAlerts\(visibleProjectIds/);
  assert.match(home, /projects\.isError \|\| projectSignals\.isError/);
  assert.match(home, /\]\s*\.slice\(0, 4\)/);
  assert.doesNotMatch(home, /method:\s*['"](?:POST|PUT|PATCH|DELETE)/);
});
test('strict Home preserves asymmetric columns and official branding', () => {
  const home = read('src/components/p6/P6HomeWorkspace.tsx');
  assert.match(home, /BrandWelcomeAccent/);
  assert.match(read('src/components/branding/BrandWelcomeAccent.tsx'), /BrandMark/);
  assert.match(home, /P6WorkspaceColumns primary=/);
  assert.match(read('src/components/p6/P6Primitives.tsx'), /lg:grid-cols-\[minmax\(0,2fr\)_minmax\(0,1fr\)\]/);
});
test('Project PDF action is confined to the populated portfolio scope and its export permission', () => {
  const management=read('src/components/projects/ProjectManagementPage.tsx');
  assert.equal(management.match(/<OnepilotPdfButton\b/g)?.length,1);
  assert.match(management,/const portfolioPdf = mode === "portfolio" && tab === "pilotage" && pdfScopes.main\?\.table.rows.length/);
  assert.match(management,/portfolioPdf && <OnepilotPdfButton disabled=\{!canExport\}[^>]+config=\{portfolioPdf\}/);
  assert.doesNotMatch(read('src/components/projects/ProjectDetailPage.tsx'), /<OnepilotPdfButton/);
  assert.doesNotMatch(read('src/components/golden/GoldenProjectPage.tsx'), /<OnepilotPdfButton/);
});
test('strict planning requires a task callback and prioritizes consultation when available', () => {
  const gantt=read('src/components/projects/ProjectGanttBoard.tsx');
  assert.match(gantt, /const openTask=onViewTask\?\?onEditTask/);
  assert.match(gantt, /view === "tasks" && openTask \? <P6Button/);
});

test('canonical table roles also apply in portaled editable grids', () => {
  const css = read('src/components/golden/golden.css');
  assert.match(css, /table\.golden-table thead, table\.golden-table thead th/);
  assert.match(css, /table\.golden-table tbody td, main table\.golden-table tbody td \{ font-weight: 400/);
  const grid = read('src/components/golden/GoldenSpecializedGrid.tsx');
  assert.match(grid, /var\(--p6-table-background\)/);
  assert.doesNotMatch(grid, /dark:bg-slate-900|shadow-sm/);
  assert.match(read('src/components/projects/ProjectSkillRequirementsForm.tsx'), /Charge \(h\)/);
});

test('WBS empty and timeline embedded surfaces do not create a legacy frame', () => {
  assert.match(read('src/components/projects/ProjectWbsBoard.tsx'), /<P6EmptyState title="Aucune tâche à décomposer\."/);
  assert.doesNotMatch(read('src/components/projects/ProjectTimelineBoard.tsx'), /goldenPanelClassName/);
});

test('project skill radar scope uses the shared retractable panel', () => {
  const detail = read('src/components/projects/ProjectDetailPage.tsx');
  assert.match(detail, /<GoldenFilterPanel\s+title="Périmètre du radar de compétences"/);
  assert.match(detail, /setSkillLevel\(""\); setSkillImportance\(""\)/);
});

test('historical access dates use the central display formatter without changing permission meaning', () => {
  const history = read('src/components/projects/ProjectAccessHistory.tsx');
  assert.match(history, /starts_at: formatP6Date\(grant.starts_at\)/);
  assert.match(history, /ends_at: grant.ends_at \? formatP6Date\(grant.ends_at\) : null/);
  assert.match(history, /pas une autorisation/);
});
test('mobile shell constrains tenant context without changing tenant switching', () => {
  const topbar = read('src/components/layout/Topbar.tsx');
  const tenant = read('src/components/p6/P6TenantContext.tsx');
  assert.match(topbar, /min-w-0 flex-1 sm:flex-initial/);
  assert.match(topbar, /hidden md:block/);
  assert.match(topbar, /ml-2 flex shrink-0 items-center gap-1 sm:ml-3 sm:gap-2/);
  assert.match(tenant, /h-9 min-w-0 max-w-full/);
  assert.match(tenant, /onChange=\{e => void context.switchTo\(e.target.value\)\}/);
});
test('read-only specialized matrices delegate toolbar and enlargement without adding form actions', () => {
  const grid = read('src/components/golden/GoldenSpecializedGrid.tsx');
  assert.match(grid, /if \(variant === "editable-grid"\) return grid/);
  assert.match(grid, /<P6TableToolbar title=\{label\}/);
  assert.match(grid, /<ProjectVisualActions targetRef=\{target\}/);
  assert.match(grid, /data-p6-table-body/);
  assert.doesNotMatch(grid, /Exporter PDF|onSave|mutate/);
  assert.match(read('src/components/projects/ProjectSpecializedUi.tsx'), /resultCount=\{projects.length\}/);
});
test('all project management views keep the shared header help action', () => {
  const page = read('src/components/projects/ProjectManagementPage.tsx');
  assert.match(page, /<PageHelp\s+title=\{page.title\}/);
  assert.doesNotMatch(page, /\) : mode === "portfolio" \? \(\s+<PageHelp/);
});
test('AVV Delivery preserves readable geometry through a keyboard scroll region on small screens', () => {
  const process = read('src/components/quality/AuditSegmentedProcess.tsx');
  assert.match(process, /role="region" aria-label=\{english\?'Reference arrow with horizontal scrolling on narrow screens':'Flèche de référence avec défilement horizontal sur écran étroit'\} tabIndex=\{0\}/);
  assert.match(process, /viewBox=\{auditArrowViewBox\}/);
  assert.match(read('src/lib/p6-ui/auditArrowGeometry.ts'),/auditArrowViewBox\s*=\s*'0 0 1500 500'/);
});
test('shared chart shell distinguishes an absent dataset and detail axes use theme tokens', () => {
  assert.match(read('src/components/p6/P6ChartCard.tsx'), /exportConfig.data.length === 0 && !renderEmptyContent \? <P6EmptyState/);
  assert.match(read('src/components/projects/ProjectDetailPage.tsx'), /P6ChartXAxis as XAxis/);
  assert.match(read('src/components/p6/P6ChartFormatting.tsx'), /<XAxis \{\.\.\.p6ChartAxis\}/);
});
test('strict Cockpit Project consumes the same dataset primitive as Admin and Commerce', () => {
  const cockpit = read('src/components/golden/GoldenProjectPage.tsx');
  assert.match(cockpit, /<P6DataTable label="Portefeuille opérationnel"/);
  assert.doesNotMatch(cockpit, /<GoldenTable|<GoldenControlRow|GoldenColumnFilter/);
});
test('timeline uses compact canonical cards, alternating chronological positions and a subtle end arrow', () => {
  const timeline=read('src/components/projects/ProjectTimelineBoard.tsx');
  assert.match(timeline,/density="compact"/);
  assert.match(timeline,/index%2===0/);
  assert.match(timeline,/width:280,height:228/);
  assert.match(timeline,/height:540/);
  assert.match(timeline,/<ChevronRight aria-hidden className="absolute right-/);
  assert.doesNotMatch(timeline,/P6PropertyGrid|height:820/);
  assert.match(timeline,/String\(a.end_date/);
});
test('commercial creation respects quote and order contexts without changing command or permission', () => {
  const documents=read('src/components/p6/P6CommercialDocuments.tsx');
  assert.match(documents,/requested==='quote'\?\['quote'\]:requested==='order'\?\['order','contract'\]/);
  const copy=read('src/components/p6/p6CommercialDocumentsCopy.ts');
  assert.match(copy,/create:\{quote:'Nouveau devis'/);
  assert.match(copy,/create:\{quote:'New quote'/);
  assert.match(documents,/copy\.create\[/);
  assert.match(documents,/canWrite&&<P6Button/);
  assert.match(documents,/<P6BusinessForm dirty=\{dirty\} valid=\{valid\}/);
  assert.match(documents,/await formCommand\(edit\?'UPDATE_COMMERCIAL_DOCUMENT':'CREATE_COMMERCIAL_DOCUMENT'/);
  assert.match(documents,/<P6SemanticBadge label=\{labels\[r.document_type\]\} category="commercial-document-type" categoryValue=\{r.document_type\}/);
  const workspace=read('src/components/p6/P6BusinessWorkspace.tsx');
  assert.match(workspace,/BusinessWorkspaceContent key=\{JSON.stringify\(\[pathname,props.orgId,props.module/);
  assert.match(workspace,/requestedType==='quote'\|\|requestedType==='order'\|\|requestedType==='contract'\?requestedType:undefined/);
  assert.match(workspace,/document=\{document\?\?\{type:documentType\?\?'quote'\}\}/);
});
test('form labels wrap inside canonical grid and no access is inferred from UI', () => {
  const css=read('src/components/golden/golden.css');
  assert.match(css,/\[data-golden-form-grid\] > label \{ display: block; min-width: 0/);
  assert.match(css,/overflow-wrap: anywhere/);
  const project=read('src/components/projects/ProjectManagementPage.tsx');
  assert.match(project,/data-golden-form-grid disabled=\{!canSave \|\| saving\}/);
  const formGrid=project.slice(project.indexOf('<fieldset data-golden-form-grid'),project.indexOf('</fieldset>',project.indexOf('<fieldset data-golden-form-grid')));
  assert.doesNotMatch(formGrid,/col-span-[3-9]/,'Two-column drawer must not create implicit extra columns');
  assert.match(project,/votre accès actuel ne permet pas d’enregistrer/);
});
test('skill needs remain distinct from possessed skills and matrix navigation is entitlement scoped', () => {
  const skills=read('src/components/projects/ProjectSkillRequirementsForm.tsx');
  assert.match(skills,/pas les compétences possédées par une personne ni une affectation/);
  assert.match(skills,/allowedModules.includes\('resources'\)/);
  assert.match(skills,/rh\/competences/);
  assert.match(skills,/if \(!canSave\) return/);
});
test('import uses five explicit steps and retains the file hash and confirmation guards', () => {
  const imports=read('src/components/p6/P6ImportPreview.tsx');
  assert.match(imports,/Étapes de l’import/);
  assert.match(imports,/Associer les colonnes.*Vérifier l’aperçu.*Valider côté serveur.*Confirmer l’import/);
  assert.match(imports,/const file=selectedFile/);
  assert.match(imports,/j.sourceHash!==parsed.sourceHash/);
  assert.match(imports,/validated&&validated\.rowsAccepted>0&&reason\.trim\(\)&&!result/);
  assert.match(imports,/valid!==true\|\|!Number\.isSafeInteger\(rowsTotal\)\|\|rowsAccepted!==rowsTotal[\s\S]*?rowsRejected!==0/);
  assert.match(imports,/if\(phase==='confirm'&&\(!confirming\|\|!canConfirmBatch\)\)return/);
  assert.match(imports,/onClose=\{\(\)=>setConfirming\(false\)\}/);
  assert.match(imports,/disabled=\{busy\|\|!canConfirmBatch\} onClick=\{\(\)=>void submit\('confirm'\)\}/);
  assert.match(imports,/busy\|\|submitting\.current/);
  assert.match(imports,/try\{await onConfirmed\?\.\(\);\}catch\{setRefreshFailed\(true\);\}/);
  assert.doesNotMatch(imports,/window\.confirm/);
  assert.match(imports,/token!==request.current/);
  assert.match(imports,/formatP6Number\(selectedFile.size\/1024/);
});
test('regional assets are traceable local geometries, loaded per country without geographic inference', () => {
  const manifest = JSON.parse(read('public/p6-geography/admin1/manifest.json'));
  assert.equal(manifest.license, 'Public domain');
  assert.ok(Object.keys(manifest.countries).length > 150);
  for (const [country, details] of Object.entries(manifest.countries) as [string, {sha256:string; bytes:number}][]) {
    assert.match(country, /^[A-Z]{3}$/);
    const bytes = readFileSync(`public/p6-geography/admin1/${country}.json`);
    assert.equal(bytes.length, details.bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), details.sha256);
    const data = JSON.parse(bytes.toString('utf8'));
    for (const feature of data.features) {
      assert.equal(feature.properties.country, country);
      assert.match(feature.properties.code, /^[A-Z]{2}-[A-Z0-9]+$/);
      assert.ok(['Polygon','MultiPolygon'].includes(feature.geometry.type));
    }
  }
  const map = read('src/components/p6/P6WorldChoropleth.tsx');
  assert.match(map, /fetch\(`\/p6-geography\/admin1\//);
  assert.doesNotMatch(map, /fetch\(['"`]https?:/);
  assert.match(map, /aggregateP6RegionMeasures\(measures,selectedCountry,boundaries\)/);
});
