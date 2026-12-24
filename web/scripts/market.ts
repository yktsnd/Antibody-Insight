import fs from 'node:fs';
import { initializeNumberingEngine } from '../src/domain/sequenceTools';
import { makeAntibodyDerivedMetrics } from '../src/domain/webviewData';

async function build(){
  await initializeNumberingEngine(fs.readFileSync('src/vendor/immunum/immunum_bg.wasm'));
  const inputs: Record<string,[string,string]>=JSON.parse(fs.readFileSync(0,'utf8'));
  const metrics=new Map<string,{metric:string;unit:string;conditions:string;source:string;members:{id:string;value:number}[]}>();
  for(const [name,[h,l]] of Object.entries(inputs)){
    for(const {metric,unit,conditions,source,value} of makeAntibodyDerivedMetrics(name,h,l,true)){
      if(!Number.isFinite(value))throw Error('Non-finite metric');
      if(!metrics.has(metric))metrics.set(metric,{metric,unit,conditions,source,members:[]});
      metrics.get(metric)!.members.push({id:name,value});
    }
  }
  process.stdout.write(JSON.stringify([...metrics.values()]));
}
void build();
