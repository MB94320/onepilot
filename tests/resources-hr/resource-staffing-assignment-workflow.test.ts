import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {setImmediate as waitForRead} from 'node:timers/promises';
import React from 'react';
import ts from 'typescript';
import * as staffing from '../../src/lib/hr/resourceStaffing.ts';
import * as navigation from '../../src/lib/hr/staffingRecordNavigation.ts';
import * as candidates from '../../src/lib/hr/resourceStaffingCandidates.ts';
import * as formatters from '../../src/lib/p6-ui/formatters.ts';
import {staffingAllocationPercent,staffingAssignmentAuthorityIssue,staffingAssignmentPeriodIssue,staffingAssignmentReceiptHref,staffingAssignmentValidationRequired,staffingAssignmentWriteMatches} from '../../src/lib/hr/resourceStaffing.ts';
import {staffingAssignmentTimeHref,staffingNeedHref,staffingTimeContext} from '../../src/lib/hr/staffingRecordNavigation.ts';
import {staffingAssignmentCopy,staffingAssignmentError} from '../../src/lib/hr/staffingAssignmentCopy.ts';

import {missingResourceRpc} from '../../src/lib/hr/resourceSourceCompatibility.ts';

const source=readFileSync('src/components/hr/ResourceStaffingAssignments.tsx','utf8');

test('assignment workflow reads the need status and offers only actionable needs for the selected project',()=>{
 assert.match(source,/select\('id,title,project_id,staffing_status,start_date,end_date,requested_function_id'\)/);
 assert.match(source,/n\.project_id===form\.project&&\(n\.id===row\?\.staffing_need_id\|\|\['open','partially_staffed'\]\.includes\(n\.staffing_status\)\)/);
});

test('a linked need provides initial dates and a saved assignment reopens its authorized detail',()=>{
 assert.match(source,/visibleStaffingNeed\(data\.needs,staffingRecordId\(initialNeedId\),staffingRecordId\(initialProjectId\)\)/);
 assert.match(source,/start:row\?\.start_date\?\?initialNeed\?\.start_date/);
 assert.match(source,/end:row\?\.end_date\?\?initialNeed\?\.end_date/);
 assert.match(source,/await onSaved\(result\.data\[0\]\)/);
 assert.match(source,/!refreshed\.isError\?staffingAssignmentInRegister\(confirmed,refreshed\.data\?\.rows\?\?\[\]\):null/);
 assert.match(source,/readOnly&&<div[^\n]+detailCapacityHref&&<Link href=\{detailCapacityHref\}/);
});


test('the exact need prefills its active role, rejects a stale role and saves the same assignment into Time context',async()=>{
 const orgId='asteria',organizationId='tenant-a';
 const projectId='22222222-2222-4222-8222-222222222222',needId='11111111-1111-4111-8111-111111111111';
 const employeeId='33333333-3333-4333-8333-333333333333',roleId='44444444-4444-4444-8444-444444444444';
 const alternate='55555555-5555-4555-8555-555555555555',recordId='66666666-6666-4666-8666-666666666666';
 const need={id:needId,title:'Integration specialist',project_id:projectId,staffing_status:'open',start_date:'2026-11-18',end_date:'2026-11-20',requested_function_id:roleId};
 const fallbackRole={id:alternate,name:'Support specialist'},requested={id:roleId,name:'Integration specialist'};
 const needHref=staffingNeedHref(orgId,need,'assignments',new URLSearchParams());
 assert.ok(needHref);
 const search=new URL(needHref,'https://local.test').searchParams;
 const copy=staffingAssignmentCopy('EN');
 const capabilities={canRead:true,canWrite:true,canExport:false,canValidate:false};
 let canRead=true,canWrite=true,isFetching=false,changed=0,enabled=false;
 const writes:Record<string,unknown>[]=[];
 const edits:Record<string,unknown>[]=[];
 const editReads:Record<string,unknown>[]=[];
 let persistedEdit:Record<string,unknown>|null=null,editReadAvailable=false;
 let data={
  rows:[] as Record<string,unknown>[],
  people:[{id:employeeId,full_name:'Staff member',employee_number:'E-1',is_active:true,employment_status:'active'}],
  projects:[{id:projectId,code:'AST-042',name:'Atlas'}],roles:[requested,fallbackRole],needs:[need],
 };
 const shell=()=>null,button=()=>null,tableStub=()=>null;
 type Props=React.PropsWithChildren<{
  afterForm?:React.ReactNode;value?:string;label?:string;disabled?:boolean;valid?:boolean;readOnly?:boolean;disabledReason?:string;href?:string;
  onClick?:()=>void;onEdit?:()=>void;actions?:(row:Record<string,unknown>)=>React.ReactNode;onChange?:(event:{target:{value:string}})=>void;onSubmit?:(event:{preventDefault:()=>void})=>Promise<void>;
 }>;
 type Store={states:unknown[];refs:{current:unknown}[]};
 const parent:Store={states:[],refs:[]},drawer:Store={states:[],refs:[]};
 let active=parent,stateIndex=0,refIndex=0;
 const deps:Record<string,unknown>={
  react:{
   useState(initial:unknown){
    const index=stateIndex++,states=active.states;
    if(!(index in states))states[index]=typeof initial==='function'?initial():initial;
    return [states[index],(next:unknown)=>{states[index]=typeof next==='function'?next(states[index]):next;}];
   },
   useRef(current:unknown){const index=refIndex++;return active.refs[index]??(active.refs[index]={current});},
  },
  'next/link':{default:()=>null},'next/navigation':{useSearchParams:()=>search},
  './ResourceFormShell':{ResourceFormShell:shell},'./ResourceDataTable':{ResourceDataTable:tableStub},
  './ResourceCapabilities':{useResourceCapabilities:()=>({...capabilities,canRead,canWrite})},'./ResourceAuditPanel':{ResourceAuditPanel:()=>null},
  './HrReferenceUi':{hrInputClassName:'input',hrSelectClassName:'select'},
  '@tanstack/react-query':{
   useQuery(options:{enabled:boolean}){
    enabled=options.enabled;
    return {data,isSuccess:true,isFetching,isLoading:false,isPlaceholderData:false,isError:false,refetch:async()=>({data,isError:false})};
   },
   useQueryClient:()=>({invalidateQueries:async()=>{}}),
  },
  '@/lib/hr/staffingAssignmentRead':{
   async readStaffingAssignmentPage(_db:unknown,scope:{organizationId:string;projectId:string;employeeId:string;assignmentId:string}){
    editReads.push({organization_id:scope.organizationId,project_id:scope.projectId,employee_id:scope.employeeId,id:scope.assignmentId});
    return editReadAvailable?{data:persistedEdit?[persistedEdit]:[],error:null}:{data:null,error:{code:'NETWORK'}};
   },
  },
  '@/lib/supabase/client':{createClient:()=>({
   async rpc(name:string,args:{p_id:string;p_organization_id:string;p_expected_updated_at:string|null;p_values:Record<string,unknown>}){
    assert.equal(name,'p6one_hr_staffing_assignment_write');
    assert.equal(args.p_organization_id,organizationId);
    if(args.p_expected_updated_at){
     edits.push({id:args.p_id,updated_at:args.p_expected_updated_at,...args.p_values});
     persistedEdit={id:args.p_id,...args.p_values,updated_at:'2026-11-18T13:00:00.000001Z'};
     return {data:null,error:{code:'NETWORK'},status:503};
    }
    const row={...args.p_values,id:args.p_id};
    writes.push(row);
    const confirmed={...row,updated_at:'2026-11-18T13:00:00Z'};
    data={...data,rows:[confirmed]};
    return {data:confirmed,error:null,status:200};
   },from(table:string){
   assert.equal(table,'project_staffing_assignments');
   return {
    insert(row:Record<string,unknown>){
     writes.push(row);
     return {select:async()=>{const confirmed={...row,updated_at:'2026-11-18T13:00:00Z'};data={...data,rows:[confirmed]};return {data:[confirmed],error:null};}};
    },
    update(values:Record<string,unknown>){
     const scope:Record<string,unknown>={};
     const query={eq(key:string,value:unknown){scope[key]=value;return query;},async select(){
      edits.push({...scope,...values});
      persistedEdit={id:recordId,...values,updated_at:'2026-11-18T13:00:00.000001Z'};
      return {data:null,error:{code:'NETWORK'},status:503};
     }};
     return query;
    },
    select(){
     const scope:Record<string,unknown>={};
     const query={eq(key:string,value:unknown){scope[key]=value;return query;},async maybeSingle(){
      editReads.push(scope);
      return editReadAvailable?{data:persistedEdit,error:null}:{data:null,error:{code:'NETWORK'}};
     }};
     return query;
    },
   };
  }})},
  '@/components/p6/P6DateInput':{P6DateInput:()=>null},
  '@/components/p6/P6Primitives':{P6ActionMenu:()=>null,P6Button:button,P6EmptyState:()=>null,P6PageActions:()=>null,P6SemanticBadge:()=>null},
  '@/components/p6/useWorkspaceQuery':{useWorkspaceQuery:()=>[Object.fromEntries(search),(updates:Record<string,string>)=>{
   for(const [key,value] of Object.entries(updates))if(value)search.set(key,value);else search.delete(key);
  }]},
  '@/components/p6/p6SelectorLanguage':{useP6SelectorLanguage:()=>'EN'},
  '@/components/p6/P6TenantContext':{useP6Tenant:()=>({active:{id:organizationId,slug:orgId},loading:false,switching:false,error:false,allowedModules:['resources']})},
  '@/components/golden/GoldenPage':{},'@/lib/business/taxonomies':{},
  '@/lib/p6-ui/formatters':formatters,'@/lib/hr/resourceStaffing':staffing,
  '@/lib/hr/resourceSourceCompatibility':{missingResourceRpc},
  '@/lib/hr/staffingAssignmentCopy':{staffingAssignmentCopy,staffingAssignmentError},
  '@/lib/hr/staffingRecordNavigation':navigation,'@/lib/hr/resourceStaffingCandidates':candidates,
 };
 const compilerOptions={module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022};
 const {outputText}=ts.transpileModule(source,{compilerOptions});
 const require=createRequire(import.meta.url);
 const component={} as typeof import('../../src/components/hr/ResourceStaffingAssignments');
 new Function('require','exports','crypto',outputText)((name:string)=>deps[name]??require(name),component,{randomUUID:()=>recordId});
 function render<P>(fn:(props:P)=>React.ReactNode,props:P,store:Store){
  active=store;stateIndex=0;refIndex=0;
  const root=fn(props);
  const elements:React.ReactElement<Props>[]=[];
  function visit(node:React.ReactNode){
   if(!React.isValidElement<Props>(node))return;
   elements.push(node);
   React.Children.forEach(node.props.children,visit);
   React.Children.forEach(node.props.afterForm,visit);
  }
  visit(root);
  return elements;
 }
 const registry=()=>render(component.ResourceStaffingAssignments,{orgId,organizationId,employeeId,projectId,onChanged:()=>{changed++;}},parent);
 const panel=()=>registry().find(element=>typeof element.type==='function'&&element.type.name==='AssignmentForm');
 function form(){
  const editor=panel();
  assert.ok(editor&&typeof editor.type==='function');
  return render(editor.type as (props:Props)=>React.ReactNode,editor.props,drawer);
 }
 isFetching=true;
 assert.equal(registry().find(element=>element.type===button&&element.props.children===copy.create)?.props.disabled,true);
 isFetching=false;
 const create=registry().find(element=>element.type===button&&element.props.children===copy.create);
 assert.ok(create);
 assert.equal(create.props.disabled,false);
 create.props.onClick?.();
 const controls=form();
 const role=controls.find(element=>element.type==='select'&&element.props.value===roleId);
 assert.ok(role);
 assert.equal(controls.find(element=>element.type===shell)?.props.valid,false);
 role.props.onChange?.({target:{value:alternate}});
 const apply=form().find(element=>element.type===button&&element.props.children===copy.useRequestedRole);
 assert.ok(apply);
 apply.props.onClick?.();
 assert.ok(form().some(element=>element.type==='select'&&element.props.value===roleId));
 function setField(label:string,value:string){
  const labelElement=form().find(node=>node.type==='label'&&React.Children.toArray(node.props.children).some(child=>React.isValidElement<Props>(child)&&child.props.children===label));
  assert.ok(labelElement);
  const field=React.Children.toArray(labelElement.props.children).find(child=>React.isValidElement<Props>(child)&&child.props.onChange) as React.ReactElement<Props>|undefined;
  assert.ok(field);
  field.props.onChange?.({target:{value}});
 }
 setField(copy.hours,'12');
 setField(copy.percent,'50');
 setField(copy.reason,'Cover the authorized project need');
 data={...data,roles:[fallbackRole]};
 const rejected=form().find(element=>element.type===shell);
 assert.equal(rejected?.props.disabledReason,copy.roleUnavailable);
 await rejected?.props.onSubmit?.({preventDefault(){}});
 assert.equal(writes.length,0);
 data={...data,roles:[requested,fallbackRole]};
 canWrite=false;
 assert.equal(panel(),undefined);
 assert.equal(writes.length,0);
 canWrite=true;
 const allowed=form().find(element=>element.type===shell);
 assert.equal(allowed?.props.valid,true);
 await allowed?.props.onSubmit?.({preventDefault(){}});
 assert.equal(changed,1);
 assert.deepEqual(writes,[{id:recordId,organization_id:organizationId,employee_id:employeeId,project_id:projectId,staffing_need_id:needId,function_id:roleId,start_date:need.start_date,end_date:need.end_date,planned_hours:12,allocation_percent:0.5,assignment_status:'planned',assignment_reason:'Cover the authorized project need'}]);
 assert.equal(search.get('staffingAssignmentId'),recordId);
 const time=form().find(node=>node.props.children===copy.openTime)?.props.href;
 assert.ok(time);
 const target=new URL(time,'https://local.test');
 assert.equal(target.pathname,'/asteria/rh/temps-activites');
 assert.equal(target.searchParams.get('timeAssignmentId'),recordId);
 assert.equal(target.searchParams.get('project'),'project:'+projectId);

 const menu=registry().find(node=>node.type===tableStub)?.props.actions?.(data.rows[0]);
 assert.ok(React.isValidElement<Props>(menu)&&menu.props.onEdit);
 menu.props.onEdit();
 drawer.states.length=0;drawer.refs.length=0;
 setField(copy.hours,'14');
 setField(copy.reason,'Confirm the revised allocation');
 const editable=form().find(node=>node.type===shell);
 assert.equal(editable?.props.valid,true);
 await editable?.props.onSubmit?.({preventDefault(){}});
 assert.equal(edits.length,1);
 assert.deepEqual(editReads,[{organization_id:organizationId,project_id:projectId,employee_id:employeeId,id:recordId}]);
 assert.equal(edits[0].updated_at,'2026-11-18T13:00:00Z');
 assert.equal(form().find(node=>node.type===shell)?.props.readOnly,true);
 await form().find(node=>node.type===shell)?.props.onSubmit?.({preventDefault(){}});
 assert.equal(edits.length,1);

 // READ remains enough to verify an already submitted change. The register double still has the stale snapshot.
 canWrite=false;
 editReadAvailable=true;
 const readAgain=form().find(node=>node.props.children===copy.verifyEdit);
 assert.ok(readAgain?.props.onClick);
 readAgain.props.onClick();
 await waitForRead();
 assert.equal(edits.length,1);
 assert.equal(editReads.length,2);
 assert.equal(changed,2);
 const receipt=registry().find(node=>node.props.children===copy.receiptOpen)?.props.href;
 assert.ok(receipt);
 const receiptUrl=new URL(receipt,'https://local.test');
 assert.equal(receiptUrl.searchParams.get('staffingAssignmentId'),recordId);
 assert.equal(receiptUrl.searchParams.get('charge_from'),need.start_date);
 assert.equal(receiptUrl.searchParams.get('charge_to'),need.end_date);
 assert.equal(panel(),undefined);
 search.append('staffingNeedScope',needId);
 assert.equal(panel(),undefined);
 assert.equal(enabled,false);
 search.set('staffingNeedScope',needId);
 canRead=false;
 assert.equal(panel(),undefined);
 assert.equal(enabled,false);
 assert.equal(writes.length,1);
});

test('the role reference rejects missing, unrelated and duplicate canonical identities',()=>{
 const roleId='44444444-4444-4444-8444-444444444444';
 assert.equal(staffing.staffingAssignmentFunctionId(roleId,[{id:roleId}]),roleId);
 assert.equal(staffing.staffingAssignmentFunctionId(roleId,[]),null);
 assert.equal(staffing.staffingAssignmentFunctionId(roleId,[{id:roleId},{id:roleId}]),null);
 assert.equal(staffing.staffingAssignmentFunctionId('unrelated',[{id:roleId}]),null);
 const needs=readFileSync('src/components/hr/ResourceStaffingNeeds.tsx','utf8');
 assert.match(needs,/assignmentsHref=canReadReceipt&&query\.isSuccess&&!query\.isFetching&&!query\.isPlaceholderData&&activeNeed/);
 assert.match(needs,/needValues=search\.getAll\('staffingNeedId'\)/);
});

test('a saved assignment outside the original dates resumes the linked need and exact Time perimeter',()=>{
 const org='nexa-conseil';
 const need={id:'11111111-1111-4111-8111-111111111111',project_id:'22222222-2222-4222-8222-222222222222'};
 const employee='33333333-3333-4333-8333-333333333333',id='44444444-4444-4444-8444-444444444444';
 const receipt={id,employee_id:employee,project_id:need.project_id,staffing_need_id:need.id,start_date:'2026-12-03',end_date:'2026-12-08'};
 const base='https://onepilot.invalid';
 const previous=staffingNeedHref(org,need,'assignments',new URLSearchParams({
  charge_period:'custom',charge_from:'2026-11-02',charge_to:'2026-11-06',charge_scale:'week',charge_search:'Projet',charge_status:'active',charge_client:'older-client',charge_site:'older-site',charge_department:'older-department',capacityAssignmentId:id,
 }));
 assert.ok(previous);
 const origin=new URL(previous,base);
 const href=staffingAssignmentReceiptHref(org,receipt,origin.searchParams);
 assert.ok(href);
 const exact=new URL(href,base);
 assert.equal(exact.pathname,'/nexa-conseil/rh/charge');
 assert.equal(exact.searchParams.get('staffingNeedScope'),need.id);
 assert.equal(exact.searchParams.get('projectId'),need.project_id);
 assert.equal(exact.searchParams.get('charge_resource'),employee);
 assert.equal(exact.searchParams.get('charge_from'),receipt.start_date);
 assert.equal(exact.searchParams.get('charge_to'),receipt.end_date);
 for(const key of ['charge_search','charge_status','charge_client','charge_site','charge_department']){
  assert.equal(exact.searchParams.has(key),false);
 }
 assert.equal(exact.searchParams.get('charge_scale'),'week');
 assert.equal(exact.searchParams.get('staffingAssignmentId'),id);
 assert.equal(exact.searchParams.has('capacityAssignmentId'),false);
 const timeHref=staffingAssignmentTimeHref(org,receipt,exact.searchParams);
 assert.ok(timeHref);
 const time=new URL(timeHref,base);
 const filters=Object.fromEntries(time.searchParams) as Parameters<typeof staffingTimeContext>[1];
 assert.equal(staffingTimeContext(org,filters,[],time.searchParams),null);
 const verified=staffingTimeContext(org,filters,[{...receipt,assignment_status:'planned'}],time.searchParams);
 assert.ok(verified);
 assert.deepEqual(Object.fromEntries(new URL(verified.returnHref,base).searchParams),Object.fromEntries(exact.searchParams));
 assert.equal(staffingAssignmentReceiptHref(org,{...receipt,id:'invalid'},origin.searchParams),null);
 assert.equal(staffingAssignmentReceiptHref(org,{...receipt,project_id:''},origin.searchParams),null);
 assert.equal(staffingAssignmentReceiptHref(org,{...receipt,staffing_need_id:'invalid'},origin.searchParams),null);
 assert.equal(staffingAssignmentReceiptHref(org,{...receipt,end_date:'2026-12-02'},origin.searchParams),null);
 const unlinked=staffingAssignmentReceiptHref(org,{...receipt,staffing_need_id:null},origin.searchParams);
 assert.ok(unlinked);
 assert.equal(new URL(unlinked,base).searchParams.has('staffingNeedScope'),false);
 const dayScale=new URLSearchParams('charge_scale=day');
 const multiyear=staffingAssignmentReceiptHref(org,{...receipt,end_date:'2028-12-03'},dayScale);
 assert.ok(multiyear);
 assert.equal(new URL(multiyear,base).searchParams.get('charge_scale'),'week');
 const beyondAnalysis=staffingAssignmentReceiptHref(org,{...receipt,end_date:'2030-12-03'},dayScale);
 assert.ok(beyondAnalysis);
 const broad=new URL(beyondAnalysis,base).searchParams;
 assert.equal(broad.get('staffingAssignmentId'),id);
 assert.equal(broad.get('charge_resource'),employee);
 assert.equal(broad.has('charge_period'),false);
 assert.match(source,/href:persisted\?null:staffingAssignmentReceiptHref\(orgId,confirmed,params\)/);
 assert.match(source,/result\.data\?\.length!==1\|\|result\.data\[0\]\.id!==id/);
});

test('editing requires the exact new revision and register reopens only the version matched by the receipt',()=>{
 const values={organization_id:'org',employee_id:'employee',project_id:'project',staffing_need_id:null,
  function_id:'role',start_date:'2026-11-02',end_date:'2026-11-06',planned_hours:14,
  allocation_percent:.5,assignment_status:'planned',assignment_reason:'Revised allocation'};
 const id='11111111-1111-4111-8111-111111111111';
 const original={...values,id,updated_at:'2026-11-16T11:00:00.000123Z'};
 const saved={...original,updated_at:'2026-11-16T11:00:00.000124+00:00'};
 const attempt={id,values,expectedUpdatedAt:original.updated_at};
 assert.equal(staffing.staffingAssignmentEditMatches(attempt,saved),true);
 for(const invalid of [original,{...saved,organization_id:'other'},{...saved,project_id:'other'},
  {...saved,employee_id:'other'},{...saved,planned_hours:0},{...saved,updated_at:'unreadable'},null]){
  assert.equal(staffing.staffingAssignmentEditMatches(attempt,invalid),false);
 }
 assert.equal(staffing.staffingAssignmentInRegister(saved,[saved]),saved);
 for(const rows of [[original],[saved,saved],[saved,original],[{...saved,assignment_status:'cancelled'}],[]]){
  assert.equal(staffing.staffingAssignmentInRegister(saved,rows),null);
 }
 assert.match(source,/if\(unconfirmedEdit\|\|!canReadEdit\)return/);
 const retry=source.slice(source.indexOf('async function verifyEditOnly('),source.indexOf('async function save('));
 assert.match(retry,/await verifyEdit\(unconfirmedEdit\)/);
 assert.doesNotMatch(retry,/\.update\(|\.insert\(/);
});

test('retrying an uncertain creation keeps the attempt ID and confirms only the same scoped write',()=>{
 const values={organization_id:'org',employee_id:'employee',project_id:'project',staffing_need_id:null,
  function_id:'role',start_date:'2026-11-02',end_date:'2026-11-06',planned_hours:30,
  allocation_percent:.8,assignment_status:'planned',assignment_reason:'Delivery'};
 assert.equal(staffingAssignmentWriteMatches(values,{...values}),true);
 for(const [field,different] of Object.entries(values)){
  const other=typeof different==='number'?different+.01:'different';
  assert.equal(staffingAssignmentWriteMatches(values,{...values,[field]:other}),false,field);
 }
 assert.match(source,/id=row\?\.id\?\?previous\?\.id\?\?crypto\.randomUUID\(\)/);
 assert.match(source,/if\(previous\)\{[\s\S]+existing\.error\)\{setError\(copy\.resultUncertain\);return;\}/);
 assert.match(source,/readStaffingAssignmentPage<Assignment>\(db,\{\s*organizationId,projectId:payload\.project_id,employeeId:payload\.employee_id,assignmentId:previous\.id,/);
 assert.match(source,/returned\.id!==previous\.id\|\|!staffingAssignmentWriteMatches\(previous\.values,returned\)/);
 assert.match(source,/if\(!row\)unconfirmedCreate\.current=\{id,values:payload\}/);
 assert.match(source,/db\.rpc\('p6one_hr_staffing_assignment_write' as never/);
 assert.match(source,/missingResourceRpc\(command\.error,'p6one_hr_staffing_assignment_write'\)[\s\S]*?insert\(\{\.\.\.payload,id\}\)/);
 assert.match(source,/!row&&\(result\.status===0\|\|result\.status>=500\)/);
 assert.match(source,/staffingAssignmentError\(copy,result\.error\)/);
 assert.doesNotMatch(source,/\.upsert\(/);
 for(const language of ['FR','EN']){
  const copy=staffingAssignmentCopy(language);
  assert.notEqual(copy.resultUncertain,copy.restoreAttempt);
 }
});

test('changing project cannot retain a staffing need from another project',()=>{
 assert.match(source,/need:data\.needs\.some\(need=>need\.id===current\.need&&need\.project_id===e\.target\.value\)\?current\.need:''/);
 assert.match(source,/linkedNeed=visibleStaffingNeed\(data\.needs,staffingRecordId\(form\.need\),staffingRecordId\(form\.project\)\)/);
 assert.match(source,/form\.need&&!linkedNeed \? copy\.wrongProject/);
});

test('linked staffing need validates inclusive bounds and status before the existing write',()=>{
 const need={start_date:'2026-11-02',end_date:'2026-12-15',staffing_status:'open'};
 assert.equal(staffingAssignmentPeriodIssue('2026-11-02','2026-12-15','planned',need),undefined);
 assert.equal(staffingAssignmentPeriodIssue('2026-11-01','2026-12-15','planned',need),'needPeriodMismatch');
 assert.equal(staffingAssignmentPeriodIssue('2026-11-02','2026-12-16','planned',need),'needPeriodMismatch');
 assert.equal(staffingAssignmentPeriodIssue('2026-11-09','2026-12-01','active',{...need,staffing_status:'closed'}),'needNotOngoing');
 assert.equal(staffingAssignmentPeriodIssue('2026-11-09','2026-12-01','completed',{...need,staffing_status:'closed'}),undefined);
 assert.equal(staffingAssignmentPeriodIssue('2026-11-02','2026-12-15','confirmed',{...need,staffing_status:'staffed'}),undefined);
 assert.equal(staffingAssignmentPeriodIssue('2026-02-30','2026-12-15','planned'),'dates');
 assert.equal(staffingAssignmentPeriodIssue('2026-12-16','2026-11-01','planned'),'dates');
 assert.equal(staffingAssignmentPeriodIssue('2026-11-01','2050-01-01','planned'),'dates');
 assert.match(source,/staffingAssignmentPeriodIssue\(form\.start,form\.end,form\.status,linkedNeed\)/);
 assert.match(source,/periodIssue \? copy\[periodIssue\]/);
 assert.match(source,/if\(readOnly\|\|pending\.current\|\|!dirty\|\|validationIssue\)return/);
 assert.match(source,/start:linkedNeed\.start_date,end:linkedNeed\.end_date/);
 assert.match(source,/resetKey=\{dateReset\}/);
 assert.match(source,/onClick=\{applyNeedDates\}/);
});

test('a newly changed need refreshes the references and reports the business reason in both languages',()=>{
 for(const locale of ['FR','EN']){
  const copy=staffingAssignmentCopy(locale);
  assert.equal(staffingAssignmentError(copy,{message:'RH_ASSIGNMENT_NEED_PERIOD_DENIED',code:'42501'}),copy.errors.RH_ASSIGNMENT_NEED_PERIOD_DENIED);
  assert.notEqual(copy.errors.RH_ASSIGNMENT_NEED_PERIOD_DENIED,copy.denied);
 }
 assert.match(source,/result\.error\.message==='RH_ASSIGNMENT_NEED_PERIOD_DENIED'\)onNeedConflict\(\)/);
 assert.match(source,/onNeedConflict=\{\(\)=>void query\.refetch\(\)\}/);
 assert.match(source,/canKeepCreateForm=capabilities\.canWrite&&Boolean\(data&&scopeAvailable&&scopedProjectAvailable\)/);
 assert.match(source,/activeSelection!==null\|\|canKeepCreateForm/);
 assert.match(source,/scopeIssue=\{candidateForm&&!candidateReady\?[^}]+:activeSelection===null&&!canCreateInScope\?createDisabledReason:undefined\}/);
 assert.match(source,/validationIssue = scopeIssue \?\?/);
});

test('assignment writes remain tenant-scoped and concurrency guarded',()=>{
 assert.match(source,/eq\('organization_id',organizationId\)\.eq\('id',row\.id\)\.eq\('updated_at',row\.updated_at\)/);
 assert.match(source,/result\.data\?\.length!==1/);
});

test('assignment detail returns to a linked need only when that need is visible in the same project',()=>{
 assert.match(source,/needForAssignment=\(row:Assignment\)=>visibleStaffingNeed\(data\?\.needs\?\?\[\],staffingRecordId\(row\.staffing_need_id\),staffingRecordId\(row\.project_id\)\)/);
 assert.match(source,/detailNeedHref=detailNeed\?staffingNeedHref\(orgId,detailNeed,'needs',params\):null/);
 assert.match(source,/readOnly&&<div[^>]+>\{detailNeedHref&&<Link href=\{detailNeedHref\}/);
 assert.match(source,/r\.staffing_need_id\?needForAssignment\(r\)\?\.title\?\?copy\.needUnavailable:copy\.unlinked/);
});

test('assignment copy preserves canonical status and error codes in both languages',()=>{
 const fr=staffingAssignmentCopy('FR'),en=staffingAssignmentCopy('EN');
 assert.equal(staffingAssignmentCopy('ES'),fr);
 assert.deepEqual(Object.keys(fr.statuses),Object.keys(en.statuses));
 assert.equal(fr.statuses.confirmed,'Confirmée');
 assert.equal(en.statuses.confirmed,'Confirmed');
 assert.equal(staffingAssignmentError(en,{message:'RH_ASSIGNMENT_OUTSIDE_CONTRACT'}),en.errors.RH_ASSIGNMENT_OUTSIDE_CONTRACT);
 assert.equal(staffingAssignmentError(en,{message:'__proto__',code:'23505'}),en.duplicate);
 assert.equal(staffingAssignmentError(fr,{message:'internal',code:'42501'}),fr.denied);
 assert.equal(staffingAssignmentError(en,{message:'internal'}),en.saveFailed);
 assert.match(source,/formatP6Date\(r\.start_date,\{locale\}\)/);
 assert.match(source,/formatP6Number\(p6MeasuredNumber\(r\.planned_hours\),\{precision:2,locale\}\)/);
});

test('assignment approval preflights server-decidable states and keeps ordinary WRITE available',()=>{
 const writer={canWrite:true,canValidate:false},validator={canWrite:true,canValidate:true},unknown={canWrite:true};
 for(const status of ['confirmed','active']){
  assert.equal(staffingAssignmentValidationRequired(status,0),true);
  assert.equal(staffingAssignmentAuthorityIssue(status,40,writer),'validationRequired');
  assert.equal(staffingAssignmentAuthorityIssue(status,40,unknown),'validationUnavailable');
  assert.equal(staffingAssignmentAuthorityIssue(status,40,validator),undefined);
 }
 for(const status of ['proposed','planned']){
  for(const percent of [0,25.25,100]){
   assert.equal(staffingAssignmentAuthorityIssue(status,percent,writer),undefined);
   assert.equal(staffingAssignmentAuthorityIssue(status,percent,unknown),undefined);
  }
  assert.equal(staffingAssignmentAuthorityIssue(status,100.01,writer),'validationRequired');
  assert.equal(staffingAssignmentAuthorityIssue(status,100.01,unknown),'validationUnavailable');
  assert.equal(staffingAssignmentAuthorityIssue(status,100.01,validator),undefined);
 }
 for(const status of ['completed','cancelled']){
  assert.equal(staffingAssignmentAuthorityIssue(status,120,writer),undefined);
 }
 assert.equal(staffingAssignmentAuthorityIssue('planned',20,{}),'writeRequired');
 assert.equal(staffingAssignmentAuthorityIssue('planned',20,{canWrite:false,canValidate:true}),'writeRequired');
 assert.equal(staffingAllocationPercent(1.00001),100);
});

test('the mounted assignment form blocks unauthorized saves and explains the reason in both locales',()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/rh/charge/page.tsx','utf8');
 const contract=readFileSync('supabase/migrations/20261023023126_p6one_resources_hr_staffing_boundary.sql','utf8');
 assert.match(route,/activeTab==='assignments'&&<ResourceStaffingAssignments/);
 assert.match(contract,/approval_needed:=peak>1 OR NEW.assignment_status IN\('confirmed','active'\);/);
 assert.match(contract,/resources','VALIDATE'\) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='RH_STAFFING_VALIDATION_REQUIRED'/);
 assert.match(source,/staffingAssignmentAuthorityIssue\(form.status,staffingAllocationPercent\(Number\(form.percent\)\/100\),capabilities\)/);
 assert.match(source,/authorityIssue \? copy\[authorityIssue\]/);
 assert.match(source,/if\(readOnly\|\|pending\.current\|\|!dirty\|\|validationIssue\)return;\s*pending\.current=true;setSaving\(true\)/);
 assert.match(source,/!readOnly&&authorityIssue&&<p role="status"[^>]*>\{copy\[authorityIssue\]\}/);
 for(const locale of ['FR','EN']){
  const copy=staffingAssignmentCopy(locale);
  assert.ok(copy.validationRequired.includes('100'));
  assert.notEqual(copy.validationRequired,copy.validationUnavailable);
 }
});
