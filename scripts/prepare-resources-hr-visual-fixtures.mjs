import {readFileSync,writeFileSync,existsSync} from 'node:fs';import {randomUUID} from 'node:crypto';import {join} from 'node:path';
import {project,target,sql} from './resources-hr-runtime.mjs';import {fixtures,login,quote} from './resources-hr-fixtures.mjs';
// Rich recipe data, not a new master or a test verdict. Existing normal Auth
// sessions/canonical commands; submitted Time below is explicitly system-seeded
// for a resource-only fixture, then approved through normal Auth. No fake actor
// or account binding is added to make that person appear to have logged in.
const file=join(project,'visual-fixtures.json');let record=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{target,request:randomUUID(),projects:[randomUUID(),randomUUID()],skills:Array.from({length:8},()=>randomUUID()),assessments:Array.from({length:6},()=>randomUUID()),times:Array.from({length:3},()=>randomUUID()),assignments:[randomUUID(),randomUUID()],need:randomUUID(),status:'PREPARING'};
if(record.target!==target)throw Error('RH_VISUAL_TARGET_MISMATCH');
const persist=()=>writeFileSync(file,JSON.stringify(record,null,2));persist();
const ok=result=>{if(result.error)throw Error(/^RH_[A-Z_]+$/.test(result.error.message)?result.error.message:'RH_VISUAL_FIXTURE_OPERATION_FAILED_'+(/^[A-Z0-9]{5}$/.test(result.error.code)?result.error.code:'UNKNOWN'));return result.data;};let stage='setup';
try{
 if(record.status==='FIXTURE_READY'){console.log('RH_EXISTING_VISUAL_FIXTURE_PRESERVED');process.exit(0);}
 if(sql('SELECT current_database()')!==target)throw Error('RH_VISUAL_TARGET_MISMATCH');
 const f=fixtures(),writer=await login('writer'),platform=await login('platform');
 const refs=JSON.parse(readFileSync(join(project,'reference-boundary-proof.json'),'utf8'));if(refs.target!==target||refs.status!=='PASS')throw Error('RH_VISUAL_REFERENCE_PROOF_REQUIRED');
 const role=JSON.parse(readFileSync(join(project,'assignment-role-proof.json'),'utf8')).role;
 stage='resource';
 if(!record.employee){const created=ok(await writer.client.rpc('create_hr_employee_with_contract',{target_organization_id:f.tenantA,employee_first_name:'QA Golden',employee_last_name:'Ressource delivery',contract_start_date:'2026-10-01',contract_end_date:'2026-12-31',contract_weekly_hours:12,resource_payload:{request_id:record.request,employee:{site_id:refs.ids.site},contract:{work_schedule_id:refs.ids.schedule,weekly_work_pattern:{days:Object.fromEntries(['sunday','monday','tuesday','wednesday','thursday','friday','saturday'].map(day=>[day,{morningHours:['monday','tuesday','wednesday'].includes(day)?2:0,afternoonHours:['monday','tuesday','wednesday'].includes(day)?2:0}]))}}}}));record.employee=created[0].employee_id;record.contract=created[0].contract_id;persist();}
 stage='projects';
 record.projects.forEach((id,index)=>sql(`INSERT INTO public.project_projects(id,organization_id,code,name) VALUES(${quote(id)},${quote(f.tenantA)},${quote('QA-GOLDEN-'+record.request.slice(0,6)+'-'+index)},${quote('QA Golden Delivery '+(index+1))}) ON CONFLICT(id) DO NOTHING`));
 stage='catalog';
 const names=['Pilotage de livraison','Architecture applicative','Gestion des risques','Analyse des données','Animation d’équipe','Qualité opérationnelle','Sécurité applicative','Transfert de connaissances'];
 for(let i=0;i<record.skills.length;i++){
  const id=record.skills[i];if(ok(await writer.client.from('hr_skill_catalog').select('id').eq('id',id)).length)continue;
  ok(await writer.client.from('hr_skill_catalog').insert({id,organization_id:f.tenantA,code:'QA-GOLDEN-'+record.request.slice(0,6)+'-'+i,name:'QA · '+names[i],family:'QA Delivery',category:i<4?'Expertise opérationnelle':'Compétences transverses',description:'Référentiel synthétique de recette. Aucune certification ni aptitude réelle.',level_expectations:{0:'Aucune pratique démontrée dans la fixture.',1:'Réaliser un cas accompagné.',2:'Exécuter les cas courants avec revue.',3:'Piloter des cas complexes et expliciter les décisions.',4:'Accompagner les pairs et améliorer le cadre.'},is_active:true}));
 }
 stage='assessments';
 for(let i=0;i<record.assessments.length;i++){
  if(ok(await platform.client.from('hr_employee_skills').select('id').eq('id',record.assessments[i])).length)continue;
  ok(await platform.client.rpc('p6one_hr_save_skills',{p_organization_id:f.tenantA,p_employee_id:record.employee,p_entries:[{id:record.assessments[i],expected_updated_at:null,values:{canonical_skill_id:record.skills[i],initial_level:i%3,current_level:i%5,level:i%5,target_level:3,assessment_date:'2026-10-24',validation_status:i===4?'expired':'declared',evidence:'QA synthetic evidence · delivery case '+i,status:'active'}}]}));
 }
 stage='assignments';
 for(let i=0;i<record.assignments.length;i++){
  if(ok(await writer.client.from('project_staffing_assignments').select('id').eq('id',record.assignments[i])).length)continue;
  ok(await writer.client.from('project_staffing_assignments').insert({id:record.assignments[i],organization_id:f.tenantA,project_id:record.projects[i],employee_id:record.employee,function_id:role,start_date:'2026-10-19',end_date:'2026-11-06',planned_hours:i?24:36,allocation_percent:i?0.7:0.8,assignment_status:'planned',assignment_reason:'QA synthetic explicit overallocation override for visual diagnosis; approved canonical authority, no real staffing.'}));
 }
 stage='need';
 if(!ok(await writer.client.from('project_staffing_needs').select('id').eq('id',record.need)).length)ok(await writer.client.rpc('p6one_hr_save_staffing_need',{p_organization_id:f.tenantA,p_id:record.need,p_expected_updated_at:null,p_values:{project_id:record.projects[0],title:'QA Golden · besoin delivery non couvert',requested_function_id:role,start_date:'2026-11-02',end_date:'2026-11-06',requested_hours:40,staffing_status:'open',priority:'high',decision_comment:'QA synthetic source for coverage and skill gaps.'},p_skills:[{canonical_skill_id:record.skills[0],required_level:3},{canonical_skill_id:record.skills[6],required_level:2},{canonical_skill_id:record.skills[4],required_level:2}]}));
 stage='time';
 for(let i=0;i<record.times.length;i++){
  const id=record.times[i];let row=ok(await writer.client.from('hr_time_activity_entries').select('id,status,validation_manager_status').eq('id',id).maybeSingle());
  if(!row){stage='time-system-fixture-submission';const hours=[2,3,1.5][i];sql(`INSERT INTO public.hr_time_activity_entries(id,organization_id,employee_id,canonical_project_id,activity_date,activity_type,total_hours,production_hours,status,validation_manager_status,comments) VALUES(${quote(id)},${quote(f.tenantA)},${quote(record.employee)},${quote(record.projects[i%2])},${quote(['2026-10-19','2026-10-20','2026-10-21'][i])},'project_delivery',${hours},${hours},'submitted','submitted','QA synthetic system-seeded submission, not a real resource login')`);row={status:'submitted'};}
  if(row.status!=='approved'){stage='time-independent-approval';ok(await writer.client.from('hr_time_activity_entries').update({validation_manager_status:'approved'}).eq('id',id).select('id').single());}
 }
 record.status='FIXTURE_READY';record.scope='Synthetic RH recipe only; canonical IDs/commands; submitted Time system-seeded with no invented actor, approval via normal authenticated writer; no identity binding, no real account/role/grant modified';persist();console.log('RH_RICH_SYNTHETIC_VISUAL_FIXTURE_READY');
}catch(error){record.status='PREPARING';record.stage=stage;persist();console.error(JSON.stringify({stage,code:/^[A-Z0-9_]+$/.test(error.message)?error.message:'RH_VISUAL_FIXTURE_NOT_READY'}));process.exitCode=1;}
