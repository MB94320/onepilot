import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {readPulseHistoryCommand,readPulsePrompt,readPulsePromptThread} from '../../src/lib/business/pulsePromptHistory.ts';

const id='11111111-2222-4333-8444-555555555555';
const turnId='11111111-2222-4333-8444-555555555556';

test('Pulse bounds personal history input and retains only user-authored text',()=>{
  assert.deepEqual(readPulseHistoryCommand({
    action:'append',threadId:id,turnId,text:'  Quelle est ma marge ? ',start:true,
    internalAnswer:'pre-existing source facts',providerReply:{text:'unused'},
  }),{action:'append',threadId:id,turnId,text:'Quelle est ma marge ?',start:true});
  assert.equal(readPulseHistoryCommand({action:'append',threadId:id,turnId,text:'x'.repeat(2001),start:false}),null);
  assert.equal(readPulseHistoryCommand({action:'append',threadId:'../another-tenant',turnId,text:'?',start:true}),null);
  assert.equal(readPulseHistoryCommand({action:'rename',threadId:id,text:'Bearer '+'a'.repeat(24)}),null);
  assert.equal(readPulseHistoryCommand({action:'append',threadId:id,turnId,text:'sk-ant-'+'a'.repeat(24),start:true}),null);
});

test('Archive responses cannot hydrate business facts, source links or provider outputs',()=>{
  assert.deepEqual(readPulsePrompt({id:turnId,question:'Quels coûts ?',providerReply:'unused',links:[{href:'/elsewhere'}]}),
    {id:turnId,question:'Quels coûts ?'});
  assert.deepEqual(readPulsePromptThread({id,title:'Mars',updatedAt:'2026-12-01T10:00:00Z',organizationId:'unauthorized'}),
    {id,title:'Mars',updatedAt:'2026-12-01T10:00:00Z'});
  assert.equal(readPulsePromptThread({id,title:'Mars',updatedAt:'invalid'}),null);
});

test('History route binds user and tenant, rejects simulation and requires AAL2',()=>{
  const source=readFileSync(new URL('../../src/app/api/organizations/[orgId]/ai/history/route.ts',import.meta.url),'utf8');
  assert.match(source,/sameOriginBusinessRequest\(request\)/);
  assert.match(source,/\(await cookies\(\)\)\.has\(ROLE_SIMULATION_COOKIE\)/);
  assert.match(source,/tenant\.id/);
  assert.match(source,/actor\.data\.user\?\.id!==input\.actorId/);
  assert.match(source,/assurance\.data\.currentLevel!=='aal2'/);
  assert.match(source,/private, no-store/);
});


test('Pulse keeps local messages without persisting before opt-in',()=>{
  const source=readFileSync(new URL('../../src/components/platform/P6PulseConversationSession.tsx',import.meta.url),'utf8');
  assert.match(source,/const saving=archive.enabled&&history.saving===true/);
  assert.match(source,/if\(saving&&threadId\) void archive.write/);
  assert.match(source,/history.saving===true/);
  assert.match(source,/question:prompt.question,links:\[\],restored:true/);
});

test('Contextual history retains only replayable user input and rejects embedded results',()=>{
  const text='Et en novembre ?';
  const base={action:'append',threadId:id,turnId,text,start:false};
  const replay={language:'FR',context:{project:'PRJ-2026-003',period:'2026-11'},previousQuestion:'Quelle marge ?'};
  assert.deepEqual(readPulseHistoryCommand({...base,replay}),{...base,replay});
  assert.deepEqual(readPulsePrompt({id:turnId,question:text,replay}),{id:turnId,question:text,replay});
  assert.equal(readPulseHistoryCommand({...base,replay:{...replay,answer:'Sensitive fact'}}),null);
  assert.equal(readPulseHistoryCommand({...base,replay:{...replay,context:{project:'../elsewhere'}}}),null);
  assert.equal(readPulseHistoryCommand({...base,replay:{...replay,previousQuestion:'Bearer '+'a'.repeat(24)}}),null);
});
