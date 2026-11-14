import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {ambiguousPulseParameters,pulseResourceLaunchHref,pulseResourceReturnHref,pulseWorkspaceDefaults} from '../../src/lib/business/assistantPreparationContext.ts';
import {readWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const resource='C2900000-0000-4000-8000-000000000019';
const origin=resource.toLowerCase();

test('Resource 360 launches the exact authorized Pulse absence context and restores its section after F5',()=>{
 const launch=pulseResourceLaunchHref('Asteria Industries',resource,'2026-11-01','2026-11-30','assignments');
 assert.ok(launch);
 const url=new URL(launch,'http://localhost');
 assert.equal(url.pathname,'/Asteria%20Industries/documents/automatisations');
 assert.deepEqual(Object.fromEntries(url.searchParams),{
  assistant_domain:'hr',assistant_intent:'hr-absence',assistant_resource:origin,
  assistant_absence_from:'2026-11-01',assistant_absence_to:'2026-11-30',
  assistant_resource_origin:origin,assistant_resource_from:'2026-11-01',assistant_resource_to:'2026-11-30',assistant_resource_section:'assignments',
 });
 const workspace=readWorkspaceQuery(url.searchParams,pulseWorkspaceDefaults);
 assert.equal(pulseResourceReturnHref('Asteria Industries',workspace.assistant_resource,workspace.assistant_resource_origin,
  workspace.assistant_resource_from,workspace.assistant_resource_to,workspace.assistant_resource_section),
 '/Asteria%20Industries/rh/ressources?resource='+origin+'&resource.from=2026-11-01&resource.to=2026-11-30&resource.section=assignments');
});

test('Pulse resource return fails closed on another resource, malformed period, section or duplicate context',()=>{
 assert.equal(pulseResourceReturnHref('nexa',origin,'c2900000-0000-4000-8000-000000000020','2026-11-01','2026-11-30','overview'),null);
 assert.equal(pulseResourceReturnHref('nexa',origin,origin,'2026-11-31','2026-12-01','overview'),null);
 assert.equal(pulseResourceReturnHref('nexa',origin,origin,'2026-11-01','2026-11-30','../admin'),null);
 assert.equal(pulseResourceLaunchHref('nexa','not-a-resource','2026-11-01','2026-11-30','overview'),null);
 const duplicate=new URLSearchParams({assistant_resource_origin:origin});
 duplicate.append('assistant_resource_origin',origin);
 assert.deepEqual(ambiguousPulseParameters(duplicate),['assistant_resource_origin']);
});

test('Pulse displays a bilingual exact Resource 360 return without inference or additional reads',()=>{
 const resourcePage=readFileSync('src/components/hr/Resource360.tsx','utf8');
 const pulsePage=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(resourcePage,/assistantHref=resourceOrigin&&allowedModules.includes\('documents'\)/);
 assert.match(resourcePage,/pulseResourceLaunchHref\(resourceOrigin,employeeId,period.from,period.to,section\)/);
 assert.match(pulsePage,/resourceOriginHref=resource&&intent\?\.id==='hr-absence'&&modules.includes\('resources'\)/);
 assert.match(pulsePage,/resourceOriginHref&&<Link href=\{resourceOriginHref\} prefetch=\{false\}/);
 assert.match(pulsePage,/returnToResource:'Revenir à Ressource 360'/);
 assert.match(pulsePage,/returnToResource:'Return to Resource 360'/);
 const scoped=pulsePage.slice(pulsePage.indexOf('const resourceOriginHref='),pulsePage.indexOf('const contextKey='));
 assert.doesNotMatch(scoped,/fetch\(|useQuery|analyze|mutation/i);
});
