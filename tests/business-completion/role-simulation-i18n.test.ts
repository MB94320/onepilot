import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ROLE_SIMULATION_PERSONAS} from '../../src/lib/admin/adminDirectory.ts';
import {getRoleSimulationCopy,roleSimulationPersonaCopy} from '../../src/components/authorization/RoleSimulationCopy.ts';

test('View as chrome and all personas are localized without changing identity',()=>{
 const fr=getRoleSimulationCopy('FR'),en=getRoleSimulationCopy('EN');
 assert.equal(fr.title,'Voir comme');
 assert.equal(en.title,'View as');
 assert.equal(en.stop,'Exit View as');
 for(const persona of ROLE_SIMULATION_PERSONAS){
  const localized=roleSimulationPersonaCopy(persona,'EN');
  assert.equal(localized.id,persona.id);
  assert.equal(localized.canonicalRole,persona.canonicalRole);
  assert.ok(localized.label.length>0,persona.id);
  assert.ok(localized.family.length>0,persona.id);
  assert.ok(localized.domain.length>0,persona.id);
 }
 assert.equal(roleSimulationPersonaCopy(ROLE_SIMULATION_PERSONAS.find(item=>item.id==='project_manager')!,'EN').label,'Project manager');
});

test('RoleSimulationBanner retains bounded server validation and reversible session calls',()=>{
 const source=readFileSync(new URL('../../src/components/authorization/RoleSimulationBanner.tsx',import.meta.url),'utf8');
 assert.match(source,/useShellLanguage\(\)/);
 assert.match(source,/getRoleSimulationCopy\(language\)/);
 assert.match(source,/ROLE_SIMULATION_PERSONAS\.find/);
 assert.match(source,/persona\.canonicalRole/);
 assert.match(source,/update\("POST",JSON\.stringify\(/);
 assert.match(source,/update\("DELETE"\)/);
 assert.match(source,/if\(updating\.current\)return/);
 assert.match(source,/if\(!response\.ok\)[\s\S]*?return;[\s\S]*?onStatusChange/);
 assert.match(source,/if\(next\.active!==\(method==="POST"\)\)throw/);
 assert.match(source,/onStatusChange\(\{\.\.\.next,available:true\}\)/);
 assert.match(source,/router\.refresh\(\)/);
 assert.doesNotMatch(source,/service_role|impersonat/i);
});
