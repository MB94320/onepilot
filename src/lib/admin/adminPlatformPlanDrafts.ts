export const planDraftCode=/^qa-draft-[a-z0-9]+(?:-[a-z0-9]+)*$/;
export type PlatformPlanDraft={code:string;name:string;description:string|null;status:"draft"|"archived";revision:string};
export type PlatformPlanDraftPage={drafts:PlatformPlanDraft[];nextAfter:string|null};

const codeAllowed=(code:unknown):code is string=>typeof code==="string"&&code.length<=64&&planDraftCode.test(code);
const revisionAllowed=(revision:unknown):revision is string=>typeof revision==="string"&&revision.length<=40&&Number.isFinite(Date.parse(revision));

export function platformPlanDraft(value:unknown):PlatformPlanDraft|null{
 if(!value||typeof value!=="object")return null;
 const {code,name,description,status,revision}=value as Record<string,unknown>;
 if(!codeAllowed(code)||typeof name!=="string"||name.length<2||name.length>120||
    (description!==null&&(typeof description!=="string"||description.length>500))||
    (status!=="draft"&&status!=="archived")||!revisionAllowed(revision))return null;
 return {code,name,description,status,revision};
}

export function platformPlanDraftPage(value:unknown,after:string|null):PlatformPlanDraftPage|null{
 if(!value||typeof value!=="object")return null;
 const row=value as Record<string,unknown>;
 if(!Array.isArray(row.drafts)||row.drafts.length>50)return null;
 const drafts:PlatformPlanDraft[]=[];
 let previous=after;
 for(const raw of row.drafts){
  const draft=platformPlanDraft(raw);
  if(!draft||draft.status!=="draft"||(previous!==null&&draft.code<=previous))return null;
  drafts.push(draft);previous=draft.code;
 }
 if(row.next_after!==null&&(!codeAllowed(row.next_after)||drafts.length!==50||row.next_after!==previous))return null;
 return {drafts,nextAfter:row.next_after};
}

export function parsePlatformPlanDraftCommand(form:FormData){
 const value=(key:string)=>{const entry=form.get(key);return typeof entry==="string"?entry.trim():"";};
 const action=value("action"),code=value("code"),name=value("name"),description=value("description"),
   revision=value("revision"),reason=value("reason");
 if((action!=="create"&&action!=="update"&&action!=="archive")||!codeAllowed(code)||reason.length<12||reason.length>500||
    (action==="create"?revision!=="":!revisionAllowed(revision))||
    (action!=="archive"&&(name.length<2||name.length>120||/[\u0000-\u001f\u007f]/u.test(name)||description.length>500)))return null;
 return {p_action:action,p_code:code,p_name:action==="archive"?null:name,
  p_description:action==="archive"?null:description||null,p_expected_revision:revision||null,p_reason:reason};
}
