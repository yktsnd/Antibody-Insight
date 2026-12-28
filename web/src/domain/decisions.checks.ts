import test from 'node:test';
import assert from 'node:assert/strict';
import {recordDecision,inspectDecision} from './decisions';
import {parseMeasurementDelimitedTextDetailed} from './sequenceTools';
import {measurementCsv,displayedMeasurement,isProjectDataset} from './webviewData';
import type {ProjectDataset} from './webviewTypes';
import {encodeView,decodeView} from './sharedView';
import type {WorkspaceSelection} from './workspaceSelection';

const base:ProjectDataset={id:'x',title:'Review',note:'',subtitle:'',defaultComponentId:'s',defaultPosition:1,
 defaultMetric:'Observed',components:[{id:'s',candidateId:'a',label:'Record',kind:'AA',sequence:'QQQ'}],
 candidates:[{id:'a',label:'A'}],structures:[],measurements:[]};
const header='candidate,metric,value,unit,kind,axis_name,axis_value,axis_unit,source_row,replicate_set';
const csv=[header,'a,Observed,2,U,EXP,Index,0,step,2,set','a,Observed,6,U,EXP,Index,2,step,4,set'].join('\n');
const rows=parseMeasurementDelimitedTextDetailed(csv,base.candidates).rows;
const p={...base,measurements:rows.map((r,i)=>({...r,id:'m'+i}))};
const view:WorkspaceSelection & {showDomains:boolean}={componentId:'s',compareId:'',position:2,scheme:'imgt',showDomains:true,showValues:false,
 plot:{xRow:-1,yRow:0,plotStyle:'bar',profileScope:'all',measureMode:'individual',logX:false,logY:false,showTapOverlay:false,measurementAxis:{name:'Index',unit:'step'}}};
test('Independent axis values never pool and survive results export and view restore',async()=>{
 assert.equal(rows.length,2);
 assert.equal(displayedMeasurement(p.measurements),null);
 assert.deepEqual(parseMeasurementDelimitedTextDetailed(measurementCsv(p),base.candidates).rows,rows);
 assert.equal(isProjectDataset(p),true);
 for(const bad of ['NaN','','1e-999']){
   assert.equal(parseMeasurementDelimitedTextDetailed(csv.replace('Index,2,','Index,'+bad+','),base.candidates).skippedRows,1);
 }
 const raw=await encodeView(p,view);
 assert.ok(!raw.includes('Index'));
 assert.deepEqual((await decodeView(p,raw)).plot,view.plot);
});
test('A decision follows its own evidence and flags a changed source or sequence',async()=>{
 const note=await recordDecision(p,view,'Hold','Check');
 const extra={...p,decisions:[note],candidates:[...p.candidates,{id:'b',label:'B'}],receipts:['candidate_id,source_row\nb,1']};
 assert.equal((await inspectDecision(extra,note)).view?.position,2);
 const replaced={...extra,components:[{...p.components[0],sequence:'QQL'}]};
 assert.deepEqual((await inspectDecision(replaced,note)).changes,['Sequences']);
 assert.equal((await inspectDecision(replaced,note)).view,undefined);
 const revised={...extra,measurements:[{...p.measurements[0],source:'New'},p.measurements[1]]};
 assert.deepEqual((await inspectDecision(revised,note)).changes,['Measurements']);
 assert.equal(isProjectDataset({...extra,decisions:[{...note,reason:{}}]}),false);
});
