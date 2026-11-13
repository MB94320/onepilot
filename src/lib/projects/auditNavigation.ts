type Row=Record<string,unknown>;
export const auditWorkspaceViews=[{key:'summary',label:'Synthèse'},{key:'theme',label:'Auditer un thème'},{key:'run',label:'Audit complet'},{key:'register',label:'Questions / registre'},{key:'analyses',label:'Comparaison des thèmes'},{key:'charts',label:'Graphiques'},{key:'actions',label:'Actions & NC'},{key:'history',label:'Historique'}] as const;
export type AuditWorkspaceView=typeof auditWorkspaceViews[number]['key'];
export type AuditCursor={version:1;view:AuditWorkspaceView;themeId?:string;questionId?:string;runQuestionId?:string;runSummaryThemeId?:string};

export function auditNavigationState(forms:Iterable<Pick<HTMLFormElement,'dataset'|'getAttribute'>>){
 let hasDraft=false;
 for(const form of forms){
  if(form.getAttribute('aria-busy')==='true')return 'busy';
  if(form.dataset.p6FormDirty==='true')hasDraft=true;
 }
 return hasDraft?'draft':'ready';
}

export async function confirmAuditNavigation(read:()=>ReturnType<typeof auditNavigationState>,confirm:()=>Promise<boolean>,navigate:(discardDraft:boolean)=>void){
 const state=read();
 if(state==='ready')navigate(false);
 if(state==='draft'&&await confirm()&&read()!=='busy')navigate(true);
}
/** A theme deep link opens its workspace, not a question remembered from a
 * different visit/run. Explicit question links and bare-link resume still work. */
export function auditThemeQuestionId(cursor:AuditCursor|null,questionId?:string,themeId?:string){
 return questionId??(themeId?undefined:cursor?.questionId);
}
/** Explicit deep links take priority over an unrelated saved end-of-theme checkpoint. */
export function auditRunSummaryTheme(cursor:AuditCursor|null,questionId?:string,themeId?:string){
 if(!cursor?.runSummaryThemeId)return undefined;
 if(questionId&&questionId!==cursor.runQuestionId)return undefined;
 if(themeId&&themeId!==cursor.runSummaryThemeId)return undefined;
 return cursor.runSummaryThemeId;
}
export function readAuditCursor(raw:string):AuditCursor|null{
 try{const value=JSON.parse(raw);return value.version===1&&auditWorkspaceViews.some(v=>v.key===value.view)?{version:1,view:value.view,themeId:typeof value.themeId==='string'?value.themeId:undefined,questionId:typeof value.questionId==='string'?value.questionId:undefined,runQuestionId:typeof value.runQuestionId==='string'?value.runQuestionId:undefined,runSummaryThemeId:typeof value.runSummaryThemeId==='string'?value.runSummaryThemeId:undefined}:null;}catch{return null;}
}
export function orderedAuditQuestions(themes:readonly Row[],questions:readonly Row[]){
 const order=new Map(themes.map(t=>[String(t.id),Number(t.display_order)]));
 return questions.filter(q=>order.has(String(q.theme_id))).slice().sort((a,b)=>(order.get(String(a.theme_id))??0)-(order.get(String(b.theme_id))??0)||Number(a.question_order??0)-Number(b.question_order??0)||String(a.code).localeCompare(String(b.code)));
}
/** NA is not silently reevaluated. It remains accessible from the theme/complete register. */
export function auditRunQuestions(questions:readonly Row[],responses:readonly Row[]){
 const excluded=new Set(responses.filter(r=>r.answer==='na'&&!r.archived_at).map(r=>r.question_id));
 return questions.filter(q=>!excluded.has(q.id));
}

/** A theme boundary is a navigation checkpoint, never a business validation. */
export function auditRunStep(questions:readonly Row[],questionId:unknown){
 const index=questions.findIndex(q=>q.id===questionId),current=questions[index],next=index<0?undefined:questions[index+1];
 return {index,next,themeEnd:Boolean(current&&(!next||next.theme_id!==current.theme_id))};
}
