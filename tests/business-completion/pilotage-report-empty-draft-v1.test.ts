import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {pilotageReportDraftCoverage,pilotageReportEmptyState} from '../../src/lib/pilotage/reportDraftCoverage.ts';
import {getPilotageReportsCopy} from '../../src/components/pilotage/pilotageReportsCopy.ts';

test('an empty Reports register is distinct from filtered, partial and unavailable reads',()=>{
 assert.equal(pilotageReportEmptyState('complete',false,0),'empty');
 assert.equal(pilotageReportEmptyState('complete',true,0),'filtered');
 assert.equal(pilotageReportEmptyState('partial',false,0),'unavailable');
 assert.equal(pilotageReportEmptyState('unavailable',false,0),'unavailable');
 assert.equal(pilotageReportEmptyState('unavailable',true,0),'unavailable');
 assert.equal(pilotageReportEmptyState('partial',true,0),'unavailable');
 assert.equal(pilotageReportEmptyState('complete',false,1),null);
});

test('draft provenance keeps zero, capped and unavailable source states distinct',()=>{
 const coverage=pilotageReportDraftCoverage({
  unavailableSources:['project_financial_periods'],cappedSources:['commercial_opportunities'],
  counts:{commerce:1500,projects:3,resources:0,quality:2,finance:0,objectives:1},
 });
 assert.deepEqual(coverage.map(row=>[row.key,row.count,row.state]),[
  ['commerce',1500,'partial'],['projects',3,'complete'],['resources',0,'empty'],
  ['quality',2,'complete'],['finance',0,'unavailable'],['objectives',1,'complete'],
 ]);
});

test('the active Reports page gates creation on a complete register read and exposes localized provenance',()=>{
 const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
 assert.match(page,/mode!=="reports"\|\|reportsSource==="complete"/);
 assert.match(page,/reportRegisterEmpty==='empty'&&canWrite/);
 assert.match(page,/reportCopy\.draftSources\.labels\[source\.key\]/);
 assert.match(page,/reportCopy\.draftSources\.states\[source\.state\]/);
 assert.doesNotMatch(page,/service_role|supabase\.auth\.admin/);
 const fr=getPilotageReportsCopy('FR'),en=getPilotageReportsCopy('EN');
 assert.equal(fr.emptyRegister.prepare,'Préparer le premier rapport');
 assert.equal(en.emptyRegister.prepare,'Prepare the first report');
 assert.equal(fr.draftSources.states.empty,'aucune ligne');
 assert.equal(en.draftSources.states.unavailable,'source unavailable');
});
