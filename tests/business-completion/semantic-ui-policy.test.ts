import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {semanticEntry,qualityReferenceEntry} from '../../src/lib/business/taxonomies.ts';
import {projectStatusSemantic} from '../../src/lib/projects/projectSemantics.ts';
import {documentStatusTone} from '../../src/lib/business/documentReferences.ts';
import {kpiSemantics} from '../../src/lib/p6-ui/kpiSemantics.ts';
const source=(file:string)=>readFileSync(new URL(`../../${file}`,import.meta.url),'utf8');

test('business codes, not translated labels, drive cross-module status colors',()=>{
 const tones={success:'emerald',warning:'amber',danger:'rose',info:'sky',neutral:'slate'};
 for(const code of ['active','inactive','open','closed','in_progress','completed','validated','won','lost','abandoned','planned','blocked','archived']){
  const entry=semanticEntry(code);assert.ok(entry,code);
  assert.equal(projectStatusSemantic(code).tone,tones[entry.tone],code);
 }
 assert.equal(qualityReferenceEntry('action_status','active')?.tone,'success');
 assert.equal(qualityReferenceEntry('audit_status','validated')?.tone,'success');
 assert.equal(qualityReferenceEntry('audit_status','closed')?.tone,'neutral');
 assert.equal(documentStatusTone('approved'),'success');
 assert.equal(documentStatusTone(null),'neutral');
 assert.equal(documentStatusTone('future-unmapped'),'neutral');
});
test('KPI semantic variants are shared and unknown is never positive',()=>{
 assert.equal(kpiSemantics.overdue.tone,'danger');assert.equal(kpiSemantics.critical.tone,'danger');
 assert.equal(kpiSemantics.completed.tone,'success');assert.equal(kpiSemantics.review.tone,'warning');
 assert.equal(kpiSemantics.unknown.tone,'neutral');
 assert.equal(kpiSemantics.volume.tone,'neutral');
 for(const file of ['QualityDocumentsWorkspace','QualityTargetWorkspace'])assert.match(source(`src/components/quality/${file}.tsx`),/meaning="volume"/);
 assert.match(source('src/components/quality/QualityDocumentsWorkspace.tsx'),/className=\{goldenPrimaryButtonClassName\}/);
});
test('consultation icons stay adjacent and export follows them without native fullscreen',()=>{
 const visual=source('src/components/projects/ProjectVisualActions.tsx');
 const group=visual.slice(visual.indexOf('<span data-p6-consultation-icons'));
 assert.ok(group.indexOf('<Copy ')<group.indexOf('<Expand '));
 assert.ok(group.indexOf('</span>')<group.indexOf('data-p6-consultation-export'));
 const expansion=source('src/components/p6/P6FullscreenSurface.tsx');
 assert.doesNotMatch(expansion,/\.requestFullscreen\(|\.exitFullscreen\(/);
 assert.match(expansion,/target\.dataset\.p6Expanded='app'/);
 assert.match(expansion,/event\.key==='Tab'/);
 assert.match(expansion,/restoreFocus/);
});
