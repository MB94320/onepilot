import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
test('shared page constrains intrinsic widths rather than hiding horizontal overflow', () => {
  const shell = source('src/components/layout/AppShell.tsx');
  const primitives = source('src/components/p6/P6Primitives.tsx');
  const golden = source('src/components/golden/GoldenPage.tsx');
  assert.doesNotMatch(shell, /overflow-x-hidden/);
  assert.match(shell, /flex min-h-screen w-full min-w-0/);
  assert.match(primitives, /mx-auto w-full min-w-0 max-w-full/);
  assert.match(primitives, /grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4/);
  assert.match(golden, /lg:flex-row lg:flex-wrap/);
});
test('normal and app-expanded audit use one segmented arrow, never a card serpent', () => {
  const board = source('src/components/quality/AuditComplianceBoard.tsx');
  assert.match(board, /AuditSegmentedProcess expanded=\{layout.expanded\}/);
  assert.match(board, /data-p6-surface-legend/);
  const process = source('src/components/quality/AuditSegmentedProcess.tsx');
  assert.match(process, /data-p6-audit-segmented-process/);
  assert.match(process, /metrics\.unanswered/);
  assert.match(process, /metrics\.reevaluations/);
  assert.match(process, /aria-label=\{\(segment.order \+ 1\)/);
  assert.doesNotMatch(process, /rounded-full|grid-column|row-reverse/);
  assert.match(process, /viewBox=\{auditArrowViewBox\}/);
  assert.match(process, /svg data-visual-svg data-p6-audit-single-arrow/);
  assert.match(process, /polygon points=\{segment.points\}/);
  assert.match(process, /preserveAspectRatio="xMinYMin meet"/);
  assert.doesNotMatch(process, /expanded \? .*points|expanded \? .*viewBox/);
});
test('disabled shared export explains empty data independently from capability denial', () => {
  const menu = source('src/components/ui/DataExportMenu.tsx');
  assert.match(menu, /Aucune ligne à exporter dans le périmètre affiché/);
  assert.match(menu, /aria-describedby=\{unavailableReason \? unavailableId/);
  assert.match(menu, /disabledReason \?\? 'Export indisponible dans ce contexte/);
});
test('Project and Quality actions serialize governed badges with their canonical French labels', () => {
  const page = source('src/components/projects/ProjectManagementPage.tsx');
  assert.match(page, /value.type === P6GovernedBadge && props.reference\) return qualityReferenceLabel\(props.reference, props.value\)/);
  assert.match(page, /value.type === ProjectOriginBadge\) return originLabel\(props.origin\)/);
  assert.match(page, /value: \(row\) => column.raw \? column.raw\(row\)/);
  assert.match(page, /: columnText\(column.value\(row\)\)/);
  assert.match(page, /rows:canonicalRows.map\(row=>canonicalColumns.map\(c=>c.value\(row\)\)\)/);
});
test('shared table tooltips reuse localized export values without changing sorting keys', () => {
  const table = source('src/components/p6/P6DataTable.tsx');
  const commerce = source('src/components/p6/P6BusinessWorkspace.tsx');
  assert.match(table, /displayValue:column.displayValue\?\?\(\(row:T\)=>p6ExportDisplayValue\(column.value\(row\),column.filter\)\)/);
  assert.match(commerce, /value:r=>semanticEntry\(r.status\)\?\.label\?\?'Statut non référencé'/);
  assert.doesNotMatch(commerce, /value:r=>r.status,filter:\{kind:'text'\}/);
});
