import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('P6ONE AI remains the product while the conversational assistant is P6ONE Pulse',()=>{
 const assistant=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(assistant,/title="P6ONE Pulse"/);
 assert.match(assistant,/Assistant conversationnel de P6ONE AI/);
 assert.doesNotMatch(assistant,/P6ONE AI Assistant/);
 const sidebar=readFileSync('src/components/layout/Sidebar.tsx','utf8');
 assert.match(sidebar,/copy\.sidebar\.comingSoon/);
 assert.match(sidebar,/copy\.sidebar\.unavailableAi/);
 const shellCopy=readFileSync('src/lib/p6-ui/shellCopy.ts','utf8');
 assert.match(shellCopy,/comingSoon:\s*"À venir · LOT11"/);
 assert.match(shellCopy,/comingSoon:\s*"Coming soon · LOT11"/);
 const project=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(project,/P6PulseIcon[\s\S]+?Préparer le résumé avec P6ONE Pulse/);
 const resource=readFileSync('src/components/hr/Resource360.tsx','utf8');
 assert.match(resource,/P6PulseIcon[\s\S]+?Préparer la lecture des absences avec P6ONE Pulse/);
});

test('the Pulse pictogram is vector-only and connects exactly six domain nodes',()=>{
 const icon=readFileSync('src/components/branding/P6PulseIcon.tsx','utf8');
 assert.match(icon,/createLucideIcon\('P6Pulse'/);
 assert.equal((icon.match(/key:'domain-[1-6]'/g)??[]).length,6);
 assert.match(icon,/key:'pulse'/);
 assert.doesNotMatch(icon,/<img|\.png|\.jpe?g/i);
});
