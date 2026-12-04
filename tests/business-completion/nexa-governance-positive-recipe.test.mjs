import assert from "node:assert/strict";
import test from "node:test";
import {nexaGovernanceTarget as target} from "../../scripts/admin-qa-nexa-governance-preflight.mjs";
import {prepareNexaRetexCommand,verifyNexaRetexReceipt} from "../../scripts/admin-qa-nexa-governance-positive.mjs";

const writer="10000000-0000-4000-8000-000000000001",approver="10000000-0000-4000-8000-000000000002";
const participant="10000000-0000-4000-8000-000000000003",requestId="10000000-0000-4000-8000-000000000004";
const draft={id:target.retex,project_id:target.project,organization_id:target.organization,kind:"RETEX",document_id:"10000000-0000-4000-8000-000000000005",
 status:"DRAFT",version:1,revision:1,validated_by:null,content:{title:"Synthetic test",objectives:"Confirm the fixture",decisions:"Keep the original scope",
  date:"2026-12-04",participants:[participant],lessons:"Existing synthetic lesson"}};
const detail={projectRecordsV1:true,currentSnapshot:{project:{id:target.project}},canWrite:true,canApprove:false,people:[{id:participant}],versions:[draft]};
const replace=(detail,record)=>({...detail,versions:[record]});

test("writer saves only the exact existing RETEX content and approver validates the same persisted revision",()=>{
 const saved=prepareNexaRetexCommand(detail,{phase:"save",revision:1,requestId});
 assert.deepEqual(saved.command.payload.content,draft.content);
 assert.equal(saved.command.targetId,target.retex);
 assert.equal(saved.command.operation,"SAVE_PROJECT_RECORD");
 const stored={...draft,revision:2,updated_by:writer,reason:saved.command.reason,content:saved.command.payload.content};
 assert.equal(verifyNexaRetexReceipt(replace(detail,stored),saved,writer).status,"DRAFT");
 const validation=prepareNexaRetexCommand({...replace(detail,stored),canWrite:false,canApprove:true},{phase:"approve",revision:2,requestId,editorId:writer});
 assert.equal(validation.command.targetId,target.retex);
 assert.equal(validation.command.operation,"VALIDATE_PROJECT_RECORD");
 assert.deepEqual(validation.command.payload,{revision:2});
 assert.equal(verifyNexaRetexReceipt(replace(detail,{...stored,revision:3,status:"VALIDATED",reason:validation.command.reason,
  updated_by:approver,validated_by:approver}),validation,approver).status,"VALIDATED");
});

test("the save fills only missing fields and uses only the known eligible project participant",()=>{
 const responsible="900e0e14-d97f-4334-85dc-32999b4fab24";
 const content={title:"Keep this title",planning:"Keep the original plan",participants:[],lessons:""};
 const incomplete=replace({...detail,people:[{id:participant},{id:responsible}]},{...draft,content});
 const saved=prepareNexaRetexCommand(incomplete,{phase:"save",revision:1,requestId});
 const filled=saved.command.payload.content;
 assert.equal(filled.title,content.title);
 assert.equal(filled.planning,content.planning);
 assert.deepEqual(filled.participants,[responsible]);
 assert.match(filled.lessons,/^\[Recette ADM-20\]/);
 assert.match(filled.objectives,/^\[Recette ADM-20\]/);
 assert.match(filled.decisions,/^\[Recette ADM-20\]/);
 assert.equal(filled.date,"2026-12-04");
 assert.throws(()=>prepareNexaRetexCommand({...incomplete,people:[{id:participant}]},{phase:"save",revision:1,requestId}),/admissible participants/);
 assert.throws(()=>prepareNexaRetexCommand({...incomplete,canApprove:true},{phase:"approve",revision:1,requestId,editorId:writer}),/admissible participants/);
 const incompleteApproval=replace({...incomplete,canApprove:true},{...draft,revision:2,updated_by:writer,reason:saved.command.reason,
  content:{...filled,lessons:""}});
 assert.throws(()=>prepareNexaRetexCommand(incompleteApproval,{phase:"approve",revision:2,requestId,editorId:writer}),/required approval fields/);
});

test("a stale, inaccessible, mismatched or already validated RETEX never becomes a write plan",()=>{
 const input={phase:"save",revision:1,requestId};
 for(const change of [{people:[]},{canWrite:false},{canApprove:true},replace(detail,{...draft,id:participant}),
  replace(detail,{...draft,project_id:participant}),replace(detail,{...draft,revision:2}),replace(detail,{...draft,status:"VALIDATED"}),
  replace(detail,{...draft,content:{...draft.content,participants:[]}})]){
  assert.throws(()=>prepareNexaRetexCommand({...detail,...change},input));
 }
 assert.throws(()=>prepareNexaRetexCommand({...detail,canApprove:true},{...input,phase:"approve",editorId:writer}),/preceding exact save/);
 const plan=prepareNexaRetexCommand(detail,input);
 assert.throws(()=>verifyNexaRetexReceipt(replace(detail,{...draft,revision:2,reason:plan.command.reason,updated_by:approver,
  content:plan.command.payload.content}),plan,writer),/stored RETEX transition/);
});
