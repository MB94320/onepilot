import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resourceOnboardingIdentities} from '../../src/lib/hr/resourceOnboardingIdentities.ts';

const id=(n:number)=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');
const tenant=id(1), otherTenant=id(2);
const entry=(personId:string,tenantId=tenant)=>({
 id:personId,organization_id:tenantId,employee_number:'EMP-000014',first_name:'  Ressource ',last_name:' Synthétique  ',
});

test('missing identities come only from the caller’s readable plans and authorized tenant',async()=>{
 const manager={id:id(3),full_name:'Manager déjà visible',employee_number:'EMP-000003',department_name:'RH'};
 const subject=id(14),hidden=id(15),unrelated=id(16);
 const result=await resourceOnboardingIdentities(tenant,[
  {employee_id:subject,manager_employee_id:manager.id},
  {employee_id:subject,manager_employee_id:manager.id},
  {employee_id:hidden,manager_employee_id:'invalid'},
 ],[manager],async(organizationId,ids)=>{
  assert.equal(organizationId,tenant);
  assert.deepEqual(ids,[subject,hidden]);
  return [entry(subject),entry(hidden,otherTenant),entry(unrelated),entry(manager.id)];
 });
 assert.equal(result.get(manager.id),manager);
 assert.deepEqual(result.get(subject),{id:subject,full_name:'Ressource Synthétique',employee_number:'EMP-000014',department_name:null});
 assert.equal(result.has(hidden),false);
 assert.equal(result.has(unrelated),false);
});

test('a known name is preserved, requests stay bounded, and missing rows remain hidden',async()=>{
 const employee=id(10);
 const known={id:employee,full_name:'Nom du registre canonique',employee_number:null,department_name:'RH'};
 const plans=Array.from({length:41},(_,index)=>({employee_id:id(index+10),manager_employee_id:null}));
 const lookedUp:string[][]=[];
 const result=await resourceOnboardingIdentities(tenant,plans,[known],async(_,ids)=>{
  lookedUp.push(ids);
  return ids.includes(employee)?[entry(employee)]:[];
 });
 assert.deepEqual(lookedUp.map(ids=>ids.length),[40,1]);
 assert.equal(result.size,1);
 assert.deepEqual(result.get(employee),{...known,employee_number:'EMP-000014'});
});

test('an empty plan set performs no safe-directory lookup',async()=>{
 const result=await resourceOnboardingIdentities(tenant,[],[],async()=>assert.fail('unexpected lookup'));
 assert.equal(result.size,0);
});
