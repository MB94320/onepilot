import {test} from 'node:test';
import {categoryBadgeColor} from '../../src/lib/business/semantics.ts';
import assert from 'node:assert/strict';
import {operationalStatusEntry,operationalStatusIsMastered,operationalStatusIsTerminal,semanticEntry} from '../../src/lib/business/taxonomies.ts';
test('nonconformity cannot become green by matching the word conforme',()=>{
 assert.equal(operationalStatusEntry('non_conform').tone,'danger');
 assert.equal(operationalStatusEntry('Non conforme').tone,'danger');
 assert.equal(operationalStatusEntry('conform').tone,'success');
});
test('risk monitoring reuses its governed French semantic',()=>{
 assert.deepEqual(operationalStatusEntry('monitoring'),{label:'Sous surveillance',tone:'warning'});
});

test('contextual states use their own canonical meaning, not the first matching enum catalogue',()=>{
 assert.equal(operationalStatusEntry('in_progress','project_risks').label,'En analyse');
 assert.equal(operationalStatusEntry('in_progress','project_nonconformities').label,'En traitement');
 assert.equal(operationalStatusEntry('in_progress','project_actions').label,'En cours');
 assert.equal(operationalStatusEntry('in_progress','project_deliverables').label,'En cours');
 assert.equal(operationalStatusEntry(null,'project_deliverables').tone,'neutral');
 assert.equal(operationalStatusEntry('invalid','project_nonconformities').tone,'neutral');
});
test('absent and unknown state are neither implicitly open nor healthy',()=>{
 assert.deepEqual(operationalStatusEntry(null),{label:'Non renseigné',tone:'neutral'});
 assert.equal(operationalStatusEntry('unmapped_backend_code').tone,'neutral');
 assert.equal(operationalStatusEntry('unmapped_backend_code').label,'Valeur historique à requalifier');
});
test('terminal lifecycle is not inferred from badge color',()=>{
 assert.equal(operationalStatusEntry('closed').tone,'neutral');
 assert.equal(operationalStatusIsMastered('closed'),true);
 assert.equal(operationalStatusIsTerminal('cancelled'),true);
 assert.equal(operationalStatusIsMastered('cancelled'),false);
 assert.equal(operationalStatusEntry('active').tone,'success');
 assert.equal(operationalStatusIsTerminal('active'),false);
 assert.equal(operationalStatusIsMastered('active'),false);
 assert.equal(operationalStatusIsTerminal(null),false);
});

// Presentation aliases must not alter workflow codes, labels or unknown states.
test('French feminine labels preserve canonical lifecycle tones across modules',()=>{
 for(const [label,code] of [['Approuvée','APPROVED'],['Validée','VALIDATED'],['Acceptée','ACCEPTED'],['Refusée','REJECTED'],['Planifiée','PLANNED'],['Livrée','DELIVERED'],['Expirée','EXPIRED'],['Révoquée','REVOKED'],['Suspendue','SUSPENDED']]){
  assert.equal(semanticEntry(label)?.tone,semanticEntry(code)?.tone,label);
  assert.equal(semanticEntry(label)?.label,label);
 }
 assert.equal(semanticEntry('Non approuvée'),undefined);
 assert.equal(semanticEntry('Approbation inconnue'),undefined);
 assert.equal(semanticEntry('Non conforme')?.tone,'danger');
 assert.equal(semanticEntry('Annulée')?.tone,'neutral');
});

test('draft and cancellation have distinct governed presentation without changing decision semantics',()=>{
 assert.deepEqual(semanticEntry('in_review'),{label:'En revue',tone:'warning'});
 assert.equal(semanticEntry('Brouillon')?.tone,'neutral');
 assert.equal(semanticEntry('draft')?.badgeColor,'preparation');
 assert.equal(semanticEntry('Annulée')?.tone,'neutral');
 assert.equal(semanticEntry('Annulée')?.badgeColor,undefined);
 assert.equal(operationalStatusIsMastered('draft'),false);
 assert.equal(operationalStatusIsMastered('cancelled'),false);
 assert.equal(semanticEntry('unknown')?.badgeColor,undefined);
});

test('prepared onboarding or review is identifiable without claiming a completed validation',()=>{
 assert.equal(semanticEntry('Préparé')?.tone,'info');
 assert.equal(semanticEntry('prepared')?.label,'Préparé');
 assert.equal(operationalStatusIsMastered('prepared'),false);
 assert.equal(operationalStatusIsTerminal('prepared'),false);
});

test('staffing and Resource360 share distinct assignment states and partial coverage stays a warning',()=>{
 const displays=['Proposée','Planifiée','Confirmée','Active','Terminée','Annulée'].map(label=>{const entry=semanticEntry(label);assert.ok(entry,label);return entry.badgeColor??entry.tone;});
 assert.equal(new Set(displays).size,6);
 assert.equal(semanticEntry('partially_staffed')?.tone,'warning');
 assert.equal(semanticEntry('Couvert')?.tone,'success');
 assert.equal(semanticEntry('proposed')?.tone,'info');
 assert.equal(semanticEntry('confirmed')?.tone,'success');
});

test('opportunity stages use a stable distinct nominal palette without changing their canonical codes',()=>{
 const keys=['discovery','qualification','proposal','negotiation','won','lost'];
 const colors=keys.map(key=>categoryBadgeColor(key,key,'opportunity_stage'));
 assert.equal(new Set(colors).size,keys.length);
 assert.equal(categoryBadgeColor('qualification','Qualification','opportunity_stage'),'customer');
 assert.equal(categoryBadgeColor('qualification','Calificación','opportunity_stage'),'customer');
 assert.equal(categoryBadgeColor(null,'Non renseigné','opportunity_stage'),null);
 assert.equal(categoryBadgeColor('finance','Finance'),'finance');
});


test('HR review workflow has distinct canonical phase presentation without implying final approval',()=>{
 const sent=semanticEntry('sent_to_manager'),manager=semanticEntry('manager_approved'),hr=semanticEntry('hr_provisional');
 assert.equal(sent?.tone,'info');assert.equal(sent?.badgeColor,'transmission');
 assert.equal(manager?.tone,'success');assert.equal(manager?.badgeColor,'confirmation');
 assert.equal(hr?.tone,'warning');assert.equal(hr?.badgeColor,'provisional');
 assert.equal(new Set([sent?.badgeColor,manager?.badgeColor,hr?.badgeColor,semanticEntry('completed')?.badgeColor]).size,4);
 assert.equal(operationalStatusIsMastered('hr_provisional'),false);
 assert.equal(semanticEntry('future_hr_phase'),undefined);
});
