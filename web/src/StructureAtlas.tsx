import {DesktopProjects} from './WindowsWorkspace';
import {NumberingSwitch} from './components/webview/NumberingSwitch';
import { useEffect, useRef, useState } from 'react';
import {atlasNumbering} from './domain/residueInspection';
import type {NumberingScheme} from './domain/webviewTypes';
import {SequenceWindow} from './components/webview/SequenceWindow';
import { ArrowLeft, ArrowRight, ExternalLink, Link2, Moon, RotateCcw, Sun } from 'lucide-react';
import { type AtlasEntry, atlasColor, atlasProject, entries, topics } from './domain/atlas';
import { PaneFrame } from './components/webview/PaneActions';
import { StructuresPane } from './components/webview/StructuresPane';
import { PUBLIC_DEMO } from './domain/demoMode';
import { openProjectFiles, projectFiles, projectOpenError } from './domain/openProject';
import { createCopy, listCopies, type ProjectCopy } from './domain/localProjectStore';
import { isProjectDataset } from './domain/webviewData';
import {atlasRole} from './domain/atlasCatalog';
import {Market} from './Market';
import {pdbCode} from './domain/pdbArchive';
import {TapGallery} from './TapGallery';
import './atlas.css';

function Directory({onPreview}:{onPreview:(f:File)=>void}) {
  const [copies,setCopies] = useState<ProjectCopy[]>([]);
  const projectInput = useRef<HTMLInputElement>(null);
  const [opening,setOpening] = useState(false);
  const [error,setError] = useState('');
  const open = async (files:File[]) => {
    if (!files.length || opening || PUBLIC_DEMO) return;
    if(files.length===1 && /\.pdb$/i.test(files[0].name)){onPreview(files[0]);return}
    setOpening(true);
    setError('');
    try {
      const key = await openProjectFiles(files);
      location.assign('?workspace=1&copy='+key);
    } catch (err) {
      setError(projectOpenError(err));
      setOpening(false);
    }
  };
  useEffect(()=>{
    if (!PUBLIC_DEMO) void listCopies().then(setCopies).catch(()=>setCopies([]));
  },[]);
  const [query, setQuery] = useState('');
  const [archive,setArchive]=useState('');
  const [invalid,setInvalid]=useState(false);
  const [expanded,setExpanded]=useState<number[]>([]);
  const filtered = entries.filter(e => [e.id, e.title, e.note, ({Trastuzumab:"Herceptin",Pembrolizumab:"Keytruda",Adalimumab:"Humira"} as Record<string,string>)[e.title.split(" ")[0]], ...topics[e.topic]].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  return <main id="workspace" className="atlas-directory"
    onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); }}
    onDrop={event => {
      event.preventDefault();
      if (!PUBLIC_DEMO) void open(Array.from(event.dataTransfer.files));
    }}>
    <div className="atlas-intro">
      <div><small>STRUCTURE EXAMPLES</small><h1>What would you like to see?</h1></div>
      <input type="search" aria-label="Search structures" placeholder="Search these 10 examples" value={query} onChange={e=>setQuery(e.target.value)} />
    </div>
    <form className="archive-open" onSubmit={e=>{
      e.preventDefault();
      const id=pdbCode(archive);
      if(!id){setInvalid(true);return}
      location.assign('?pdb='+id);
    }}>
      <label htmlFor="archive-id">Open a PDB structure</label>
      <input id="archive-id" placeholder="e.g. 1MLC" value={archive} maxLength={18} onChange={e=>{setArchive(e.target.value);setInvalid(false)}}/>
      <button type="submit">Open in 4 panes →</button>
      <label className="drop-pdb">Drop or open .pdb<input type="file" accept=".pdb" onChange={e=>{
        const f=e.target.files?.[0];if(!f)return;
        onPreview(f);e.target.value='';
      }}/></label>
      <small>{invalid?'Enter a 4-character or extended PDB ID.':'Protein chains · Only the ID goes to RCSB / PDBe'}</small>
    </form>
    {!PUBLIC_DEMO && <div className="atlas-projects">
      <input type="file" accept={projectFiles} multiple hidden ref={projectInput}
        aria-label="Web project and optional view" onChange={event=>{
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          void open(files);
        }}/>
      <button type="button" disabled={opening} onClick={()=>projectInput.current?.click()}>
        {opening ? 'Opening…' : 'Open project…'}
      </button>
      <small>Select JSON with or without .aiview · Opens a local copy</small>
      {error && <div role="alert">{error}</div>}
    </div>}
    {copies.length > 0 && <details className="atlas-copies">
      <summary>Local projects ({copies.length})</summary>
      {copies.map(({key,title}) => <div key={key}><a href={'?workspace=1&copy='+key}>
        {key.startsWith('atlas-') && title !== key.split('-')[1] ? key.split('-')[1]+' · ' : ''}{title} · {new Date(Number(key.split('-')[2])).toLocaleString()}
      </a></div>)}
    </details>}
    <div className="atlas-topics">
      {topics.map(([label,question],i)=>{
        const items = filtered.filter(e=>e.topic===i);
        if (!items.length) return null;
        const open=expanded.includes(i) || !!query.trim();
        return <section key={label}>
          <a className="atlas-cover" href={'?pdb='+items[0].id}>
            <div><small>{label}</small><code>{items[0].id} <ArrowRight size={14}/></code></div>
            <img src={import.meta.env.BASE_URL+'atlas/'+items[0].id+'.webp'} alt="" />
            <h2>{question}</h2>
          </a>
          {!query.trim() && <button className="atlas-expand" aria-expanded={open} onClick={()=>setExpanded(open?expanded.filter(x=>x!==i):[...expanded,i])}>{open?'Hide list':'All '+items.length+' structures'} {open?'−':'+'}</button>}
          <div className={open?'':'atlas-collapsed'}>{items.map(e=><a key={e.id} href={'?pdb='+e.id} className="atlas-row">
            <code>{e.id}</code><span>{e.title}</span><small>{e.resolution} Å</small>
          </a>)}</div>
        </section>;
      })}
    </div>
    {!filtered.length && <p role="status">No match in the ten examples. {pdbCode(query)&&<a href={'?pdb='+pdbCode(query)}>Open {pdbCode(query)} from PDB →</a>} <button onClick={()=>setQuery('')}>Clear</button></p>}
    <div className="atlas-paths">
      <a href="?market=1"><strong>Antibody products</strong><small>US · EU · Japan · pI &amp; more</small></a>
      <a href="?example=compare&plot=tap2"><strong>Compare C098 &amp; C099</strong><small>Plot → sequence → 3D</small></a>
      <a href="?tap=cohort"><strong>Explore TAP-2</strong><small>5 metrics · 664 clinical-stage Fvs</small></a>
    </div>
    <div className="atlas-bottom"><span>10 PDB examples · Protein coordinates only</span>
      <a href="?market=properties">US reference distributions →</a>
      <a href="https://github.com/yktsnd/Antibody-Insight/issues/new" target="_blank" rel="noreferrer">Give feedback ↗</a>
    </div>
  </main>;
}

function Explorer({entry, theme}:{entry:AtlasEntry; theme:'light'|'dark'}) {
  const [data,setData]=useState<ReturnType<typeof atlasProject>>();
  const [features,onFeatures]=useState<import('./domain/chemistry').Feature[]>([]);
  const [selectedFeature,choose]=useState(-1);
  const [creating,setCreating]=useState(false);
  const [failed,setFailed]=useState(false);
  const [scheme,setScheme]=useState<NumberingScheme>(new URLSearchParams(location.search).get('scheme')==='kabat'?'kabat':'imgt');
  const [chain,setChain]=useState(Object.keys(entry.chains)[0]);
  const [position,setPosition]=useState(1);
  const strip=useRef<HTMLDivElement>(null);
  const [partner,setPartner]=useState('');
  useEffect(()=>{
    const el=strip.current;
    const current=el?.querySelector<HTMLElement>('[aria-pressed=true]');
    if(el && current)el.scrollLeft=current.offsetLeft-(el.clientWidth-current.offsetWidth)/2;
  },[chain,position,data]);
  const [full,setFull]=useState(false);
  const [feedback,setFeedback]=useState('');
  const details=useRef<HTMLDialogElement>(null);
  const route=new URLSearchParams(location.search);
  useEffect(()=>{
    const cancel=new AbortController();
    fetch(import.meta.env.BASE_URL+'structures/atlas/'+entry.id+'.pdb',{signal:cancel.signal})
      .then(response=>{if(!response.ok)throw Error();return response.text()})
      .then(text=>{
        if(cancel.signal.aborted)return;
        const loaded=atlasProject(entry,text);
        const selected=route.get('chain') || '';
        const key=route.get('residue');
        if(Object.hasOwn(entry.chains,selected)){
          setChain(selected);
          const index=loaded.parsed.residuesByChain[selected].findIndex(r=>r.resiKey===key);
          if(index>=0)setPosition(index+1);
          else if(key)setFeedback('Residue unavailable. Showing first observed residue.');
        } else if(selected) setFeedback('Chain unavailable. Showing the first chain.');
        setData(loaded);
      }).catch(()=>{if(!cancel.signal.aborted)setFailed(true)});
    return ()=>cancel.abort();
  },[entry]);
  if(failed)return <main id="workspace" className="atlas-directory" role="alert">Could not load {entry.id}. <button onClick={()=>location.reload()}>Retry</button> <a href="?">All examples</a></main>;
  if(!data)return <main id="workspace" className="atlas-directory" role="status">Opening {entry.id}…</main>;
  const {project,parsed}=data;
  const component=project.components.find(c=>c.id.endsWith('-'+chain))!;
  const residues=parsed.residuesByChain[chain];
  const selected=residues[position-1];
  const rows=atlasNumbering(project,component,scheme);
  const source='https://www.rcsb.org/structure/'+entry.id;
  const change=(next:number)=>{setPosition(next);setFeedback('')};
  const local=['127.0.0.1','localhost','[::1]'].includes(location.hostname);
  const startProject = async () => {
    if (creating || PUBLIC_DEMO) return;
    setCreating(true);
    try {
      const starter = {
        ...project, defaultComponentId:component.id, defaultPosition:position, inspection:{scheme},
        candidates:project.candidates.map(c=>({...c,source:'PDB '+entry.id})),
        structures:project.structures.map(s=>({...s,sourceNote:'PDB '+entry.id+' · Observed coordinates only'})),
      };
      if (!isProjectDataset(starter)) throw Error('Invalid example');
      const key = await createCopy(entry.id,starter);
      location.assign('?workspace=1&copy='+key);
    } catch {
      setFeedback('Could not create a project. Check local browser storage and retry.');
      setCreating(false);
    }
  };
  const copy=async(reference=false)=>{
    if(reference){
      const label='PDB '+entry.id+' · '+chain+':'+selected.resiKey+' · '+selected.resn;
      try{await navigator.clipboard.writeText(label);setFeedback('Copied · '+label)}
      catch{setFeedback(label)}
      return;
    }
    const url=new URL(location.pathname,location.origin);
    url.search=new URLSearchParams({pdb:entry.id,chain,residue:selected.resiKey,focus:'1',scheme}).toString();
    try {await navigator.clipboard.writeText(url.href);setFeedback('Link copied · '+entry.id+' '+chain+':'+selected.resiKey)}
    catch {setFeedback(url.href)}
  };
  const peers=entries.filter(e=>e!==entry).sort((a,b)=>Number(b.topic===entry.topic)-Number(a.topic===entry.topic))
    .flatMap(e=>Object.entries(e.chains).filter(([c])=>atlasRole({...component,id:'atlas-'+e.id+'-'+c,candidateId:'atlas-'+e.id})===atlasRole(component))
      .map(([c,label])=>({key:e.id+':'+c,title:e.id+' · '+label+' '+c})));
  const peer=peers.find(p=>p.key===partner)??peers[0];
  const [vs,other]=peer?.key.split(':')??[];
  const compareUrl=peer?'?'+new URLSearchParams({example:'atlas',pdb:entry.id,chain,residue:selected.resiKey,vs,other,scheme}):'';
  return <main id="workspace" className={'atlas-explorer'+(full?' atlas-max':'')}>
    <aside>
      <a href={'?'+new URLSearchParams({pdb:entry.id,chain,residue:selected.resiKey,scheme})}><ArrowLeft size={14}/> Back to 4 panes</a>
      <h1>{entry.title}</h1>
      <div className="atlas-metadata"><a href={source} target="_blank" rel="noreferrer">{entry.id} <ExternalLink size={12}/></a> · X-ray · {entry.resolution} Å</div>
      <p>{entry.note}</p>
      <div className="atlas-chains" aria-label="Protein chains">
        {Object.entries(entry.chains).map(([c,label])=><button key={c} aria-pressed={c===chain} onClick={()=>{setChain(c);change(1)}}>
          <i style={{background:atlasColor(project,c)}}/><strong>{c}</strong> {label} <small>{parsed.residuesByChain[c].length} observed</small>
        </button>)}
      </div>
      <div className="atlas-pair">
        {peer ? <>
          <label>Compare {entry.id} · {chain} with
            <select value={peer.key} onChange={e=>setPartner(e.target.value)}>{peers.map(p=><option key={p.key} value={p.key}>{p.title}</option>)}</select>
          </label>
          <a href={compareUrl}>Align sequences &amp; overlay 3D →</a>
        </> : <small>No matching target. Choose a heavy or light chain to compare.</small>}
      </div>
      {!PUBLIC_DEMO && <button className="atlas-start" disabled={creating} onClick={startProject}>
        {creating?'Creating…':'Open as new project'}
      </button>}
      <div className="atlas-siblings"><small>{topics[entry.topic][0]}</small><div>
        {entries.filter(e=>e.topic===entry.topic).map(e=><a href={'?pdb='+e.id} title={e.title} key={e.id} aria-current={entry===e?'page':undefined}>{e.id}</a>)}
      </div></div>
    </aside>
    <div className="atlas-viewer">
      <PaneFrame id="structures" theme={theme} onCandidate={()=>{}} onMessage={setFeedback}>
        <StructuresPane onFeatures={onFeatures} chemistryView={{features,selected:selectedFeature,choose}} key={chain} project={project} component={component} position={position}
          scheme={scheme} theme={theme} isMaximized={full} onOverlayChange={()=>{}}
          onToggleMaximize={()=>setFull(v=>!v)} onChangePosition={change} onToggleOverlay={()=>{}}
          onOpenStructureValues={()=>details.current?.showModal()} />
      </PaneFrame>
    </div>
    <section className="atlas-track">
      <div><strong>{entry.id} · {chain}:{selected.resiKey} · {selected.resn}</strong>
        {!!rows.length&&<NumberingSwitch scheme={scheme} change={setScheme}/>}
        <button onClick={()=>copy(true)}>Copy ID</button>
        <button onClick={()=>copy()}><Link2 size={14}/> {local?'Local link':'Copy link'}</button>
        <a href={'?pdb='+entry.id+'&focus=1'} title="Reset example view"><RotateCcw size={14}/> Reset</a>
      </div>
      <div id="focus-sequence" className="atlas-residues" ref={strip} aria-label="Observed sequence">
        {residues.map((r,i)=><button key={r.resiKey} className={rows[i]?.isCdr?'focus-cdr':''} title={'PDB '+chain+':'+r.resiKey+(rows[i]?.schemePos?' · '+scheme.toUpperCase()+' '+rows[i].schemePos+' '+rows[i].region:'')} aria-pressed={r===selected}
          tabIndex={r===selected?0:-1} onKeyDown={event=>{
            const next=i+(event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0);
            if(i!==next && residues[next]){
              event.preventDefault();change(next+1);
              strip.current?.querySelectorAll('button')[next]?.focus({preventScroll:true});
            }
          }} onClick={()=>change(i+1)}>{r.aa1}<small>{rows.length?rows[i]?.schemePos||'–':r.resiKey}</small></button>)}
      </div>
      <SequenceWindow body={strip} direct columns={residues.length} selected={position-1} diffs={new Set<number>()}/>
      <small role="status">{feedback || (rows.length?'Observed sequence · '+(scheme==='imgt'?'IMGT':'Kabat'):'PDB numbering · observed only')}</small>
    </section>
    <dialog className="shortcut-sheet" ref={details}><button onClick={()=>details.current?.close()}>Close</button>
      <h2>{entry.id} · {chain}:{selected.resiKey}</h2>
      <p>{selected.resn} · Cα B-factor {selected.bfactor} Å²</p><p>{entry.note}</p>
      <a href={source} target="_blank" rel="noreferrer">RCSB PDB · Original entry and citation ↗</a>
    </dialog>
  </main>;
}

export function StructureAtlas({id,onPreview}:{id:string;onPreview:(f:File)=>void}){
  const [theme,setTheme]=useState<'light'|'dark'>(()=>matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
  useEffect(()=>{document.documentElement.dataset.theme=theme},[theme]);
  const entry=entries.find(e=>e.id===id.toUpperCase());
  return <div className="wv-shell atlas-shell">
    <header className="wv-header"><a className="brand" href="?"><img className="brand-mark" src={import.meta.env.BASE_URL+"antibody-insight.svg"} width="23" height="23" alt="" />Antibody Insight</a>
      {(id || location.search.includes('tap=cohort') || location.search.includes('market=')) && <a href="?">Examples</a>}
      <DesktopProjects/>
      {PUBLIC_DEMO ? <a href="https://github.com/yktsnd/Antibody-Insight" rel="noreferrer">Get the app ↗</a> : <a href="?workspace=1">My workspace</a>}
      <button aria-label="Toggle theme" onClick={()=>setTheme(theme==='light'?'dark':'light')}>{theme==='light'?<Moon size={15}/>:<Sun size={15}/>}</button>
    </header>
    {id&&!entry&&<p role="alert">No such bundled entry. Choose a structure below.</p>}
    {new URLSearchParams(location.search).has('market')?<Market/>:new URLSearchParams(location.search).get('tap')==='cohort'?<TapGallery/>:entry?<Explorer entry={entry} theme={theme}/>:<Directory onPreview={onPreview}/>}
  </div>;
}
