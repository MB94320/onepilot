import assert from "node:assert/strict";
import {isDeepStrictEqual} from "node:util";
import {nexaGovernanceTarget as target} from "./admin-qa-nexa-governance-preflight.mjs";

export const nexaGovernancePositiveBuild="6ae5c1a656352c01caa0878bd1e00a65a4f24ba0";
export const nexaGovernancePath=`/api/organizations/${target.organization}/projects/${target.project}/governance`;
const marker="[Recette ADM-20] Brouillon NEXA-004 relu après enregistrement.";
const saveReason="Recette ADM-20 NEXA-004 — enregistrement du brouillon";
const responsible="900e0e14-d97f-4334-85dc-32999b4fab24";
const draftDefaults={
 title:"[Recette ADM-20] RETEX synthétique NEXA-004",
 date:"2026-12-04",
 objectives:"[Recette ADM-20] Vérifier l’enregistrement du brouillon et son approbation par deux acteurs distincts.",
 decisions:"[Recette ADM-20] Conserver la recette dans le seul périmètre synthétique NEXA-004.",
 lessons:marker,
};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const hasText=value=>typeof value==="string"&&value.trim().length>0;

function exactRecord(detail){
 assert.ok(detail?.projectRecordsV1===true&&detail.currentSnapshot?.project?.id===target.project&&
  typeof detail.canWrite==="boolean"&&typeof detail.canApprove==="boolean"&&Array.isArray(detail.versions)&&
  detail.versions.every(version=>uuid.test(version?.id??"")&&version.organization_id===target.organization&&version.project_id===target.project),
  "NEXA–004 REST projection could not be verified.");
 const records=detail.versions.filter(version=>version.id===target.retex);
 assert.ok(records.length===1&&records[0].kind==="RETEX"&&uuid.test(records[0].document_id)&&
  Number.isSafeInteger(records[0].version)&&records[0].version>=1,"The exact synthetic RETEX is unavailable.");
 return records[0];
}

export function prepareNexaRetexCommand(detail,{phase,revision,requestId,editorId}){
 const record=exactRecord(detail);
 assert.ok(["save","approve"].includes(phase)&&uuid.test(requestId)&&Number.isSafeInteger(revision)&&revision>=1,"Invalid test phase or revision.");
 assert.ok(record.status==="DRAFT"&&record.revision===revision&&record.validated_by===null,"The exact RETEX is not the expected draft revision.");
 const content=record.content;
 assert.ok(content&&typeof content==="object"&&!Array.isArray(content),"The draft content is invalid.");
 const people=new Set(Array.isArray(detail.people)?detail.people.map(person=>person?.id).filter(id=>uuid.test(id??"")):[]);
 const next={...content};
 if(phase==="save"){
  for(const [field,fallback] of Object.entries(draftDefaults)){
   assert.ok(next[field]===undefined||typeof next[field]==="string","An existing RETEX field has an invalid type.");
   if(!hasText(next[field]))next[field]=fallback;
  }
  if((next.participants===undefined||Array.isArray(next.participants)&&next.participants.length===0)&&people.has(responsible))
   next.participants=[responsible];
 }
 assert.ok(Array.isArray(next.participants)&&next.participants.length>0&&next.participants.every(id=>people.has(id)),
  "The admissible participants are unavailable. No command sent.");
 assert.ok([next.title,next.objectives,next.decisions,next.lessons].every(hasText)&&/^\d{4}-\d{2}-\d{2}$/.test(next.date??""),
  "The draft does not contain the required approval fields. No command sent.");
 const payload={revision};
 if(phase==="save"){
  assert.ok(detail.canWrite&&!detail.canApprove,"Expected the Chef de projet's scoped WRITE without APPROVE.");
  assert.notEqual(record.reason,saveReason,"The recipe save already exists. Read the stored draft before any new command.");
  payload.content=next;
 }else{
  assert.ok(detail.canApprove,"Expected the Director's scoped APPROVE.");
  assert.ok(uuid.test(editorId)&&record.updated_by===editorId&&record.reason===saveReason,"The preceding exact save by NEXA writer is unavailable.");
 }
 return {record,command:{targetId:target.retex,requestId,operation:phase==="save"?"SAVE_PROJECT_RECORD":"VALIDATE_PROJECT_RECORD",
  reason:phase==="save"?saveReason:"Recette ADM-20 NEXA-004 — approbation du RETEX",payload}};
}

export function verifyNexaRetexReceipt(detail,plan,actorId){
 const record=exactRecord(detail);
 const saved=plan.command.operation==="SAVE_PROJECT_RECORD";
 assert.ok(uuid.test(actorId)&&record.document_id===plan.record.document_id&&record.version===plan.record.version&&
  record.revision===plan.record.revision+1&&record.updated_by===actorId&&record.reason===plan.command.reason&&
  record.status===(saved?"DRAFT":"VALIDATED")&&(saved?record.validated_by===null:record.validated_by===actorId),
  "The exact stored RETEX transition could not be confirmed.");
 assert.ok(isDeepStrictEqual(record.content,saved?plan.command.payload.content:plan.record.content),"The stored RETEX has unexpected content.");
 return {project:target.project,retex:target.retex,document:record.document_id,status:record.status,
  beforeRevision:plan.record.revision,revision:record.revision,requestId:plan.command.requestId};
}
