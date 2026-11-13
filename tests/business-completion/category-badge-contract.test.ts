import {test} from 'node:test';
import assert from 'node:assert/strict';
import {badgeCategory,businessBadgeMetadata,categoryBadgeColor,measurementUnitBadgeColor,isMissingCategoryValue} from '../../src/lib/business/semantics.ts';
import {QualityReferences,qualityReferenceIsCategory,semanticEntry,type QualityReference} from '../../src/lib/business/taxonomies.ts';

test('every categorical field can use explicit metadata, including custom catalogues',()=>{
 for(const [key,label] of [['origin_type','Origine'],['channel','Canal'],['family','Famille'],['nature','Nature'],['analysis_method','Methode'],['response_strategy','Strategie'],['contract_type','Contrat'],['currency','Devise'],['country','Pays'],['profile','Profil']])assert.equal(businessBadgeMetadata({key,label})?.kind,'category',label);
 assert.equal(businessBadgeMetadata({key:'custom_xyz',label:'Domaine local',badge:{kind:'category',namespace:'tenant-catalog'}})?.namespace,'tenant-catalog');
 assert.equal(businessBadgeMetadata({key:'custom_xyz',label:'Choix',filter:{kind:'text',options:[{value:'a',label:'A'}]}})?.kind,'category');
 for(const label of ['Nom','Ressource','Commentaire','Heures','Adresse'])assert.equal(businessBadgeMetadata({key:label,label}),undefined,label);
 assert.equal(businessBadgeMetadata({key:'type',label:'Type',badge:false}),undefined);
});
test('origin colors distinguish Finance, Client and Projet and preserve canonical aliases',()=>{
 const colors=['Finance','Client','Projet'].map(value=>categoryBadgeColor(value));assert.equal(new Set(colors).size,3);
 assert.equal(categoryBadgeColor('finance'),categoryBadgeColor('Finance'));
 assert.equal(categoryBadgeColor('customer'),categoryBadgeColor('Client'));
 assert.equal(categoryBadgeColor('project'),categoryBadgeColor('Projet'));
 assert.equal(badgeCategory('Non-conformite'),'nonconformity');
});
test('categorical identity is stable across filtering, sorting and custom catalogue values',()=>{
 const first=['Interne','Externe','Partenaire'].map(value=>[value,categoryBadgeColor(value)] as const);
 for(const [value,color] of first.toReversed())assert.equal(categoryBadgeColor(value),color);
 assert.ok(categoryBadgeColor('catalogue-tenant-synthetique'));
 for(const value of [null,undefined,'','Non renseigne','Inconnu','NA','N/A','Non applicable']){assert.ok(isMissingCategoryValue(value),String(value));assert.equal(categoryBadgeColor(value),null);}
});
test('all governed nominal catalogues use categories while severity, priority and validation remain semantic',()=>{
 const semantic=['skill_requirement_importance','audit_status','risk_status','risk_scale','action_status','action_priority','nc_status','nc_severity','effectiveness'];
 for(const reference of Object.keys(QualityReferences) as QualityReference[])assert.equal(qualityReferenceIsCategory(reference),!semantic.includes(reference),reference);
 assert.equal(semanticEntry('Haute')?.tone,'danger');assert.equal(semanticEntry('Moyenne')?.tone,'warning');assert.equal(semanticEntry('Valide')?.tone,'success');assert.equal(semanticEntry('inconnu'),undefined);
 for(const label of ['Statut','Priorite','Validation','Decision'])assert.equal(businessBadgeMetadata({key:label,label})?.kind,'semantic');
});

test('every governed risk category is visually distinct, including all nominal categories beyond risk type',()=>{
 const colors=QualityReferences.risk_category.map(([code,label])=>categoryBadgeColor(code,label));
 assert.equal(new Set(colors).size,QualityReferences.risk_category.length);
});

test('reference identities containing a category name stay plain text, never random category colors',()=>{
 for(const [key,label] of [['origin_reference','Reference origine'],['source_id','Identifiant source'],['contract_type_id','Reference contrat'],['originCode','Code origine'],['source_file','Fichier source']]){
  const actual=businessBadgeMetadata({key,label});assert.equal(actual,undefined,label);
 }
});


test('measurement units have distinct non-alert colors across raw codes, FR labels and representations',()=>{
 const cases=[['hour','Heures','h'],['day','Jours','jours-homme'],['half_day','Demi-journées','demi-j'],['fte','ETP','FTE'],['minute','Minutes','min'],['week','Semaines','weeks'],['month','Mois','months'],['year','Années','years']];
 const expected=['requirement','finance','customer','audit','risk','project','supplier','resources'];
 for(const [index,aliases] of cases.entries())for(const value of aliases){
  assert.equal(measurementUnitBadgeColor(value),expected[index],value);
  for(const reference of ['measurement_unit','unit','Unité','absence_unit','capacity_unit'])assert.equal(categoryBadgeColor(value,value,reference),expected[index],reference+' '+value);
 }
 assert.equal(new Set(cases.map(([value])=>measurementUnitBadgeColor(value))).size,cases.length);
 for(const value of [null,undefined,'','Non renseigné','Unité non renseignée']){assert.equal(measurementUnitBadgeColor(value),null);assert.equal(categoryBadgeColor(value,String(value??''),'measurement_unit'),null);}
 assert.equal(businessBadgeMetadata({key:'absence_unit',label:'Unité'})?.namespace,'measurement_unit');
 assert.equal(businessBadgeMetadata({key:'period_unit',label:'Unité de période'})?.namespace,'measurement_unit');
 assert.equal(businessBadgeMetadata({key:'unit_id',label:'Identifiant unité'}),undefined);
 assert.equal(businessBadgeMetadata({key:'unit_cost',label:'Coût unitaire'}),undefined);
 assert.equal(categoryBadgeColor('finance','Finance'),'finance');
 assert.equal(categoryBadgeColor('qualification','Qualification','opportunity_stage'),'customer');
});
