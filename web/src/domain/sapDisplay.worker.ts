import {computeStaticSap,parsePdbText,type SequenceToPdbMapping} from './structuralAlignment';

export type SapTask={key:string;pdb:string;chain:string;sequence:string;partner?:string;mapping?:SequenceToPdbMapping};
export type SapReply={key:string;result?:ReturnType<typeof computeStaticSap>;error?:string};

self.onmessage=({data}:MessageEvent<SapTask>)=>{
  const {key,pdb,chain,sequence,partner}=data;
  try{
    const parsed=parsePdbText(pdb);
    const rows=parsed.residuesByChain[chain];
    if(!data.mapping && rows?.map(r=>r.aa1).join('')!==sequence)throw Error('Coordinate mismatch');
    const mapping=data.mapping??{
      seqPosToResiKey:new Map(rows.map((r,i)=>[i+1,r.resiKey])),
      resiKeyToSeqPos:new Map(rows.map((r,i)=>[r.resiKey,i+1])),
      unobservedSeqPositions:[],
    };
    const result=computeStaticSap(parsed,chain,sequence,mapping,partner);
    postMessage({key,result});
  }catch(e){postMessage({key,error:e instanceof Error?e.message:'Unavailable'})}
};
