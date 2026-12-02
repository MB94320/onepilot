import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {pulseChatReplaySelection} from '../../src/lib/business/pulseChatContext.ts';
import {pulseFinanceScope} from '../../src/lib/business/pulseFinanceAnswer.ts';
import * as historyContract from '../../src/lib/business/pulsePromptHistory.ts';
import {archivedPulseAnalysisAnchor,pulseHasExplicitBusinessSubject,pulseReplyAnalysisAnchor,readPulseHistoryCommand,readPulsePrompt,readPulsePromptThread} from '../../src/lib/business/pulsePromptHistory.ts';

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

test('restoring history keeps the latest explicit subject even when it began as a follow-up',()=>{
  const margin='Quelle marge pour PRJ-2026-003 ?';
  const risks='Et quels risques prioritaires ?';
  const earlier={id,question:margin,replay:{language:'FR' as const,context:{period:'2026-11'}}};
  const subjectChange={id:turnId,question:risks,replay:{language:'FR' as const,context:{period:'2026-11'},previousQuestion:margin}};
  assert.equal(archivedPulseAnalysisAnchor([earlier,subjectChange]),risks);
  assert.equal(subjectChange.replay.previousQuestion,margin);
  const documents={...subjectChange,question:'Et le BL-2026-1000 ?'};
  assert.equal(archivedPulseAnalysisAnchor([earlier,subjectChange,documents]),documents.question);
  const session=readFileSync(new URL('../../src/components/platform/P6PulseConversationSession.tsx',import.meta.url),'utf8');
  assert.match(session,/const anchor=archivedPulseAnalysisAnchor\(prompts\)/);
  assert.match(session,/\{analysisQuestion:anchor\}/);
});

test('a time-only follow-up keeps its replay anchor, with a legacy history fallback',()=>{
  const risks='Et quels risques prioritaires ?';
  const timeOnly='Et en décembre ?';
  const subjectChange={id,question:risks};
  assert.equal(archivedPulseAnalysisAnchor([subjectChange,{id:turnId,question:timeOnly}]),risks);
  assert.equal(archivedPulseAnalysisAnchor([subjectChange,{id:turnId,question:timeOnly,
    replay:{language:'FR',context:{},previousQuestion:'Quelle marge ?'}}]),'Quelle marge ?');
  assert.equal(pulseHasExplicitBusinessSubject(timeOnly),false);
  assert.equal(archivedPulseAnalysisAnchor([]),undefined);
});

test('resuming a saved thread restores the next subject in memory without consenting or replaying automatically',async()=>{
  const question='Et quels risques prioritaires ?';
  const replay={language:'FR' as const,context:{period:'2026-11'},previousQuestion:'Quelle marge ?'};
  const prompts=[{id,question:replay.previousQuestion},{id:turnId,question,replay}];
  const path='../../src/components/platform/P6PulseConversationSession.tsx';
  const code=ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},
  }).outputText;
  type Session=typeof import('../../src/components/platform/P6PulseConversationSession').P6PulseConversationSession;
  type Conversation=ReturnType<typeof import('../../src/components/platform/P6PulseConversationSession').usePulseConversation>;
  let api:Conversation|undefined;
  let state:unknown;
  const dependencies:Record<string,unknown>={
    react:{
      createContext:()=>({Provider:({value}:{value:Conversation})=>{api=value;return null;}}),
      useState:(initial:unknown)=>[state??=initial,(update:(value:unknown)=>unknown)=>{state=update(state);}],
    },
    '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id},allowedModules:['ai','documents']})},
    '@/lib/business/pulsePromptHistory':historyContract,
    './usePulsePromptHistory':{usePulsePromptHistory:()=>({
      enabled:true,status:'ready',supportsContext:true,
      read:async(threadId:string)=>{assert.equal(threadId,id);return prompts;},
      write:()=>assert.fail('read must never write the archive'),
    })},
  };
  const fallback=createRequire(import.meta.url);
  const loaded:{P6PulseConversationSession?:Session}={};
  new Function('require','exports',code)((name:string)=>dependencies[name]??fallback(name),loaded);
  assert.ok(loaded.P6PulseConversationSession);
  const component=React.createElement(loaded.P6PulseConversationSession,{actorId:turnId,simulationScope:'actual'} as Parameters<Session>[0],null);
  const render=()=>{
    renderToStaticMarkup(component);
    assert.ok(api);
    return api;
  };
  assert.equal(await render().resume(id),true);
  const restored=render();
  assert.equal(restored.saving,false);
  assert.deepEqual(restored.turns.at(-1),{archiveId:turnId,question,replay,links:[],restored:true,analysisQuestion:question});
});


test('a topic with insufficient authorized data remains the anchor; a refused request does not', () => {
  const prior = 'Quelle est la marge ?';
  const next = 'Et quels risques sont prioritaires ?';
  assert.equal(pulseReplyAnalysisAnchor(next, prior, {ok:true,status:'insufficient'}), next);
  assert.equal(pulseReplyAnalysisAnchor('En novembre ?', next, {ok:true,status:'insufficient'}), next);
  assert.equal(pulseReplyAnalysisAnchor(next, prior, {ok:false,status:'insufficient'}), undefined);
  assert.equal(pulseReplyAnalysisAnchor(next, prior, {ok:true,status:'unsupported'}), undefined);
});

test('retargeting a portfolio follow-up keeps the new projects on the next period-only turn', () => {
  const prior = 'Quelle est la marge sur tous les projets ?';
  const page = {domain:'finance',project:'PRJ-2026-001',period:'2026-11'};
  const portfolioReplay = pulseChatReplaySelection(prior,page);
  assert.deepEqual(portfolioReplay,{domain:'finance',period:'2026-11',scope:'portfolio'});

  const retarget = 'Et pour prj-2026-002 et PRJ-2026-003 ?';
  const newSelection = pulseChatReplaySelection(retarget,portfolioReplay);
  assert.deepEqual(newSelection,{domain:'finance',period:'2026-11',scope:'projects',project:'PRJ-2026-002,PRJ-2026-003'});
  const saved = readPulseHistoryCommand({action:'append',threadId:id,turnId,text:retarget,start:false,
    replay:{language:'FR',context:newSelection,previousQuestion:prior}});
  assert.equal(saved?.action,'append');

  const followUp = {question:'Et en décembre ?',previousQuestion:prior,language:'FR' as const,context:newSelection};
  assert.deepEqual(pulseFinanceScope(followUp,'2026-12-02'),{
    intent:'margin',refs:['PRJ-2026-002','PRJ-2026-003'],period:'2026-12',client:null,
  });
});

test('one project can replace replay scope and explicit portfolio can clear project and client', () => {
  const page = {scope:'project',project:'PRJ-2026-001',client:'11111111-2222-4333-8444-555555555555',period:'2026-11'};
  const picked = pulseChatReplaySelection('And for PRJ-2026-004?',page);
  assert.equal(picked.scope,'project');
  assert.equal(picked.project,'PRJ-2026-004');
  assert.deepEqual(pulseChatReplaySelection('What about the entire portfolio?',picked),{
    scope:'portfolio',period:'2026-11',
  });
  assert.equal(pulseChatReplaySelection('Et en décembre ?',picked),picked);
});

test('an explicit customer selection does not retain a prior named project', () => {
  const followUp = {question:'Et en décembre ?',previousQuestion:'Quelle est la marge de PRJ-2026-001 ?',
    language:'FR' as const,context:{scope:'client',client:'11111111-2222-4333-8444-555555555555'}};
  assert.deepEqual(pulseFinanceScope(followUp,'2026-12-02'),{
    intent:'margin',refs:[],client:followUp.context.client,period:'2026-12',
  });
});
