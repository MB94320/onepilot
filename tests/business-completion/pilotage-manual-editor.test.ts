import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pilotageEditorPayload,pilotagePercentInput,requirePilotageSavedRow} from '../../src/lib/pilotage/manualEditor.ts';

const report={title:' Rapport ',status:'published',report_type:'executive',frequency:'monthly',reliability_percent:'0',generated_at:'2026-01-10',source_modules:['quality']};
const objective={title:'Objectif',status:'open',priority:'medium',strategic_axis:'quality',confidence_percent:'0',baseline_value:'0',current_value:'0',target_value:'100',source_module:'projects'};

test('manual edits preserve real zero and never send machine provenance',()=>{
 assert.equal(pilotagePercentInput(0),'0');
 assert.equal(pilotagePercentInput(null),'60');
 const reports=pilotageEditorPayload('reports',report);
 assert.equal(reports.reliability_percent,0);
 assert.equal(reports.title,'Rapport');
 assert.equal(reports.period_start,null);
 assert.equal(reports.period_end,null);
 assert.ok(!('generated_at' in reports));
 assert.ok(!('source_modules' in reports));
 const objectives=pilotageEditorPayload('objectives',objective);
 assert.equal(objectives.confidence_percent,0);
 assert.equal(objectives.current_value,0);
 assert.ok(!('source_module' in objectives));
});

test('manual editing rejects invalid dates, inverted periods and invalid percentages',()=>{
 assert.throws(()=>pilotageEditorPayload('reports',{...report,period_start:'2026-02-31'}),/date valide/);
 assert.throws(()=>pilotageEditorPayload('reports',{...report,period_start:'2026-02-25',period_end:'2026-02-01'}),/fin de période/);
 assert.throws(()=>pilotageEditorPayload('objectives',{...objective,start_date:'2026-02-25',target_date:'2026-02-01'}),/échéance/);
 assert.throws(()=>pilotageEditorPayload('reports',{...report,reliability_percent:''}),/pourcentage/);
 assert.throws(()=>pilotageEditorPayload('objectives',{...objective,confidence_percent:'101'}),/pourcentage/);
 assert.equal(pilotageEditorPayload('reports',{...report,period_start:'2026-11-11'}).period_start,'2026-11-11');
});

test('the editor closes only on confirmation of the expected row',()=>{
 assert.doesNotThrow(()=>requirePilotageSavedRow({data:{id:'id'},error:null},'id'));
 for(const result of [{data:null,error:null},{data:{id:'foreign'},error:null},{data:{id:'id'},error:{message:'private'}}]){
  assert.throws(()=>requirePilotageSavedRow(result,'id'),/non confirmée/);
 }
});
