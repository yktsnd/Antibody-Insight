import assert from 'node:assert/strict';
import test from 'node:test';
import { availableAxes, axisContextKey, axisContexts, axisKey, measurementPlotTrace } from './measurementPlotTrace';
import { createSyntheticExampleProject, measurementContextKey } from './webviewData';
import type { MeasurementObservation } from './webviewTypes';

const project = createSyntheticExampleProject();
const first: MeasurementObservation = {
  id:'r1', candidateId:project.candidates[0].id, metric:'Signal', value:0, unit:'AU', kind:'EXP',
  conditions:'Buffer A', source:'Plate 1', replicateSet:'S1', sample:'A1',
  axisName:'Concentration', axisUnit:'nM', axisValue:0, sourceRow:2,
};
const rows: MeasurementObservation[] = [first,
  {...first,id:'r2',value:4,axisValue:2,sourceRow:3},
  {...first,id:'r3',value:6,axisValue:2,statistic:'Mean',n:4,sourceRow:4},
  {...first,id:'r4',value:8,axisValue:2,conditions:'Buffer B',sourceRow:5},
  {...first,id:'r5',value:9,axisValue:2,source:'Plate 2',sourceRow:6},
  {...first,id:'r6',value:7,axisValue:2,axisUnit:'µM',sourceRow:7},
];
const data = {...project,measurements:rows};

test('Numeric axes require explicit names and units and keep distinct units separate',()=>{
  const axes=availableAxes(rows);
  assert.deepEqual(axes,[{name:'Concentration',unit:'nM'},{name:'Concentration',unit:'µM'}]);
  assert.notEqual(axisKey(axes[0]),axisKey(axes[1]));
  assert.equal(axisContexts(rows,axes[0]).length,3);
  assert.equal(axisContexts(rows,axes[1]).length,1);
  assert.equal(axisContextKey(rows[0]),axisContextKey(rows[1]));
  assert.notEqual(measurementContextKey(rows[0]),measurementContextKey(rows[1]));
});

test('Individual points preserve zero, context and source; supplied summaries are not points',()=>{
  const trace=measurementPlotTrace(data,'Signal',axisContextKey(first),'axis');
  assert.deepEqual(trace.filter(e=>e.included).map(e=>[e.row.id,e.row.axisValue,e.row.value,e.row.sourceRow]),
    [['r1',0,0,2],['r2',2,4,3]]);
  assert.equal(trace[2].reason,'Summary or reported value only');
  assert.deepEqual(trace.slice(3).map(e=>e.reason),Array(3).fill('Other measurement context'));
  assert.equal(trace[1].row.replicateSet,'S1');
});

test('Missing X values and ambiguous candidate values have explicit exclusions',()=>{
  const missing={...first,id:'missing',axisValue:undefined};
  const trace=measurementPlotTrace({...data,measurements:[missing]},'Signal',axisContextKey(first),'axis');
  assert.equal(trace[0].reason,'Numeric X value unavailable');
  const ambiguous=[{...first,replicateSet:undefined,axisName:undefined,axisUnit:undefined,axisValue:undefined},
    {...first,id:'other',replicateSet:undefined,axisName:undefined,axisUnit:undefined,axisValue:undefined}];
  const candidate=measurementPlotTrace({...data,measurements:ambiguous},'Signal',measurementContextKey(ambiguous[0]),'candidate');
  assert.ok(candidate.every(e=>!e.included && e.reason==='Ambiguous or unsupported values'));
  const paired=measurementPlotTrace({...data,measurements:[ambiguous[0]]},'Signal',
    measurementContextKey(ambiguous[0]),'candidate',new Set());
  assert.equal(paired[0].reason,'Other axis unavailable or ambiguous');
});

test('Individual and summary views distinguish the supplied row from replicate readings',()=>{
  const context=measurementContextKey(rows[1]);
  const individual=measurementPlotTrace(data,'Signal',context,'individual');
  const summary=measurementPlotTrace(data,'Signal',context,'summary');
  assert.deepEqual(individual.filter(e=>e.included).map(e=>e.row.id),['r2']);
  assert.deepEqual(summary.filter(e=>e.included).map(e=>e.row.id),[]);
  assert.ok(summary.filter(e=>e.row.id==='r2' || e.row.id==='r3').every(e=>e.reason==='Ambiguous summary'));
  const separate={...data,measurements:[rows[1],{...rows[2],candidateId:project.candidates[1].id}]};
  const clear=measurementPlotTrace(separate,'Signal',context,'summary');
  assert.deepEqual(clear.filter(e=>e.included).map(e=>[e.row.id,e.reason]),
    [['r2','Calculated mean'],['r3','Reported mean']]);
});
