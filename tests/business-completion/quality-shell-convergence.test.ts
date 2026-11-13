import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {actionEffectiveness} from '../../src/lib/projects/actionEffectiveness.ts';
import {qualityReferenceLabel} from '../../src/lib/business/taxonomies.ts';

test('a declaration or a closed action alone is not verified effectiveness',()=>{
 assert.deepEqual(actionEffectiveness([]),{rate:null,verified:0,unverified:0});
 assert.deepEqual(actionEffectiveness([{status:'done',effectiveness_status:'compliant'},{status:'closed',effectiveness_status:'pending'}]),{rate:null,verified:0,unverified:2});
 assert.deepEqual(actionEffectiveness([{status:'closed',effectiveness_status:'effective'},{status:'done',effectiveness_status:'ineffective'},{status:'in_progress',effectiveness_status:'effective'}]),{rate:50,verified:2,unverified:0});
});

test('Quality actions retain portfolio detail, canonical permission and scope before selector',()=>{
 const source=readFileSync('src/components/projects/ProjectManagementPage.tsx','utf8');
 assert.ok(source.indexOf('label="Nombre d’actions"')<source.indexOf('label={qualityContext ? "Vue Qualité"'));
 assert.match(source,/qualityCreateAuthority===.allowed./);
 assert.match(source,/disabled=\{!canCreate\}/);
 assert.match(source,/Aide · Actions transversales/);
 const route=readFileSync('src/app/[orgId]/(protected)/qualite/actions/page.tsx','utf8');
 assert.match(route,/p_module_key:"quality",p_permission_key:"WRITE"/);
 const api=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/quality/route.ts','utf8');
 assert.match(api,/await requireProjectEditAccess\(s.orgId,s.id\)/);
 assert.match(api,/if\(!await s.authorize\('WRITE'\)\)throw/);
 assert.match(source,/Plan d’actions/);
 assert.match(source,/<ActionPortfolioSummary actions=\{rows\} projects=\{projectScope\} canExport=\{canExport\}/);
 const summary=readFileSync('src/components/projects/ProjectSpecializedUi.tsx','utf8');
 assert.match(summary,/fileName:'p6one-actions-par-projet'/);
 assert.match(summary,/canExport=\{canExport\}/);
 assert.match(summary,/actionEffectiveness\(rows\)/);
 const table=readFileSync('src/components/golden/GoldenTable.tsx','utf8');
 assert.match(table,/const rendered=item.render\?item.render\(row\):displayValue\?\?'—'/);
 assert.match(table,/typeof content==='string'\|\|typeof content==='number'\?<span data-golden-cell-text>/);
});

test('Audit summary keeps the arrow ahead of domain detail, with primary action in canonical page header',()=>{
 const source=readFileSync('src/components/quality/QualityTargetAuditPanel.tsx','utf8');
 assert.ok(source.indexOf('<AuditComplianceArrow')<source.indexOf("{['avv','delivery'].map"));
 assert.match(source,/label=\{qualitySection\?'Parcours d’audit':'Vue Qualité'\}/);
 assert.match(readFileSync('src/components/quality/QualityTargetWorkspace.tsx','utf8'),/label="Vue Qualité"/);
 assert.match(source,/<P6PageActions><P6Button variant="primary"/);
 const arrow=readFileSync('src/components/quality/AuditComplianceBoard.tsx','utf8');
 const matrix=readFileSync('src/components/projects/ProjectRiskMatrix.tsx','utf8');
 for(const surface of [arrow,matrix])assert.match(surface,/data-p6-fullscreen-surface/);
 assert.match(arrow,/AuditConformityLegend/);
 assert.match(matrix,/availableHeight=\{layout.expanded\?layout.availableHeight:undefined\}/);
 const css=readFileSync('src/app/globals.css','utf8');
 assert.doesNotMatch(css,/\.onepilot-business-page \.overflow-x-auto\s*\{/);
 assert.match(css,/\.overflow-x-auto:has\(> table\):not\(\[data-golden-table-viewport\]\)/);
});

test('the exhaustive skills register precedes the secondary radar and exposes assessment provenance',()=>{
 const source=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.ok(source.indexOf('title="Évaluations et écarts de compétences"')<source.indexOf('title="Radar compétences besoin / équipe"'));
 for(const field of ['Famille','Date d’évaluation','Source','Projet','Besoin projet','Niveau enregistré'])assert.ok(source.includes(`label: "${field}"`));
 assert.match(source,/assessmentRecord\?\.assessment_date \?\? null/);
 assert.match(source,/Évaluation non disponible sous les droits courants/);
 assert.equal(qualityReferenceLabel('skill_requirement_importance','required'),'Requise');
 assert.match(source,/reference="skill_requirement_importance" value=\{row.importance\}/);
});
