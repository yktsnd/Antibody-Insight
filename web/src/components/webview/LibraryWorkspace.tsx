import {alignSequences} from '../../domain/alignment';
import React, { useMemo, useState } from 'react';
import type {
  LibraryPart,
  ProjectDataset,
  SequenceKind,
} from '../../domain/webviewTypes';

interface LibraryWorkspaceProps {
  project: ProjectDataset;
  parts: LibraryPart[];
  onAddPart: (part: Omit<LibraryPart, 'id' | 'sha256Short' | 'createdAt'>) => void;
  onUpdatePart: (id: string, patch: Partial<LibraryPart>) => void;
  onDeletePart: (id: string) => void;
  onUseInProject: (part: LibraryPart, candidateId: string, label: string) => void;
}

export const LibraryWorkspace: React.FC<LibraryWorkspaceProps> = ({
  project,
  parts,
  onAddPart,
  onUpdatePart,
  onDeletePart,
  onUseInProject,
}) => {
  const preview=React.useRef<HTMLDialogElement>(null);
  const [comparison,setComparison]=useState('');
  function compare(part:LibraryPart,id:string){
    const base=project.components.find(c=>c.id===id);
    if(!base||base.kind!==part.kind)return;
    const ref={...base,id:'preview-'+part.id,candidateId:'Library',sequence:part.sequence,label:part.name};
    const fit=alignSequences({...base,id:'preview-base'},[ref],'imgt',true);
    const lines=fit.tracks.map(t=>t.positions.map(n=>n?t.component.sequence[n-1]:'-').join(''));
    const blocks:string[]=[];
    if(lines.length===2)for(let i=0;i<lines[0].length;i+=60){
      const [a,b]=lines.map(line=>line.slice(i,i+60));
      blocks.push(a+'\n'+Array.from(a,(x,j)=>x===b[j]?'|':' ').join('')+'\n'+b);
    }
    setComparison([project.candidates.find(c=>c.id===base.candidateId)?.label+' · '+base.label,
      'Library · '+part.name,fit.error??fit.method,...blocks].join('\n\n'));
    preview.current?.showModal();
  }
  const [selectedId, setSelectedId] = useState<string>(parts[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [compareCompId, setCompareCompId] = useState(project.defaultComponentId);
  const [targetCandidateId, setTargetCandidateId] = useState(project.candidates[0]?.id ?? '');
  const [componentLabel, setComponentLabel] = useState('');
  const [showRegister, setShowRegister] = useState(false);

  // Registration form
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Signal peptide');
  const [newKind, setNewKind] = useState<SequenceKind>('AA');
  const [newOrigin, setNewOrigin] = useState('');
  const [newSeq, setNewSeq] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of parts) set.add(p.category);
    return Array.from(set).sort();
  }, [parts]);

  const filteredParts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parts.filter((p) => {
      if (categoryFilter && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.origin.toLowerCase().includes(q) ||
        p.sequence.toLowerCase().includes(q)
      );
    });
  }, [parts, search, categoryFilter]);

  const activePart = useMemo(
    () => filteredParts.find((p) => p.id === selectedId) ?? filteredParts[0] ?? null,
    [parts, selectedId, filteredParts]
  );

  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editOrigin, setEditOrigin] = useState('');
  const [editNotes, setEditNotes] = useState('');

  React.useEffect(() => {
    if (activePart) {
      setEditName(activePart.name);
      setEditCategory(activePart.category);
      setEditOrigin(activePart.origin);
      setEditNotes(activePart.notes);
      setComponentLabel(activePart.name);
    }
  }, [activePart?.id]);

  const compatibleCompareComponents = useMemo(() => {
    if (!activePart) return [];
    return project.components.filter((c) => c.sequence.length>0 && c.kind === activePart.kind);
  }, [project.components, activePart]);

  React.useEffect(() => {
    if (
      compatibleCompareComponents.length > 0 &&
      !compatibleCompareComponents.some((c) => c.id === compareCompId)
    ) {
      setCompareCompId(compatibleCompareComponents[0].id);
    } else if (compatibleCompareComponents.length === 0 && compareCompId !== '') {
      setCompareCompId('');
    }
  }, [compatibleCompareComponents, compareCompId]);

  React.useEffect(() => {
    if (
      project.candidates.length > 0 &&
      !project.candidates.some((c) => c.id === targetCandidateId)
    ) {
      setTargetCandidateId(project.candidates[0].id);
    }
  }, [project.candidates, targetCandidateId]);

  const handleSaveRegister = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSeq = newSeq.replace(/\s+/g, '').toUpperCase();
    if (!newName.trim() || !cleanSeq) return;
    onAddPart({
      name: newName.trim(),
      category: newCategory.trim() || 'Custom part',
      kind: newKind,
      origin: newOrigin.trim() || 'User registered',
      sequence: cleanSeq,
      notes: newNotes.trim(),
    });
    setNewName('');
    setNewSeq('');
    setNewNotes('');
    setShowRegister(false);
  };

  return (
    <main id="libraryWorkspace" className="has-library">
      <dialog ref={preview} aria-label="Sequence comparison" style={{margin:'auto',padding:18,maxWidth:'95vw',background:'var(--panel,white)',color:'inherit'}}>
        <form method="dialog"><button autoFocus>Close</button> · Preview only · Project unchanged</form>
        <pre style={{overflow:'auto',maxHeight:'65vh'}}>{comparison}</pre>
      </dialog>
      {/* Left Catalog */}
      <section className="pane-section" aria-labelledby="libraryTitle">
        <div className="pane-heading">
          <h1 id="libraryTitle">
            Library <small>{parts.length} · Shared on this browser</small>
          </h1>
          <button
            type="button"
            className="btn-primary"
            onClick={() => setShowRegister((p) => !p)}
          >
            {showRegister ? 'Close' : '+ New part'}
          </button>
        </div>

        <div className="strip">
          <input
            type="search"
            placeholder="Search parts…"
            aria-label="Search library parts"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 min-w-0"
          />
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          {(search || categoryFilter) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('');
              }}
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-auto space-y-1">
          {filteredParts.map((part) => (
            <button
              key={part.id}
              type="button"
              className="lib-part-row"
              aria-current={activePart?.id === part.id ? 'true' : undefined}
              onClick={() => setSelectedId(part.id)}
            >
              <div className="flex items-center justify-between w-full gap-2">
                <span className="font-semibold text-[var(--ink)]">{part.name}</span>
                <span className="kind-tag">{part.kind}</span>
              </div>
              <div className="text-[11px] text-[var(--secondary)]">
                {part.category} · {part.sequence.length} {part.kind === 'AA' ? 'aa' : 'nt'} · SHA-256{' '}
                <code className="font-mono">{crypto.subtle?part.sha256Short:'—'}</code>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Right Part Detail */}
      <section className="pane-section" aria-labelledby="libraryPartTitle">
        <div className="pane-heading">
          <h1 id="libraryPartTitle">
            {showRegister ? 'New part' : activePart?.name ?? 'Library'}{' '}
            {!showRegister && activePart && <small>{activePart.kind}</small>}
          </h1>
        </div>

        {showRegister ? (
          <form onSubmit={handleSaveRegister} className="space-y-3 p-1 overflow-auto flex-1 text-[12px]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="grid gap-1 min-w-0">
                <span>Name</span>
                <input
                  required
                  className="w-full min-w-0"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Part name"
                />
              </label>
              <label className="grid gap-1 min-w-0">
                <span>Category</span>
                <input
                  required
                  className="w-full min-w-0"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                />
              </label>
              <label className="grid gap-1 min-w-0">
                <span>Type</span>
                <select
                  className="w-full min-w-0"
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value as SequenceKind)}
                >
                  <option value="AA">AA</option>
                  <option value="DNA">DNA</option>
                </select>
              </label>
              <label className="grid gap-1 min-w-0">
                <span>Origin</span>
                <input
                  className="w-full min-w-0"
                  value={newOrigin}
                  onChange={(e) => setNewOrigin(e.target.value)}
                  placeholder="Optional"
                />
              </label>
            </div>
            <label className="grid gap-1">
              <span>Sequence</span>
              <textarea
                required
                rows={4}
                className="font-mono"
                value={newSeq}
                onChange={(e) => setNewSeq(e.target.value)}
                placeholder="ACDEF..."
              />
            </label>
            <label className="grid gap-1">
              <span>Notes</span>
              <textarea
                rows={2}
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
              />
            </label>
            <div className="strip">
              <button type="submit" className="btn-primary">
                Save
              </button>
              <button type="button" onClick={() => setShowRegister(false)}>
                Cancel
              </button>
            </div>
          </form>
        ) : activePart ? (
          <div className="space-y-3 overflow-auto flex-1 pr-1">
            <div className="strip border-b border-[var(--line)] pb-2">
              <select
                aria-label="Compare with"
                className="max-w-full min-w-0"
                value={compareCompId}
                onChange={(e) => setCompareCompId(e.target.value)}
              >
                {compatibleCompareComponents.map((c) => {
                  const cand = project.candidates.find((x) => x.id === c.candidateId);
                  return (
                    <option key={c.id} value={c.id}>
                      {cand?.label} · {c.label}
                    </option>
                  );
                })}
              </select>
              <button
                type="button"
                disabled={!compareCompId}
                onClick={() => compare(activePart, compareCompId)}
              >
                Compare
              </button>

              <select
                aria-label="Target candidate"
                className="max-w-full min-w-0"
                value={targetCandidateId}
                onChange={(e) => setTargetCandidateId(e.target.value)}
              >
                {project.candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                aria-label="Component name"
                value={componentLabel}
                onChange={(e) => setComponentLabel(e.target.value)}
                placeholder="Name"
                className="flex-1 min-w-[110px] sm:flex-none sm:w-36"
              />
              <button
                type="button"
                className="btn-primary"
                onClick={() =>
                  onUseInProject(
                    activePart,
                    targetCandidateId,
                    componentLabel.trim() || activePart.name
                  )
                }
              >
                Add
              </button>
              <button
                type="button"
                onClick={() => onDeletePart(activePart.id)}
                className="ml-auto"
              >
                Delete
              </button>
            </div>

            <dl className="library-facts">
              <div>
                <dt>Type</dt>
                <dd>{activePart.kind}</dd>
              </div>
              <div>
                <dt>Length</dt>
                <dd>
                  {activePart.sequence.length} {activePart.kind === 'AA' ? 'aa' : 'nt'}
                </dd>
              </div>
              <div>
                <dt>Category</dt>
                <dd>{activePart.category}</dd>
              </div>
              <div>
                <dt>SHA-256</dt>
                <dd className="font-mono">{crypto.subtle?activePart.sha256Short:'—'}</dd>
              </div>
            </dl>

            <pre className="p-2.5 max-h-44 overflow-auto border border-[var(--line)] bg-[var(--molecule-bg)] rounded font-mono text-[12px] whitespace-pre-wrap break-all">
              {activePart.sequence}
            </pre>

            <div className="space-y-2 border-t border-[var(--line)] pt-2 text-[12px]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="grid gap-1 min-w-0">
                  <span className="text-[11px] text-[var(--secondary)]">Name</span>
                  <input
                    className="w-full min-w-0"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                  />
                </label>
                <label className="grid gap-1 min-w-0">
                  <span className="text-[11px] text-[var(--secondary)]">Category</span>
                  <input
                    className="w-full min-w-0"
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                  />
                </label>
              </div>
              <textarea
                rows={2}
                className="w-full"
                aria-label="Notes"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
              />
              <div className="strip">
                <input
                  aria-label="Origin"
                  className="flex-1"
                  value={editOrigin}
                  onChange={(e) => setEditOrigin(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePart(activePart.id, {
                      name: editName,
                      category: editCategory,
                      origin: editOrigin,
                      notes: editNotes,
                    })
                  }
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </main>
  );
};
