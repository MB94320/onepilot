export const retentionDraftCategory=/^qa-[a-z0-9]+(?:-[a-z0-9]+)*$/;
export type RetentionDraft={category:string;basis:string;months:number;state:"draft"|"archived";revision:string};
export type RetentionDraftPage={drafts:RetentionDraft[];nextAfter:string|null};

const categoryAllowed=(value:unknown):value is string=>typeof value==="string"&&value.length<=120&&retentionDraftCategory.test(value);
const revisionAllowed=(value:unknown):value is string=>typeof value==="string"&&value.length<=40&&Number.isFinite(Date.parse(value));
const monthsAllowed=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=1&&value<=1200;
const basisAllowed=(value:unknown):value is string=>typeof value==="string"&&value.length>=2&&value.length<=240&&!/[\u0000-\u001f\u007f]/u.test(value);

export function projectRetentionDraft(raw:unknown):RetentionDraft|null{
 if(!raw||typeof raw!=="object")return null;
 const {category,basis,months,state,revision}=raw as Record<string,unknown>;
 if(!categoryAllowed(category)||!basisAllowed(basis)||!monthsAllowed(months)||!revisionAllowed(revision)||
    (state!=="draft"&&state!=="archived"))return null;
 return {category,basis,months,state,revision};
}

export function projectRetentionDraftPage(raw:unknown,after:string|null):RetentionDraftPage|null{
 if(!raw||typeof raw!=="object")return null;
 const {drafts,next_after}=raw as Record<string,unknown>;
 if(!Array.isArray(drafts)||drafts.length>50)return null;
 const rows:RetentionDraft[]=[];
 let previous=after;
 for(const rawDraft of drafts){
  const draft=projectRetentionDraft(rawDraft);
  if(!draft||draft.state!=="draft"||(previous!==null&&draft.category<=previous))return null;
  rows.push(draft);previous=draft.category;
 }
 if(next_after!==null&&(!categoryAllowed(next_after)||rows.length!==50||next_after!==previous))return null;
 return {drafts:rows,nextAfter:next_after};
}

export function retentionDraftCommand(form:FormData){
 const value=(key:string)=>{const entry=form.get(key);return typeof entry==="string"?entry.trim():"";};
 const action=value("action"),category=value("category"),basis=value("basis"),months=value("months"),revision=value("revision"),reason=value("reason");
 if((action!=="create"&&action!=="update"&&action!=="archive")||!categoryAllowed(category)||
    (action==="create"?revision!=="":!revisionAllowed(revision))||reason.length<12||reason.length>500||
    (action!=="archive"&&(!basisAllowed(basis)||!/^\d{1,4}$/.test(months)||!monthsAllowed(Number(months)))))return null;
 return {p_action:action,p_category:category,p_basis:action==="archive"?null:basis,
  p_months:action==="archive"?null:Number(months),p_revision:revision||null,p_reason:reason};
}
