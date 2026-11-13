import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const project=readFileSync(new URL('../../src/components/projects/ProjectDetailPage.tsx',import.meta.url),'utf8');
const canonical=readFileSync(new URL('../../src/components/quality/CanonicalQualityRecordForm.tsx',import.meta.url),'utf8');
const detail=readFileSync(new URL('../../src/components/quality/QualityRecordDetail.tsx',import.meta.url),'utf8');

test('Project quality rows open the canonical read workflow instead of a generic drawer',()=>{
 assert.match(project,/onView\?: \(row: AnyRow\) => void/);
 assert.match(project,/onSelect=\{row => onView \? onView\(row\) : setSelected\(row\)\}/);
 assert.match(project,/title="Registre des risques"[\s\S]*?onView=\{row=>setQualityViewing\(\{table:'project_risks',row\}\)\}/);
 assert.match(project,/title="Non-conformités et actions correctives"[\s\S]*?onView=\{row=>setQualityViewing\(\{table:'project_nonconformities',row\}\)\}/);
 assert.match(project,/title="Qualité et efficacité"[\s\S]*?onView=\{row=>setQualityViewing\(\{table:'project_actions',row\}\)\}/);
});

test('read-only Project users can mount the governed Quality detail without write escalation',()=>{
 assert.match(project,/Boolean\(qualityViewing\) \|\| Boolean\(canManage/);
 assert.match(project,/qualityViewing&&<CanonicalQualityRecordForm[^>]*initialMode="view"/);
 assert.doesNotMatch(project,/canManage && qualityViewing/);
 assert.match(canonical,/if\(initialMode==='view'&&row\.id\)/);
 assert.match(canonical,/if\(!fresh\)return <P6Drawer title="Objet non accessible"/);
 assert.match(detail,/canWrite\?<P6Button onClick=\{onEdit\}>/);
});

test('the canonical detail exposes source, linked actions, 8D and evidence from the same guarded read',()=>{
 assert.match(canonical,/QualityRecordSourceLinks/);
 assert.match(canonical,/actions=\{linkedActions\}/);
 assert.match(detail,/Plan d’actions canonique/);
 assert.match(detail,/Démarche 8D et efficacité/);
 assert.match(detail,/Preuves, commentaires et traçabilité/);
 assert.match(canonical,/queryKey:\['project-quality',orgId,projectId\]/);
 assert.match(canonical,/cache:'no-store'/);
});
