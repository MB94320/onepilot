import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {pulseProjectAnalysisSourceMatches,pulseProjectContextLinks} from '../../src/lib/business/assistantPreparationContext.ts';

const project='a1111111-1111-4111-8111-111111111111';

test('Pulse follow-up routes remain tenant-local, project-bound and entitlement-aware',()=>{
 assert.deepEqual(pulseProjectContextLinks('asteria industries',project,['projects','finance','quality','documents']),[
  {id:'project',module:'projects',href:`/asteria%20industries/projects/${project}?view=cockpit`},
  {id:'finance',module:'finance',href:`/asteria%20industries/finance/marges?finance_project=${project}`},
  {id:'quality',module:'quality',href:`/asteria%20industries/qualite/actions?projectId=${project}`},
 ]);
 assert.deepEqual(pulseProjectContextLinks('asteria',project,['projects']).map(link=>link.id),['project']);
 assert.deepEqual(pulseProjectContextLinks('asteria',project,['quality']).map(link=>link.id),['quality']);
});

test('an analysis response is usable only for the exact freshly-read project source',()=>{
 const expected={projectId:project,code:'AST-PRJ-001'};
 assert.equal(pulseProjectAnalysisSourceMatches({projectId:project.toUpperCase(),code:'AST-PRJ-001',coverage:'dossier'},expected),true);
 assert.equal(pulseProjectAnalysisSourceMatches({projectId:project,code:'AST-PRJ-002',coverage:'dossier'},expected),false);
 assert.equal(pulseProjectAnalysisSourceMatches({projectId:'b2222222-2222-4222-8222-222222222222',code:'AST-PRJ-001',coverage:'dossier'},expected),false);
 assert.equal(pulseProjectAnalysisSourceMatches({projectId:project,code:'AST-PRJ-001',coverage:'invented'},expected),false);
 assert.equal(pulseProjectAnalysisSourceMatches(null,expected),false);
});

test('Pulse exposes read-only human review links only after a source-bound analysis result',()=>{
 const page=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(page,/pulseProjectAnalysisSourceMatches\(payload\?\.source,expectedSource\)/);
 assert.match(page,/projectId:expectedSource\.projectId,expectedCode:expectedSource\.code,question,language/);
 assert.match(page,/if\(error==='PROJECT_SOURCE_MISMATCH'\)return copy\.projectChanged/);
 assert.match(page,/projectChanged:'La référence du dossier a changé/);
 assert.match(page,/projectChanged:'The project reference changed/);
 assert.match(page,/hasFollowUp&&contextLinks\.length>0/);
 assert.match(page,/Aucune action n’a été créée ni exécutée par P6ONE Pulse\./);
 assert.match(page,/P6ONE Pulse has not created or executed any action\./);
 assert.match(page,/openProjectQuality:'Ouvrir les actions Qualité du projet'/);
 assert.match(page,/openProjectQuality:'Open this project Quality actions'/);
 assert.match(page,/href=\{link\.href\} prefetch=\{false\}/);
 assert.doesNotMatch(page,/p6_business_command|service_role|\/mutations/i);
});
