import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CategoryValueColorRegistry,categoryBadgeColor} from '../../src/lib/business/semantics.ts';
test('document categories have distinct stable nominal colors; phase synonyms share one color',()=>{
 const categories=CategoryValueColorRegistry.document_category;
 assert.equal(new Set(Object.values(categories)).size,Object.keys(categories).length);
 for(const [code,color] of Object.entries(categories))assert.equal(categoryBadgeColor(code,'FR label','document_category'),color);
 assert.equal(categoryBadgeColor('avv et delivery','Avant-vente et réalisation','document_phase'),categoryBadgeColor('avv & delivery','Avant-vente et réalisation','document_phase'));
 assert.equal(categoryBadgeColor(null,'Non renseignée','document_category'),null);
});
