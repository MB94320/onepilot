import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validatePostMortemPayload} from '../../src/lib/business/opportunityPostMortem.ts';
const base={postMortemRevision:0,closePostMortem:false,postMortem:{analysis:'QA narrative'},postMortemActions:[]};
test('post-mortem draft uses explicit version and narrative fields',()=>{assert.equal(validatePostMortemPayload(base),base);assert.throws(()=>validatePostMortemPayload({...base,amount:1}),/VALIDATION_ERROR/);assert.throws(()=>validatePostMortemPayload({...base,postMortemRevision:-1}),/VALIDATION_ERROR/);});
test('commercial closure requires causes, lessons and capitalization',()=>{assert.throws(()=>validatePostMortemPayload({...base,closePostMortem:true}),/POSTMORTEM_INCOMPLETE/);assert.doesNotThrow(()=>validatePostMortemPayload({...base,closePostMortem:true,postMortem:{analysis:'Cause QA',lessons:'Leçon QA',capitalization:'Standard QA'}}));});
test('forward SQL retains canonical masters and has no permission mutations',()=>{const sql=readFileSync(new URL('../../supabase/migrations/20261014123000_p6one_opportunity_postmortem_completion.sql',import.meta.url),'utf8');assert.doesNotMatch(sql,/\b(?:GRANT|REVOKE|CREATE POLICY|ALTER POLICY|ALTER ROLE|CREATE ROLE)\b/i);assert.doesNotMatch(sql,/CREATE TABLE/i);assert.match(sql,/INSERT INTO public\.project_actions/);assert.match(sql,/POSTMORTEM_CRITICAL_ACTION_OPEN/);assert.match(sql,/POSTMORTEM_STALE_REVISION/);assert.match(sql,/USE_GOVERNED_OPPORTUNITY_OUTCOME/);});
