import {commerceMetrics} from '../../src/lib/business/commerceMetrics.ts';
import {commerceMapPartyHref,commerceMapPartyReturnHref,commerceOpportunityHref,commerceOpportunityReturn,commercePartyHref} from '../../src/lib/business/commerceContinuity.ts';
import {commerceOpportunitiesInMapScope} from '../../src/lib/business/commerceGeography.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mergeWorkspaceQuery,readWorkspaceQuery,readWorkspaceSelections,readWorkspaceColumnFilters} from '../../src/lib/p6-ui/workspaceQuery.ts';

test('Commerce analytics opt into canonical URL view/search persistence, not isolated state reset by F5',()=>{
 for(const path of ['src/components/p6/P6CommerceCockpit.tsx','src/components/commerce/CommercialForecastPage.tsx']){
  const source=readFileSync(path,'utf8');assert.match(source,/useWorkspaceQuery\(/);assert.doesNotMatch(source,/useState<.*summary/);
 }
 const defaults={view:'summary',search:''};
 const url=mergeWorkspaceQuery(new URLSearchParams('project=existing&status=active'),defaults,{view:'analysis',search:'ligne robotisée'});
 const restored=readWorkspaceQuery(new URLSearchParams(url),defaults);
 assert.deepEqual(restored,{view:'analysis',search:'ligne robotisée'});assert.equal(new URLSearchParams(url).get('project'),'existing');assert.equal(new URLSearchParams(url).get('status'),'active');
});

test('active Project and business workspaces preserve meaningful views without storing drafts or authority',()=>{
 const project=readFileSync('src/components/projects/ProjectManagementPage.tsx','utf8');
 assert.doesNotMatch(project,/localTab|localFilters|setLocalTab|setLocalFilters/);
 assert.match(project,/mode === 'gantt' \? planningWorkspace.filters : actionFilters/);
 assert.match(project,/readWorkspaceSelections\(tableContext.projectColumnFilters/);
 const health=readFileSync('src/components/projects/ProjectReferenceUi.tsx','utf8');
 assert.match(health,/useWorkspaceQuery\(\{healthColumnFilters:''\}\)/);
 const specialized=readFileSync('src/components/projects/ProjectSpecializedUi.tsx','utf8');
 assert.match(specialized,/useWorkspaceQuery\(\{actionSummaryView:'cards'\}\)/);
 assert.match(specialized,/useWorkspaceQuery\(\{performanceView:'cards'\}\)/);
 const audit=readFileSync('src/components/quality/AuditComplianceBoard.tsx','utf8');
 assert.match(audit,/useWorkspaceQuery\(\{qualityAudit:''\}\)/);
 assert.match(readFileSync('src/components/quality/QualityTargetWorkspace.tsx','utf8'),/contextKey="audit-register"/);
 const gantt=readFileSync('src/components/projects/ProjectGanttBoard.tsx','utf8');
 assert.match(gantt,/useWorkspaceQuery\(\{ganttScale:'week',ganttView:'tasks',ganttDetails:'yes',ganttCritical:'no'\}\)/);
 assert.match(gantt,/aria-pressed=\{active\}/);
 const wbs=readFileSync('src/components/projects/ProjectWbsBoard.tsx','utf8');
 assert.match(wbs,/useWorkspaceQuery\(\{wbsView:'wbs',wbsFilters:''\}\)/);
 assert.match(wbs,/readWorkspaceSelections\(context.wbsFilters,exportColumns.map/);
 const business=readFileSync('src/components/p6/P6BusinessWorkspace.tsx','utf8');
 assert.match(business,/useWorkspaceQuery\(\{section:document\?'documents':'entities',avvOpportunityId:'',opportunityId:'',reviewId:''\}\)/);
 assert.match(business,/projectOpportunityId\(\{opportunity_id:workspace.avvOpportunityId\}\)/);
 assert.match(business,/commerceRecordId\(workspace.opportunityId\)/);
 assert.match(business,/updateWorkspace\(\{section:value\}\)/);
 const businessDefaults={section:'entities',avvOpportunityId:'',opportunityId:'',reviewId:''};
 const record='11111111-1111-4111-8111-111111111111';
 const businessUpdates={section:'reviews',opportunityId:record,reviewId:record,canWrite:'true',draft:'not for the URL'};
 const businessUrl=mergeWorkspaceQuery(new URLSearchParams('project=existing'),businessDefaults,businessUpdates);
 assert.deepEqual(readWorkspaceQuery(new URLSearchParams(businessUrl),businessDefaults),{section:'reviews',avvOpportunityId:'',opportunityId:record,reviewId:record});
 assert.equal(businessUrl,'project=existing&section=reviews&opportunityId='+record+'&reviewId='+record);
 assert.doesNotMatch(business,/useState<'entities'/);
 assert.doesNotMatch(business,/key=\{JSON.stringify\([^\n]*params.get\('section'\)/);
 const defaults={view:'pilotage',search:'',status:'all',project:'all',start:'',end:''};
 const aliases={search:'q',project:'projectId'};
 const query=mergeWorkspaceQuery(new URLSearchParams('reviewId=existing'),defaults,{view:'analyses',search:'test',project:'qa-project',status:'active',start:'2026-10-01',end:'2026-10-20'},aliases);
 assert.deepEqual(readWorkspaceQuery(new URLSearchParams(query),defaults,aliases),{view:'analyses',search:'test',project:'qa-project',status:'active',start:'2026-10-01',end:'2026-10-20'});
 assert.equal(new URLSearchParams(query).get('reviewId'),'existing');
});

test('URL column selections accept only declared own string arrays and tolerate malformed context',()=>{
 assert.deepEqual(readWorkspaceSelections('{"status":["active"],"owner":["QA"],"bad":[4],"extra":["x"],"__proto__":["x"]}',['status','owner','bad']),{status:['active'],owner:['QA']});
 for(const value of ['', 'null','[]','{broken','{"status":{}}'])assert.deepEqual(readWorkspaceSelections(value,['status']),{});
});

test('persistent table state is opt-in, isolated per namespace and cannot add export or write authority',()=>{
 const source=readFileSync('src/components/p6/P6DataTable.tsx','utf8');
 assert.match(source,/contextKey\?:string/);
 assert.match(source,/readWorkspaceColumnFilters\(context.filters,columns.filter\(column=>column.filter\)/);
 assert.match(source,/searchControl\?\.value \?\? \(contextKey\?context.search:localSearch\)/);
 assert.match(source,/const canCopyRows = ready && canCopy && visible\.length > 0/);
 assert.match(source,/canCopy=\{canCopyRows\}/);
 assert.match(source,/const customExportAllowed=ready&&canExport&&\(!exportPolicy\|\|exportPolicy.allowed\)/);
 assert.match(source,/disabled=\{!customExportAllowed\}[^>]*onClick=\{runCustomExport\}/);
 assert.match(source,/if\(!onExport\|\|!customExportAllowed\|\|customExportInFlight.current\)return;[\s\S]*await authorizeP6Export\(exportPolicy\);\s*await onExport\(\);/);
 assert.match(source,/disabled=\{!ready\|\|!canExport\|\|!visible.length\}/);
 const menu=readFileSync('src/components/ui/DataExportMenu.tsx','utf8');
 assert.match(menu,/const effectiveDisabled=disabled\|\|Boolean\(exportPolicy&&!exportPolicy.allowed\)/);
 assert.match(menu,/await authorizeP6Export\(exportPolicy\)/);
 const defaults={search:'',view:'table',filters:'',sort:'',direction:'asc'};
 const aliases={search:'table.orders.search',view:'table.orders.view',filters:'table.orders.filters',sort:'table.orders.sort',direction:'table.orders.direction'};
 const query=mergeWorkspaceQuery(new URLSearchParams('section=documents&table.contacts.search=QA'),defaults,{search:'NOVA',filters:JSON.stringify({issued:{min:'2026-10-01',max:'2026-10-20'},status:{text:'ACTIVE'}}),sort:'issued',direction:'desc'},aliases);
 const restored=readWorkspaceQuery(new URLSearchParams(query),defaults,aliases);
 assert.equal(restored.search,'NOVA');assert.equal(restored.sort,'issued');assert.equal(restored.direction,'desc');
 assert.deepEqual(readWorkspaceColumnFilters(restored.filters,['issued','status']),{issued:{min:'2026-10-01',max:'2026-10-20'},status:{text:'ACTIVE'}});
 assert.equal(new URLSearchParams(query).get('section'),'documents');assert.equal(new URLSearchParams(query).get('table.contacts.search'),'QA');
 assert.deepEqual(readWorkspaceColumnFilters('{"status":{"text":"ACTIVE","authority":"owner"},"hidden":{"text":"x"},"issued":{"min":5}}',['status','issued']),{status:{text:'ACTIVE'}});
 for(const value of ['','null','[]','{"status":[]}'])assert.deepEqual(readWorkspaceColumnFilters(value,['status']),{});
});

test('map drilldown persists only scope identifiers through the common URL mechanism',()=>{
 const source=readFileSync('src/components/p6/P6WorldChoropleth.tsx','utf8');
 assert.match(source,/useWorkspaceQuery\(geographicContext\)/);
 assert.doesNotMatch(source,/useState<P6MapScope>/);
 assert.match(source,/new Map\(regionalFeatures.map\(feature => \[feature.properties.code, feature\]\)\)/);
 assert.match(source,/const selectedBoundary = featureByCode.get\(geoRegion\)/);
 assert.match(source,/const selectedRegion = selectedBoundary\?\.properties.code \?\? ''/);
 assert.match(source,/const regionName = selectedBoundary\?\.properties.nom \?\? ''/);
 assert.match(source,/const regionalFeatures = selectedCountry === "FRA" \? franceRegionFeatures : regionalQuery.data\?\.features \?\? noRegionalFeatures/);
 const defaults={geoContinent:'',geoCountry:'',geoRegion:''};
 const query=mergeWorkspaceQuery(new URLSearchParams('view=analysis&search=ligne'),defaults,{geoContinent:'Europe',geoCountry:'FRA',geoRegion:'11'});
 assert.deepEqual(readWorkspaceQuery(new URLSearchParams(query),defaults),{geoContinent:'Europe',geoCountry:'FRA',geoRegion:'11'});
 assert.equal(new URLSearchParams(query).get('view'),'analysis');
 assert.equal(new URLSearchParams(query).get('search'),'ligne');
 const world=mergeWorkspaceQuery(new URLSearchParams(query),defaults,{geoContinent:'',geoCountry:'',geoRegion:''});
 assert.equal(world,'view=analysis&search=ligne');
});

test('geographic detail matches the map aggregation without assigning unknown regions',()=>{
 const rows=[
  {id:'zero',country:'FR',region:'IDF',amount:0},
  {id:'partial',country:'France',region:'Île-de-France',amount:null},
  {id:'national',country:'FRA',region:'',amount:42},
  {id:'other',country:'USA',region:'11',amount:15},
 ];
 const boundaries=[{code:'11',name:'Île-de-France'}];
 const country={level:'country',alpha3:'FRA',continent:'Europe'} as const;
 const inCountry=commerceOpportunitiesInMapScope(rows,country,boundaries);
 const assigned=commerceOpportunitiesInMapScope(rows,country,boundaries,'assigned');
 const unassigned=commerceOpportunitiesInMapScope(rows,country,boundaries,'unassigned');
 assert.deepEqual(inCountry.map(row=>row.id),['zero','partial','national']);
 assert.deepEqual(assigned.map(row=>[row.id,row.amount]),[['zero',0],['partial',null]]);
 assert.deepEqual(unassigned.map(row=>[row.id,row.amount]),[['national',42]]);
 assert.equal(assigned.length+unassigned.length,inCountry.length);
 assert.deepEqual(commerceOpportunitiesInMapScope(rows,country,[],'unassigned'),inCountry);
 assert.deepEqual(commerceOpportunitiesInMapScope(rows,{...country,level:'region',regionCode:'11',regionName:'Île-de-France'},boundaries).map(row=>row.id),['zero','partial']);
 assert.deepEqual(commerceOpportunitiesInMapScope(rows,{...country,level:'region',regionCode:'11',regionName:'Île-de-France'},[]),[]);
});

test('returning from the geographic opportunity preserves the original cockpit scope and indicator',()=>{
 const tenant='nexa-conseil',id='f5c00000-0000-4000-8000-000000000001';
 const href=commerceOpportunityHref(tenant,id,{view:'analysis',search:'projet',from:'2026-01-01',through:'2026-10-31',geoCountry:'France',geoContinent:'Europe',geoCountrySearch:'FR',geoCountrySort:'value',geoRegion:'11',geoMetric:'opportunities',geoAssignment:'assigned',geoTable:'search=robot&sort=amount&direction=desc&page=1&ignored=1'});
 const detail=new URL(href!,'http://localhost');
 assert.equal(detail.searchParams.get('opportunityId'),id);
 const origin=commerceOpportunityReturn(tenant,detail.searchParams);
 assert.equal(origin?.source,'cockpit');
 const back=new URL(origin!.href,'http://localhost');
 assert.equal(back.pathname,'/nexa-conseil/commerce');
 assert.deepEqual(Object.fromEntries(back.searchParams),{view:'analysis',search:'projet',from:'2026-01-01',through:'2026-10-31',geoCountry:'FRA',geoRegion:'11',geoMetric:'opportunities',geoAssignment:'assigned','table.commerce-map-opportunities.search':'robot','table.commerce-map-opportunities.sort':'amount','table.commerce-map-opportunities.direction':'desc','table.commerce-map-opportunities.page':'1',geoContinent:'Europe',geoCountrySearch:'FR',geoCountrySort:'value'});
});

test('the country drilldown round trip restores only known assignment filters',()=>{
 const tenant='nexa-conseil',id='f5c00000-0000-4000-8000-000000000001';
 for(const [assignment,expected] of [['unassigned','unassigned'],['other-country',null]] as const){
  const detail=new URL(commerceOpportunityHref(tenant,id,{view:'analysis',geoCountry:'FRA',geoAssignment:assignment})!,'http://localhost');
  const back=new URL(commerceOpportunityReturn(tenant,detail.searchParams)!.href,'http://localhost');
  assert.equal(back.searchParams.get('geoAssignment'),expected);
 }
});

test('the geographic return drops a conflicting continent and normalizes country list options',()=>{
 const tenant='nexa-conseil',id='f5c00000-0000-4000-8000-000000000001';
 const detail=new URL(commerceOpportunityHref(tenant,id,{view:'analysis',geoCountry:'FRA',geoContinent:'Americas',geoCountrySearch:'fr\x01ance',geoCountrySort:'unexpected'})!,'http://localhost');
 const back=new URL(commerceOpportunityReturn(tenant,detail.searchParams)!.href,'http://localhost');
 assert.equal(back.searchParams.get('geoCountry'),'FRA');
 assert.equal(back.searchParams.get('geoContinent'),null);
 assert.equal(back.searchParams.get('geoCountrySearch'),'france');
 assert.equal(back.searchParams.get('geoCountrySort'),null);
});

test('the active CRM form offers the same French regions as the Commerce drill-down',()=>{
 const form=readFileSync('src/components/p6/P6OrganizationContactForm.tsx','utf8');
 const copy=readFileSync('src/components/commerce/thirdPartyWorkspaceCopy.ts','utf8');
 const map=readFileSync('src/components/p6/P6WorldChoropleth.tsx','utf8');
 const reference='@/lib/p6-ui/data/france-regions-simplified.json';
 assert.ok(form.includes(reference)&&map.includes(reference));
 assert.match(form,/historicalCountry\?\.alpha3==='FRA'/);
 assert.match(form,/useFrenchRegions\?<P6SearchableSelect label=\{copy\.region\} value=\{fields\.region\}/);
 assert.match(form,/region\.code===recognizedRegionCode\?fields\.region:region\.name/);
 assert.match(form,/fields\.region&&!recognizedRegionCode/);
 assert.match(form,/region:sameCountry\?current\.region:''/);
 assert.match(form,/region:fields\.region,country_code:fields\.country/);
 assert.match(copy,/choisissez une région du référentiel IGN/);
 assert.match(copy,/select an IGN region/);
});

test('the map contributor keeps only the visible source organization and preserves a regional sort on return',()=>{
 const tenant='asteria-industries';
 const sourceId='11111111-1111-4111-8111-111111111111';
 const opportunityId='22222222-2222-4222-8222-222222222222';
 const row={id:opportunityId,title:'Atlas',stage:'proposal',status:'active',third_party_id:sourceId,
  estimated_revenue:500,probability_percent:25,target_date:null,created_at:'2026-10-01'};
 const organization={id:sourceId,legal_name:'Source A',roles:['client'],address:{country:'FR',region:'11',street:'Private address'},status:'active'};
 const metrics=commerceMetrics([row],[organization]);
 assert.deepEqual(metrics.locatedOpportunities,[{id:opportunityId,title:'Atlas',country:'FR',region:'11',amount:500,organization:{id:sourceId,name:'Source A'}}]);
 assert.deepEqual(commerceMetrics([row],[]).locatedOpportunities,[]);
 assert.equal(commercePartyHref(tenant,metrics.locatedOpportunities[0].organization.id),'/asteria-industries/commerce/tiers?entityView=organizations&partyId='+sourceId);
 for(const sort of ['source','region']){
  const detail=new URL(commerceOpportunityHref(tenant,opportunityId,{view:'analysis',geoCountry:'FRA',geoRegion:'11',geoTable:'sort='+sort})!,'http://localhost');
  const back=new URL(commerceOpportunityReturn(tenant,detail.searchParams)!.href,'http://localhost');
  assert.equal(back.searchParams.get('table.commerce-map-opportunities.sort'),sort);
  assert.equal(back.searchParams.get('geoRegion'),'11');
 }
 const view=readFileSync('src/components/p6/P6CommerceAnalysis.tsx','utf8');
 assert.match(view,/commerceMapPartyHref\(orgId,row\.organization\.id,context\)/);
 assert.match(view,/p6RegionResolver\(scope\.alpha3,boundaries\)/);
 assert.match(view,/regionMissing[\s\S]*regionNotVerified/);
});

test('the map source organization restores the exact geographic contribution scope from a fresh address',()=>{
 const org='asteria-industries', party='d3a00000-0000-4000-8000-000000000001';
 const context={view:'analysis',geoCountry:'France',geoContinent:'Europe',geoRegion:'11',geoMetric:'opportunities',
  from:'2026-01-01',through:'2026-10-31',geoCountrySearch:'fr',geoCountrySort:'value',
  geoTable:'sort=contribution&direction=desc&search=Atlas'};
 const detail=new URL(commerceMapPartyHref(org,party,context)!,'http://localhost');
 assert.equal(detail.pathname,'/asteria-industries/commerce/tiers');
 assert.equal(detail.searchParams.get('partyId'),party);
 const back=new URL(commerceMapPartyReturnHref(org,party,detail.searchParams)!,'http://localhost');
 assert.equal(back.pathname,'/asteria-industries/commerce');
 assert.deepEqual(Object.fromEntries(back.searchParams),{view:'analysis',from:'2026-01-01',through:'2026-10-31',geoCountry:'FRA',geoRegion:'11',
  geoMetric:'opportunities','table.commerce-map-opportunities.search':'Atlas','table.commerce-map-opportunities.sort':'contribution',
  'table.commerce-map-opportunities.direction':'desc',geoContinent:'Europe',geoCountrySearch:'fr',geoCountrySort:'value'});
 assert.equal(commerceMapPartyReturnHref(org,'f5c00000-0000-4000-8000-000000000001',detail.searchParams),null);
 detail.searchParams.append('mapParty',party);
 assert.equal(commerceMapPartyReturnHref(org,party,detail.searchParams),null);
 detail.searchParams.set('mapParty',party);
 detail.searchParams.set('mapScope','view=analysis&geoCountry=FRA&geoCountry=USA&next=https://example.invalid');
 assert.equal(commerceMapPartyReturnHref(org,party,detail.searchParams),null);
});

test('the live contribution register and Tiers detail mount the selected measure and governed return',()=>{
 const source=readFileSync('src/components/p6/P6CommerceAnalysis.tsx','utf8');
 const tiers=readFileSync('src/components/commerce/ThirdPartiesWorkspace.tsx','utf8');
 assert.match(source,/const byVolume=geoMetric==='opportunities'/);
 assert.match(source,/key:'contribution',label:geographyCopy\.opportunityVolume,value:\(\)=>1/);
 assert.match(source,/key:'amount',label:copy\.pipeline,value:row=>row\.amount/);
 assert.match(source,/commerceMapPartyHref\(orgId,row\.organization\.id,context\)/);
 assert.match(tiers,/mode==='canonical'&&selectedParty\?commerceMapPartyReturnHref\(orgId,selectedParty\.id,workspaceSearch\)/);
 assert.match(tiers,/returnMap&&<Link href=\{returnMap\}/);
});
