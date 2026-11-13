import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('full audit has a distinct series workspace, not a second exhaustive questionnaire table',()=>{
 const panel=readFileSync('src/components/quality/QualityTargetAuditPanel.tsx','utf8');
 const run=readFileSync('src/components/quality/AuditRunSeries.tsx','utf8');
 assert.match(panel,/view==='run'&&active&&<AuditRunSeries/);
 assert.match(run,/Audit complet · parcours guidé/);
 assert.match(run,/aria-label="Séries de l’audit complet"/);
 assert.match(run,/aria-current=\{theme.id===activeThemeId\?'step':undefined\}/);
 assert.match(run,/theme.score==null\?theme.state/);
 assert.doesNotMatch(run,/fetch\(|command\(|\.insert\(|\.update\(/);
});

test('the end-of-theme summary contains explicit answer counts and never converts a missing score to zero',()=>{
 const panel=readFileSync('src/components/quality/QualityTargetAuditPanel.tsx','utf8');
 const summary=panel.slice(panel.indexOf('title={`Bilan du thème'),panel.indexOf('</P6SectionCard>:runQuestion'));
 assert.match(summary,/Oui \/ Partiel \/ Non \/ NA/);
 assert.match(summary,/formatP6Percent\(active.metrics.score/);
 assert.match(summary,/Continuer vers le thème suivant/);
});

test('theme RACI follows page height while bounded table and fullscreen defaults remain canonical',()=>{
 const panel=readFileSync('src/components/quality/QualityTargetAuditPanel.tsx','utf8');
 const raci=readFileSync('src/components/quality/AuditRaciPanel.tsx','utf8');
 const table=readFileSync('src/components/p6/P6DataTable.tsx','utf8');
 const css=readFileSync('src/components/p6/p6.css','utf8');
 assert.match(panel,/<P6Accordion key=\{active.id\} defaultOpen title=\{`RACI/);
 assert.match(raci,/heightMode="content"/);
 assert.match(table,/heightMode = 'bounded'/);
 assert.match(css,/\[data-height-mode="content"\]:not\(:fullscreen\):not\(\.project-visual-expanded\)/);
});
