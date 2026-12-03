import test from "node:test";
import assert from "node:assert/strict";
import {businessNavigationRouteVisible,navigationModules,readScopedProjectNavigation,scopedBusinessDestinations,
 visibleBusinessNavigation} from "../../src/lib/business/navigation.ts";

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
