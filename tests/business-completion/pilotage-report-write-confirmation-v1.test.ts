import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {pilotageReportWriteConfirmed,type PendingPilotageReportWrite} from '../../src/lib/pilotage/reportWriteConfirmation.ts';

const id='11111111-1111-4111-8111-111111111111';
const expected:PendingPilotageReportWrite={
  id,organizationId:'22222222-2222-4222-8222-222222222222',fields:{
    title:'Revue Atlas',report_type:'executive',frequency:'monthly',status:'review',owner_name:'Leïla Martin',
    period_start:'2026-10-01',period_end:'2026-10-31',reliability_percent:82.5,
    executive_summary:'Trajectoire tenue',decisions:'Maintenir le plan',recommended_actions:null,
  },
};
const row={id,...expected.fields,reliability_percent:'82.50'};

test('report confirmation requires the exact governed id and every submitted fact',()=>{
  assert.equal(pilotageReportWriteConfirmed(expected,row),true);
  for(const [key,value] of Object.entries(row)){
    const changed=key==='reliability_percent'?'81.5':value===null?'Unexpected':String(value)+' changed';
    assert.equal(pilotageReportWriteConfirmed(expected,{...row,[key]:changed}),false,key);
  }
  assert.equal(pilotageReportWriteConfirmed(expected,null),false);
  assert.equal(pilotageReportWriteConfirmed(expected,[]),false);
});

test('the active report editor keeps one stable create id and closes only after an exact RLS readback',()=>{
  const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
  const copy=readFileSync('src/components/pilotage/pilotageReportsCopy.ts','utf8');
  assert.match(page,/const reportId=id\?\?reportInsertId\.current\?\?crypto\.randomUUID\(\);[\s\S]*reportInsertId\.current=reportId/);
  assert.match(page,/table\.insert\(\{\.\.\.fields,id:reportId,organization_id:organizationId,code:code!\}\)/);
  assert.match(page,/\.eq\('organization_id',expected\.organizationId\)\.eq\('id',expected\.id\)\.is\('archived_at',null\)\.maybeSingle\(\)/);
  assert.match(page,/pilotageReportWriteConfirmed\(expected,result\.data\)\|\|await readConfirmedReport\(expected\)/);
  assert.match(page,/if\(!confirmed\)\{setPendingReportWrite\(expected\);throw Error\('PILOTAGE_REPORT_UNCONFIRMED'\);\}/);
  assert.match(page,/if\(mode==='reports'&&pendingReportWrite\)throw Error\('PILOTAGE_REPORT_UNCONFIRMED'\)/);
  assert.match(page,/valid=\{!formIssue&&!pendingReportWrite\}/);
  assert.match(page,/<fieldset disabled=\{mode==='reports'&&Boolean\(pendingReportWrite\)\}/);
  assert.match(copy,/PILOTAGE_REPORT_UNCONFIRMED: copy\.unconfirmed/);
  assert.match(copy,/Vérifier le rapport/);
  assert.match(copy,/Verify report/);
});

test('verification only rereads the exact row and explicit close returns to a refreshed register',()=>{
  const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
  const start=page.indexOf('const verifyPendingReport=async()=>');
  const end=page.indexOf('const openForm=',start);
  const verify=page.slice(start,end);
  assert.match(verify,/readConfirmedReport\(expected\)/);
  assert.match(verify,/setPendingReportWrite\(null\);setFormOpen\(false\);setEditing\(null\)/);
  assert.match(verify,/queryClient\.invalidateQueries\(\{queryKey:pilotageQueryKey\}\)/);
  assert.doesNotMatch(verify,/\.insert\(|\.update\(|saveMutation\.mutate/);
  assert.match(page,/const uncertain=Boolean\(pendingReportWrite\);[\s\S]*setPendingReportWrite\(null\);setFormOpen\(false\)[\s\S]*if\(uncertain\)void queryClient\.invalidateQueries/);
});
