import test from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {businessNavigationRouteVisible,delegatedAuditDestination,navigationModules,readScopedProjectNavigation,recentBusinessRoute,scopedBusinessDestinations,scopedPlanningNavigation,
 visibleBusinessNavigation} from "../../src/lib/business/navigation.ts";
import {staffingWorkspaceQuery} from "../../src/lib/projects/staffingWorkspaceNavigation.ts";

const tenant="10000000-0000-4000-8000-000000000001";
const project="20000000-0000-4000-8000-000000000001";
const candidate={organization_id:tenant,project_scope_only:true,complete:true,destinations:[
 {scope:"projects.planning",project_id:project,code:"PRJ-2026-001",name:"Projet synthétique"},
]};

test("scoped routes are bound to their tenant and stable resource identity",()=>{
 assert.equal(readScopedProjectNavigation(candidate,"other"),null);
 assert.equal(readScopedProjectNavigation({...candidate,destinations:[...candidate.destinations,...candidate.destinations]},tenant),null);
 assert.equal(readScopedProjectNavigation({...candidate,destinations:[{...candidate.destinations[0],project_id:"../admin"}]},tenant),null);
 assert.equal(readScopedProjectNavigation({...candidate,destinations:[{...candidate.destinations[0],scope:"finance.margins"}]},tenant),null);
 const read=readScopedProjectNavigation(candidate,tenant);
 assert.ok(read);
 assert.deepEqual(scopedBusinessDestinations(true,read).map(link=>link.href),[
  "/pilotage/acces-partage","/projects/gantt?access=wbs&view=wbs&projectId="+project,
 ]);
});

test("restricted Projects and Pilotage open their verified routes without ordinary module inheritance",()=>{
 const read=readScopedProjectNavigation(candidate,tenant);
 assert.ok(read);
 const normal=["projects","commerce"];
 const modules=navigationModules(normal,read);
 assert.deepEqual(modules,["commerce"]);
 assert.equal(businessNavigationRouteVisible("/projects/workflow","projects",modules),false);
 assert.equal(businessNavigationRouteVisible("/pilotage","pilotage",modules,true),false);
 assert.equal(businessNavigationRouteVisible("/pilotage/acces-partage","pilotage",modules,true),true);
 assert.deepEqual(visibleBusinessNavigation(normal,true,read).map(({key,href})=>({key,href})),[
  {key:"pilotage",href:"/pilotage/acces-partage"},
  {key:"commerce",href:"/commerce"},
  {key:"projects",href:"/projects/gantt?access=wbs&view=wbs&projectId="+project},
 ]);
 assert.equal(visibleBusinessNavigation(normal,false,{...read,destinations:[]}).some(item=>item.key==="projects"),false);
 assert.equal(visibleBusinessNavigation(normal,false,{...read,project_scope_only:false}).find(item=>item.key==="projects")?.href,"/projects");
});

test("the WBS URL mounts the exact project guard before the ordinary Projects module boundary",()=>{
 const protectedPath="src/app/[orgId]/(protected)";
 assert.equal(existsSync(protectedPath+"/projects/gantt/page.tsx"),false);
 const route=readFileSync(protectedPath+"/(project-planning-access)/projects/gantt/page.tsx","utf8");
 assert.match(route,/if\(request.kind==="delegated"\)\{\s+const result=await readDelegatedPlanning\(orgId,request.projectId\);\s+return <DelegatedProjectWbs result=\{result\} view=\{request.view\}\/>;\s+\}\s+return <P6ModuleBoundary params=\{params\} moduleKey="projects">/);
 const delegated=readFileSync('src/components/projects/DelegatedProjectWbs.tsx','utf8');
 assert.match(delegated,/<ProjectGanttBoard tasks=\{tasks\} authorizedTasks=\{tasks\} dependencies=\{dependencies\}\s+projectScope=\{\{organizationId,projectId:project.id,label:scopeLabel\}\}/);
 assert.match(delegated,/resolveProjectRecordSelection\(tasks,readProjectRecordSelection\(query\)\)/);
 assert.doesNotMatch(delegated,/\bon(?:Edit|Archive|Restore)(?:Task)?=/);
 assert.match(readFileSync("src/lib/server/projects/delegatedPlanning.ts","utf8"),/has\(ROLE_SIMULATION_COOKIE\)\)return \{status:"denied"\}/);
});

test("scoped planning badges and history share the current exact project authorization",()=>{
 const path="/projects/gantt";
 const read=readScopedProjectNavigation(candidate,tenant);
 const url=(view:string)=>new URLSearchParams({access:"wbs",view,projectId:project,q:"confidential",recordId:"not-an-authority"});
 for(const view of ["wbs","gantt","critical","alerts"]){
  const search=url(view);
  const selected=scopedPlanningNavigation(path,search,read);
  assert.equal(selected.kind,"scoped");
  if(selected.kind==="scoped")assert.equal(selected.badgeHref,`${path}?access=wbs&view=wbs&projectId=${project}`);
  assert.equal(recentBusinessRoute(path,search,[],false,read)?.href,`${path}?access=wbs&view=${view}&projectId=${project}`);
  assert.equal(recentBusinessRoute(path,search,["projects"],false,null),null);
  assert.equal(recentBusinessRoute(path,search,[],false,read&&{...read,destinations:[]}),null);
 }
 for(const key of ["access","view","projectId"]){
  const search=url("gantt");
  search.append(key,search.get(key)!);
  assert.equal(recentBusinessRoute(path,search,["projects"],false,read),null);
 }
 const other=url("gantt");
 other.set("projectId","30000000-0000-4000-8000-000000000001");
 assert.equal(recentBusinessRoute(path,other,[],false,read),null);
 assert.equal(recentBusinessRoute(path,url("edit"),["projects"],false,read),null);
 assert.equal(recentBusinessRoute("/projects/workflow",url("gantt"),["projects"],false,read),null);
 assert.equal(recentBusinessRoute(path,new URLSearchParams({q:"confidential"}),["projects"],false,null)?.href,path);
});

test("Audit and Access & sharing have exact links and never imply parent navigation",()=>{
 assert.equal(delegatedAuditDestination(false,true),null);
 assert.deepEqual(delegatedAuditDestination(true,true),{module:"admin",href:"/admin/audit",label:"Audit log"});
 const links=scopedBusinessDestinations(true,null);
 assert.deepEqual(links.map(link=>link.href),["/pilotage/acces-partage"]);
 assert.deepEqual(scopedBusinessDestinations(true,null,{canRead:true,english:true}),[
  ...links,{module:"admin",href:"/admin/audit",label:"Audit log"},
 ]);
 assert.deepEqual(scopedBusinessDestinations(false,null,{canRead:false,english:false}),[]);
 assert.deepEqual(navigationModules([],null),[]);
});

test("exact Staffing opens only the authorized project and never implies WBS or RH",()=>{
 const item={...candidate.destinations[0],scope:"resources.staffing"};
 const read=readScopedProjectNavigation({...candidate,destinations:[],staffing_destinations:[item],staffing_complete:false},tenant);
 assert.ok(read);
 const href="/projects/staffing/"+project;
 assert.equal(read.staffing_complete,false);
 assert.deepEqual(scopedBusinessDestinations(false,read).map(link=>link.href),[href]);
 assert.deepEqual(visibleBusinessNavigation([],false,read).map(({key,href})=>({key,href})),[{key:"projects",href}]);
 assert.ok(recentBusinessRoute(href,new URLSearchParams(),[],false,read));
 assert.equal(recentBusinessRoute(href,new URLSearchParams(),["projects"],false,null),null);
 assert.equal(recentBusinessRoute(href+"/other",new URLSearchParams(),[],false,read),null);
 assert.equal(readScopedProjectNavigation({...candidate,staffing_destinations:[item]},tenant),null);
 assert.equal(readScopedProjectNavigation({...candidate,staffing_destinations:[candidate.destinations[0]],staffing_complete:true},tenant),null);
});

test("Staffing views share the exact authorized object, with normalized period and no inherited parent permission",()=>{
 const item={...candidate.destinations[0],scope:"resources.staffing"};
 const read=readScopedProjectNavigation({...candidate,destinations:[],staffing_destinations:[item],staffing_complete:true},tenant);
 assert.ok(read);
 const href="/projects/staffing/"+project;
 const period="from=2027-03-01&to=2027-03-05";
 const table=new URLSearchParams("view=table&"+period+"&resource=ignored&scope=tenant&projectId=foreign");
 assert.equal(recentBusinessRoute(href,table,[],false,read)?.href,href+"?view=table&"+period);
 assert.equal(recentBusinessRoute(href,new URLSearchParams(period),[],false,read)?.href,href+"?"+period);
 assert.equal(recentBusinessRoute(href,table,["projects","resources"],false,null),null);
 assert.equal(recentBusinessRoute("/projects/staffing/30000000-0000-4000-8000-000000000001",table,[],false,read),null);
 assert.equal(recentBusinessRoute(href,table,[],false,{...read,staffing_destinations:[]}),null);
 for(const invalid of ["from=2027-03-01",period+"&from=2027-03-04","from=2027-02-29&to=2027-03-05","from=2027-03-06&to=2027-03-01"]){
  const search=new URLSearchParams(invalid);
  assert.equal(staffingWorkspaceQuery(search).period.kind,"invalid");
  assert.equal(recentBusinessRoute(href,search,[],false,read),null);
 }
 assert.equal(staffingWorkspaceQuery(new URLSearchParams("view=admin&"+period)).view,"cards");
 assert.equal(staffingWorkspaceQuery(new URLSearchParams("view=table&view=table&"+period)).view,"cards");
});

test("Home loads the parent business model only for whole-module access",()=>{
 const home=readFileSync("src/components/p6/P6HomeWorkspace.tsx","utf8");
 const topbar=readFileSync("src/components/layout/Topbar.tsx","utf8");
 assert.match(home,/navigationModules\(tenant\.allowedModules,tenant\.scopedProjectNavigation\)/);
 assert.match(home,/"projects"\], enabled: allowed\("projects"\)/);
 assert.match(home,/readableSignals = allowed\("projects"\) \? projectSignals\.data : undefined/);
 assert.match(home,/new Set\(\(allowed\("projects"\) \? projects\.data\?\.rows \?\? \[\] : \[\]\)/);
 assert.match(home,/scopedBusinessDestinations\(tenant\.canAccessPilotageRegistry,null,\s+\{canRead:tenant\.canReadDelegatedAdminAudit/);
 assert.match(topbar,/scopedBusinessDestinations\(false,scoped,\{\s+canRead:!props\.inRoleSimulation&&tenantContext\.canReadDelegatedAdminAudit/);
});

test("Absences navigation inherits the exact published project scope only",()=>{
 const path="/projects/staffing/"+project;
 const query=new URLSearchParams({view:"absence-impact",q:"ignore"});
 const item={...candidate.destinations[0],scope:"resources.absences"};
 const scoped=readScopedProjectNavigation({...candidate,destinations:[],absence_destinations:[item],absence_complete:true},tenant);
 assert.ok(scoped);
 assert.deepEqual(scopedBusinessDestinations(false,scoped).map(link=>link.href),[path+"?view=absence-impact"]);
 assert.equal(recentBusinessRoute(path,query,[],false,scoped)?.href,path+"?view=absence-impact");
 assert.equal(recentBusinessRoute(path,new URLSearchParams(),["projects","resources"],false,scoped),null);
 assert.equal(recentBusinessRoute(path,query,["projects","resources"],false,null),null);
 assert.equal(recentBusinessRoute(path,query,["projects","resources"],false,{...scoped,absence_destinations:[]}),null);
 assert.equal(recentBusinessRoute(path,new URLSearchParams("view=table&view=absence-impact"),[],false,scoped),null);
 assert.equal(readScopedProjectNavigation({...candidate,absence_destinations:[{...item,scope:"resources.staffing"}],absence_complete:true},tenant),null);
 assert.equal(readScopedProjectNavigation({...candidate,absence_destinations:[item,item],absence_complete:true},tenant),null);
 assert.equal(visibleBusinessNavigation([],false,scoped).some(entry=>entry.key==="resources"),false);
});
