import {useEffect,useRef,useState,type RefObject,type PointerEvent} from 'react';

// Scroll the actual alignment. Panning must not move the selected atom.
export function SequenceWindow({body,columns,selected,diffs,direct=false}:{
  direct?:boolean;body:RefObject<HTMLDivElement|null>;columns:number;selected:number;diffs:ReadonlySet<number>
}){
  const [view,setView]=useState({left:0,width:1});
  const offset=useRef(0);
  const target=()=>direct?body.current:body.current?.querySelector<HTMLElement>('.aln-blocks');
  useEffect(()=>{
    const el=target();
    if(!el)return;
    const sync=()=>{if(el.scrollWidth)setView({left:el.scrollLeft/el.scrollWidth,width:Math.min(1,el.clientWidth/el.scrollWidth)})};
    const ro=new ResizeObserver(sync);
    ro.observe(el);
    el.addEventListener('scroll',sync);
    sync();
    return ()=>{ro.disconnect();el.removeEventListener('scroll',sync)};
  },[body,columns,diffs]);
  function move(e:PointerEvent<HTMLDivElement>,start=false){
    const el=target();
    if(!el)return;
    const box=e.currentTarget.getBoundingClientRect();
    const p=(e.clientX-box.left)/box.width;
    if(start){
      e.currentTarget.setPointerCapture(e.pointerId);
      offset.current=p>=view.left&&p<=view.left+view.width?p-view.left:view.width/2;
    }
    if(start||e.currentTarget.hasPointerCapture(e.pointerId))el.scrollLeft=(p-offset.current)*el.scrollWidth;
  }
  const first=Math.floor(view.left*columns)+1,last=Math.min(columns,Math.ceil((view.left+view.width)*columns));
  return <div className="sequence-map">
    <span>1</span>
    <div role="scrollbar" aria-orientation="horizontal" aria-controls={direct?"focus-sequence":"sequenceBody"} aria-label="Pan sequence"
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(view.left/Math.max(1-view.width,0.0001)*100)}
      aria-valuetext={'Columns '+first+'–'+last+' of '+columns} tabIndex={0}
      onKeyDown={e=>{
        const el=target();if(!el)return;
        const steps:Record<string,number>={ArrowRight:36,ArrowLeft:-36,Home:-el.scrollWidth,End:el.scrollWidth,PageUp:-el.clientWidth,PageDown:el.clientWidth};
        if(Object.hasOwn(steps,e.key)){e.preventDefault();e.stopPropagation();el.scrollLeft+=steps[e.key]}
      }} onPointerDown={e=>move(e,true)} onPointerMove={e=>move(e)}>
      {[...diffs].map(i=><i key={i} style={{left:100*(i+.5)/columns+'%'}}/>)}
      <b style={{left:100*(selected+.5)/columns+'%'}}/>
      <span style={{left:100*view.left+'%',width:100*view.width+'%'}}>⠿</span>
    </div>
    <span>{columns}</span>
  </div>
}
