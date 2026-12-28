// From web: node --import tsx scripts/verify-anchors.cjs
const {mapSequenceToPdb}=require('../src/domain/structuralAlignment.ts');
const assert=require('node:assert/strict');
const inputs=Array.from({length:30},(_,i)=>(i+2).toString(2).slice(1).replaceAll('0','A').replaceAll('1','G'));
for(const a of inputs)for(const b of inputs){
  let best=-Infinity,common=[];
  function all(i,j,score,pairs){
    if(i===a.length&&j===b.length){
      if(score>best){best=score;common=pairs}
      else if(score===best)common=common.filter(p=>pairs.includes(p));
      return;
    }
    if(i<a.length)all(i+1,j,score-2,pairs);
    if(j<b.length)all(i,j+1,score-2,pairs);
    if(i<a.length&&j<b.length){
      const same=a[i]===b[j];
      all(i+1,j+1,score+(same?4:-1),same?[...pairs,(i+1)+'-'+(j+1)]:pairs);
    }
  }
  all(0,0,0,[]);
  let res=mapSequenceToPdb(a,[...b].map((aa1,i)=>({aa1,resiKey:String(i+1)})),true);
  assert.deepEqual([...res.seqPosToResiKey].map(x=>x.join('-')),common)
}
console.log(inputs.length**2,'pairs verified');
