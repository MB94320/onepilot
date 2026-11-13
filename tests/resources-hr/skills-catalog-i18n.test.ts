import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {getHrSkillsCopy,getHrSkillsPageCopy,hrSkillCatalogError,hrSkillCatalogStatusLabel,hrSkillCriticalityLabel} from '../../src/components/hr/HrSkillsCopy.ts';
import {resourceSkillCatalogStatus} from '../../src/lib/hr/resourceSkillCatalog.ts';

test('skills catalog, drawer, and editor expose complete FR/EN copy',()=>{
 const fr=getHrSkillsCopy('FR'),en=getHrSkillsCopy('EN');
 assert.equal(fr.catalog.title,'Catalogue canonique des compétences');
 assert.equal(en.catalog.title,'Canonical skills catalog');
 assert.equal(en.filter.inactive,'Inactive skills');
 assert.equal(en.drawer.levels,'N0–N4 expectations and evidence');
 assert.equal(en.editor.createTitle,'Create a skill');
 assert.match(en.editor.definitionsDescription,/does not validate a person’s skill/);
});

test('catalog states and validation failures are localized without changing values',()=>{
 assert.equal(hrSkillCatalogStatusLabel(resourceSkillCatalogStatus({is_active:true}),'EN'),'Active');
 assert.equal(hrSkillCatalogStatusLabel(resourceSkillCatalogStatus({is_active:true,archived_at:'2026-11-12'}),'FR'),'Inactive');
 assert.equal(hrSkillCatalogStatusLabel(resourceSkillCatalogStatus({is_active:null}),'FR'),'Statut non renseigné');
 assert.equal(hrSkillCatalogStatusLabel(resourceSkillCatalogStatus({}),'EN'),'Status not provided');
 assert.equal(hrSkillCriticalityLabel('critical','EN'),'Critical');
 assert.equal(hrSkillCriticalityLabel('important','FR'),'Importante');
 assert.equal(hrSkillCriticalityLabel('unknown','EN'),null);
 assert.equal(hrSkillCatalogError('DUPLICATE','EN'),'This code is already used in the catalog. No name-based matching is performed.');
 assert.equal(hrSkillCatalogError('Le classement a changé. Rechargez le catalogue.','EN'),'The classification changed. Reload the catalog.');
});

test('skills consumers keep canonical table, commands, permissions, and technical values',()=>{
 const library=readFileSync(new URL('../../src/components/hr/ResourceSkillLibraryWorkspace.tsx',import.meta.url),'utf8');
 const editor=readFileSync(new URL('../../src/components/hr/ResourceSkillCatalogEditor.tsx',import.meta.url),'utf8');
 for(const source of [library,editor]){
  assert.match(source,/useP6SelectorLanguage\(\)/);
  assert.match(source,/getHrSkillsCopy\(language\)/);
 }
 assert.match(library,/library_status:'active'/);
 assert.match(library,/canCopy=\{cap\.canExport\}/);
 assert.match(library,/canExport=\{cap\.canExport\}/);
 assert.match(editor,/from\('hr_skill_catalog'\)/);
 assert.match(editor,/organization_id:organizationId/);
 assert.match(editor,/value="standard"/);
 assert.match(editor,/value="important"/);
 assert.match(editor,/value="critical"/);
});

test('catalog scope and criteria copy are localized and the table caption receives plain text',()=>{
 const page=readFileSync(new URL('../../src/components/hr/HrTalentModulePage.tsx',import.meta.url),'utf8');
 const library=readFileSync(new URL('../../src/components/hr/ResourceSkillLibraryWorkspace.tsx',import.meta.url),'utf8');
 const table=readFileSync(new URL('../../src/components/p6/P6DataTable.tsx',import.meta.url),'utf8');
 const fr=getHrSkillsPageCopy('FR'),en=getHrSkillsPageCopy('EN');
 assert.equal(fr.kpis.chapters[0],'Chapitres représentés');
 assert.equal(en.kpis.chapters[0],'Chapters represented');
 assert.equal(en.tabs.catalog,'Catalog and expectations');
 assert.match(en.help.steps[1].description,/N0–N4 expectations/);
 assert.match(fr.help.steps[1].description,/attendus N0 à N4/);
 assert.match(page,/resourceSkillRepresentedChapterCount\(activeLibraryCatalog\)/);
 assert.match(page,/getHrSkillsPageCopy\(useP6SelectorLanguage\(\)\)/);
 assert.match(page,/<PageTutorial compact \{\.\.\.skillCopy\.help\}\/>/);
 assert.match(table,/<p data-p6-table-caption[^>]*>\{legend\}<\/p>/);
 assert.match(library,/filters=\{statusControl\}.*legend=\{copy\.catalog\.legend\}/);
 assert.doesNotMatch(library,/legend=\{\s*</);
});
