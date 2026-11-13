import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auditNavigationState,confirmAuditNavigation,auditRunQuestions,auditRunStep,auditRunSummaryTheme,auditThemeQuestionId,orderedAuditQuestions,readAuditCursor} from '../../src/lib/projects/auditNavigation.ts';
import {groupBusinessFormFields} from '../../src/lib/p6-ui/formSections.ts';
import {readFileSync} from 'node:fs';
test('full audit follows theme/question order without mutating input or answering anything',()=>{
 const themes=[{id:'b',display_order:2},{id:'a',display_order:1}];
 const questions=[{id:'q3',theme_id:'b',question_order:1},{id:'q2',theme_id:'a',question_order:2},{id:'q1',theme_id:'a',question_order:1}];
 const ordered=orderedAuditQuestions(themes,questions);
 assert.deepEqual(ordered.map(q=>q.id),['q1','q2','q3']);assert.equal(questions[0].id,'q3');
 const run=auditRunQuestions(ordered,[{question_id:'q2',answer:'na'}]);
 assert.deepEqual(run.map(q=>q.id),['q1','q3']);assert.equal(ordered.length,3);
});

test('full run pauses at theme boundaries, including the last theme, without implying completion',()=>{
 const questions=[{id:'q1',theme_id:'a'},{id:'q2',theme_id:'a'},{id:'q3',theme_id:'b'}];
 assert.equal(auditRunStep(questions,'q1').themeEnd,false);
 assert.equal(auditRunStep(questions,'q2').themeEnd,true);
 assert.equal(auditRunStep(questions,'q2').next?.id,'q3');
 assert.equal(auditRunStep(questions,'q3').themeEnd,true);
 assert.equal(auditRunStep(questions,'q3').next,undefined);
 assert.equal(auditRunStep(questions,'missing').themeEnd,false);
 const cursor=readAuditCursor(JSON.stringify({version:1,view:'run',runQuestionId:'q2',runSummaryThemeId:'a'}));
 assert.equal(cursor?.runSummaryThemeId,'a');assert.equal(cursor?.runQuestionId,'q2');
});
test('versioned navigation preserves the last full-run question separately from a summary visit',()=>{
 const cursor=readAuditCursor(JSON.stringify({version:1,view:'summary',themeId:'a',runQuestionId:'q2',answer:'yes',token:'not-kept'}));
 assert.equal(cursor?.runQuestionId,'q2');assert.equal(cursor?.view,'summary');assert.ok(!('answer'in cursor!));assert.ok(!('token'in cursor!));
 assert.equal(readAuditCursor('{broken'),null);assert.equal(readAuditCursor('{"version":2,"view":"run"}'),null);assert.equal(readAuditCursor('{"version":1,"view":"admin"}'),null);
});

test('an explicit question or theme overrides an unrelated persisted run summary',()=>{
 const cursor=readAuditCursor(JSON.stringify({version:1,view:'run',runSummaryThemeId:'a',runQuestionId:'q10'}));
 assert.equal(auditRunSummaryTheme(cursor),'a');
 assert.equal(auditRunSummaryTheme(cursor,'q10','a'),'a');
 assert.equal(auditRunSummaryTheme(cursor,'q11'),undefined);
 assert.equal(auditRunSummaryTheme(cursor,undefined,'b'),undefined);
 assert.equal(auditRunSummaryTheme(null,'q11'),undefined);
});
test('shared form grouping preserves every mutable field exactly once',()=>{
 const fields=['title','status','owner_name','planned_date','response_strategy','acceptance_criteria','source_reference','proof_reference','custom_business_field'].map(key=>({key}));
 const grouped=groupBusinessFormFields(fields),keys=grouped.flatMap(group=>group.fields.map(field=>field.key));
 assert.deepEqual([...keys].sort(),fields.map(f=>f.key).sort());assert.equal(new Set(keys).size,fields.length);assert.ok(grouped.length>=6);
});
test('an explicit theme opens no stale question drawer while the full-run resume remains intact',()=>{
 const cursor=readAuditCursor(JSON.stringify({version:1,view:'run',themeId:'a',questionId:'q2',runQuestionId:'q2'}));
 assert.equal(auditThemeQuestionId(cursor,undefined,'a'),undefined);
 assert.equal(auditThemeQuestionId(cursor,undefined,'b'),undefined);
 assert.equal(auditThemeQuestionId(cursor,'q3','b'),'q3');
 assert.equal(auditThemeQuestionId(cursor),'q2');
 assert.equal(cursor?.runQuestionId,'q2');
});
test('the legacy generic answer editor routes to the canonical audit workflow instead of a rejected save',()=>{
 const route=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts','utf8');
 const form=readFileSync('src/components/projects/ProjectEntityForm.tsx','utf8');
 assert.match(route,/body.table==='project_audit_responses'\)return responseError\('AUDIT_WORKFLOW_REQUIRED',400\)/);
 assert.match(form,/table==='project_audit_responses'\)return <GoldenDrawer/);
 assert.match(form,/Ouvrir l’évaluation d’audit/);
 assert.match(form,/questionId:row.question_id/);
});

test('mobile theme selection gets a full row instead of a narrow select between navigation buttons',()=>{
 const panel=readFileSync('src/components/quality/QualityTargetAuditPanel.tsx','utf8');
 assert.match(panel,/data-p6-audit-theme-navigation/);
 assert.match(panel,/order-first min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-auto/);
});

const auditForm=(dirty:boolean,busy=false)=>({dataset:{p6FormDirty:String(dirty)},getAttribute:(name:string)=>name==='aria-busy'?String(busy):null});

test('audit navigation blocks a save even when a different form already has an unsaved draft',()=>{
 assert.equal(auditNavigationState([]),'ready');
 assert.equal(auditNavigationState([auditForm(false),auditForm(true)]),'draft');
 assert.equal(auditNavigationState([auditForm(true),auditForm(false,true)]),'busy');
});

test('audit navigation keeps a draft on cancellation, resets after confirmation and rechecks busy before leaving',async()=>{
 const transitions:boolean[]=[];
 let state:ReturnType<typeof auditNavigationState>='draft';
 const read=()=>state;
 const navigate=(discard:boolean)=>transitions.push(discard);
 await confirmAuditNavigation(read,async()=>false,navigate);
 assert.deepEqual(transitions,[]);
 await confirmAuditNavigation(read,async()=>true,navigate);
 assert.deepEqual(transitions,[true]);
 await confirmAuditNavigation(read,async()=>{state='busy';return true;},navigate);
 await confirmAuditNavigation(read,async()=>{assert.fail('Busy forms must not prompt');},navigate);
 assert.deepEqual(transitions,[true]);
 state='ready';
 await confirmAuditNavigation(read,async()=>{assert.fail('Clean forms must not prompt');},navigate);
 assert.deepEqual(transitions,[true,false]);
});

test('the mounted Audit workspace guards both portal and inline drafts before changing scope, view or question',()=>{
 const workspace=readFileSync('src/components/quality/QualityTargetWorkspace.tsx','utf8');
 const panel=readFileSync('src/components/quality/QualityTargetAuditPanel.tsx','utf8');
 assert.match(workspace,/\[data-p6-audit-workspace\] \[data-p6-form\], \[data-p6-drawer\] \[data-p6-form\]/);
 assert.match(workspace,/guardNavigation\(\(\)=>replaceContext\(auditScopeChange\(key,value\)\)\)/);
 assert.match(workspace,/if\(next!==pageView\)guardNavigation\(\(\)=>navigate\(next\)\)/);
 assert.match(workspace,/key=\{`\$\{selected.id\}:\$\{formRevision\}`\}/);
 assert.match(workspace,/guardNavigation=\{guardNavigation\}/);
 assert.match(panel,/navigate=\(next:AuditCursor\)=>guardNavigation\(\(\)=>commit\(next\)\)/);
});
