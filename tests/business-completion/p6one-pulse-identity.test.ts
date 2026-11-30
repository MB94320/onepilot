import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {navigationEntryForPath,visibleBusinessNavigation} from '../../src/lib/business/navigation.ts';

test('P6ONE AI remains the product while the conversational assistant is P6ONE Pulse',()=>{
 const assistant=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(assistant,/title="P6ONE Pulse"/);
 assert.match(assistant,/Assistant conversationnel de P6ONE AI/);
 assert.doesNotMatch(assistant,/P6ONE AI Assistant/);
 const project=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(project,/P6PulseIcon[\s\S]+?Préparer le résumé avec P6ONE Pulse/);
 const resource=readFileSync('src/components/hr/Resource360.tsx','utf8');
 assert.match(resource,/P6PulseIcon[\s\S]+?Préparer la lecture des absences avec P6ONE Pulse/);
});

test('P6ONE AI navigation requires both its entitlement and access to canonical document sources',()=>{
 assert.equal(visibleBusinessNavigation(['ai']).some(entry=>entry.key==='ai'),false);
 assert.equal(visibleBusinessNavigation(['documents']).some(entry=>entry.key==='ai'),false);
 assert.equal(visibleBusinessNavigation(['ai','documents']).find(entry=>entry.key==='ai')?.href,'/p6one-ai');
 assert.equal(navigationEntryForPath('/p6one-ai')?.key,'ai');
});
test('the Pulse pictogram is vector-only and connects exactly six domain nodes',()=>{
 const icon=readFileSync('src/components/branding/P6PulseIcon.tsx','utf8');
 assert.match(icon,/createLucideIcon\('P6Pulse'/);
 assert.equal((icon.match(/key:'domain-[1-6]'/g)??[]).length,6);
 assert.match(icon,/key:'pulse'/);
 assert.doesNotMatch(icon,/<img|\.png|\.jpe?g/i);
});
