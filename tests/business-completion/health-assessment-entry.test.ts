import test from 'node:test';
import assert from 'node:assert/strict';
import {healthAssessmentFields,healthAssessmentScores,assessedReportingReliability} from '../../src/lib/projects/projectHealthProjection.ts';
test('blank or partial assessments cannot become six perfect scores',()=>{assert.throws(()=>healthAssessmentScores({}));assert.throws(()=>healthAssessmentScores({schedule_score:100}));});
test('all explicit measured values including zero are preserved',()=>{const values=Object.fromEntries(healthAssessmentFields.map(([key],index)=>[key,index*10]));assert.deepEqual(healthAssessmentScores(values),values);});
test('out of range, nonnumeric and boolean assessments are rejected',()=>{const values=Object.fromEntries(healthAssessmentFields.map(([key])=>[key,80]));for(const value of [-1,101,false,'',NaN])assert.throws(()=>healthAssessmentScores({...values,risk_score:value}));});
test('default reporting reliability needs a dated assessment, zero is not missing',()=>{assert.equal(assessedReportingReliability({reporting_reliability_percent:60}),null);assert.equal(assessedReportingReliability({last_reporting_at:'2026-10-14',reporting_reliability_percent:0}),0);assert.equal(assessedReportingReliability({last_reporting_at:'2026-10-14',reporting_reliability_percent:60}),60);});
