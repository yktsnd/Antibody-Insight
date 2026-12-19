import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as $3Dmol from '3dmol';
import {
  computeStaticSap,
  findInterfaceContacts,
  mapSequenceToPdb,
  parsePdbText,
  superposePdbStructures,
  type InterfaceContact,
  type ParsedPdbStructure,
  type SequenceToPdbMapping,
} from '../../domain/structuralAlignment';
import { boundStructure } from '../../domain/candidateSelection';
import { alignSequences, mappedPosition } from '../../domain/alignment';
import {
  KD_HYDROPATHY,
  numberAntibodySequence,
} from '../../domain/sequenceTools';
import type {
  ComparisonLayout,
  NumberingScheme,
  ProjectDataset,
  SequenceComponent,
  StructureBinding,
  StructureColorMode,
  StructureRepresentation,
} from '../../domain/webviewTypes';

interface StructuresPaneProps {
  project: ProjectDataset;
  component: SequenceComponent;
  compareComponent?: SequenceComponent;
  position: number;
  scheme: NumberingScheme;
  theme: 'light' | 'dark';
  showOverlay: boolean;
  isMaximized: boolean;
  onChangePosition: (pos: number) => void;
  onToggleOverlay: () => void;
  onOpenStructureValues: (binding: StructureBinding, sapTotal?: number) => void;
  onOpenImport?: () => void;
  onToggleMaximize: () => void;
  onInterfaceSeqPositionsChange?: (positions: number[]) => void;
  customPdbCache?: Record<string, string>;
}

const pdbTextCache = new Map<string, string>();

async function loadPdbText(
  url: string,
  customCache?: Record<string, string>,
  embeddedPdb?: string
): Promise<string> {
  if (embeddedPdb) return embeddedPdb;
  if (customCache?.[url]) return customCache[url];
  const cached = pdbTextCache.get(url);
  if (cached) return cached;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url} (${res.status})`);
  const txt = await res.text();
  pdbTextCache.set(url, txt);
  return txt;
}

function colorForValue(t: number): string {
  // Normalized t in [0, 1]: cool teal-blue -> pale grey -> warm amber
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped < 0.5) {
    const f = clamped * 2;
    const r = Math.round(92 + (224 - 92) * f);
    const g = Math.round(165 + (230 - 165) * f);
    const b = Math.round(208 + (231 - 208) * f);
    return `rgb(${r},${g},${b})`;
  }
  const f = (clamped - 0.5) * 2;
  const r = Math.round(224 + (220 - 224) * f);
  const g = Math.round(230 + (158 - 230) * f);
  const b = Math.round(231 + (98 - 231) * f);
  return `rgb(${r},${g},${b})`;
}

export const StructuresPane: React.FC<StructuresPaneProps> = ({
  project,
  component,
  compareComponent,
  position,
  scheme,
  theme,
  showOverlay,
  isMaximized,
  onChangePosition,
  onToggleOverlay,
  onOpenStructureValues,
  onOpenImport,
  onToggleMaximize,
  onInterfaceSeqPositionsChange,
  customPdbCache,
}) => {
  const [representation, setRepresentation] = useState<StructureRepresentation>('Cartoon');
  const [colorMode, setColorMode] = useState<StructureColorMode>('default');
  const [compLayout, setCompLayout] = useState<ComparisonLayout>('overlay');
  const [fitFirst, setFitFirst] = useState<string>('');
  const [fitLast, setFitLast] = useState<string>('');
  const [sapVisible, setSapVisible] = useState(false);
  const [showMutations, setShowMutations] = useState(true);
  const [contacts, setContacts] = useState<InterfaceContact[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Tag loaded coordinates with their binding: an outstanding fetch for a
  // different chain must never leave its coordinates under the new label.
  type LoadedPdb = { binding: StructureBinding; text: string };
  const [primaryPdb, setPrimaryPdb] = useState<LoadedPdb | null>(null);
  const [comparePdb, setComparePdb] = useState<LoadedPdb | null>(null);

  const primaryDivRef = useRef<HTMLDivElement | null>(null);
  const overlayDivRef = useRef<HTMLDivElement | null>(null);
  const primaryViewerRef = useRef<$3Dmol.GLViewer | null>(null);
  const overlayViewerRef = useRef<$3Dmol.GLViewer | null>(null);
  const onChangePositionRef = useRef(onChangePosition);
  onChangePositionRef.current = onChangePosition;
  const onInterfaceChangeRef = useRef(onInterfaceSeqPositionsChange);
  onInterfaceChangeRef.current = onInterfaceSeqPositionsChange;

  useEffect(() => {
    onInterfaceChangeRef.current?.(contacts ? contacts.map((c) => c.seqPos) : []);
  }, [contacts]);

  const primaryBinding = boundStructure(project.structures, component);
  const compareBinding = primaryBinding && compareComponent
    ? boundStructure(project.structures, compareComponent)
    : undefined;
  const primaryPdbText = primaryPdb && primaryPdb.binding === primaryBinding ? primaryPdb.text : null;
  const comparePdbText = comparePdb && comparePdb.binding === compareBinding ? comparePdb.text : null;

  useEffect(() => {
    if (primaryBinding) {
      setRepresentation(primaryBinding.defaultStyle);
    }
    setContacts(null);
    setSapVisible(false);
    setColorMode('default');
    setFitFirst('');
    setFitLast('');
  }, [primaryBinding?.id]);

  // Fetch PDB files
  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    if (!primaryBinding) {
      setPrimaryPdb(null);
      return;
    }
    loadPdbText(primaryBinding.pdbUrl, customPdbCache, primaryBinding.embeddedPdb)
      .then((txt) => {
        if (!cancelled) setPrimaryPdb({ binding: primaryBinding, text: txt });
      })
      .catch((err) => {
        if (!cancelled) setLoadError(String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [primaryBinding, customPdbCache]);

  useEffect(() => {
    let cancelled = false;
    if (!showOverlay || !compareBinding) {
      setComparePdb(null);
      return;
    }
    loadPdbText(compareBinding.pdbUrl, customPdbCache, compareBinding.embeddedPdb)
      .then((txt) => {
        if (!cancelled) setComparePdb({ binding: compareBinding, text: txt });
      })
      .catch(() => {
        if (!cancelled) setComparePdb(null);
      });
    return () => {
      cancelled = true;
    };
  }, [showOverlay, compareBinding, customPdbCache]);

  const parsedPrimary: ParsedPdbStructure | null = useMemo(
    () => (primaryPdbText ? parsePdbText(primaryPdbText) : null),
    [primaryPdbText]
  );

  const primaryMapping: SequenceToPdbMapping | null = useMemo(() => {
    if (component.kind !== 'AA' || !parsedPrimary || !primaryBinding) return null;
    const chainRes = parsedPrimary.residuesByChain[primaryBinding.chain] ?? [];
    return mapSequenceToPdb(component.sequence, chainRes);
  }, [component.kind, parsedPrimary, primaryBinding, component.sequence]);

  const sapCalculation = useMemo(() => {
    if (!sapVisible || colorMode !== 'sap' || !parsedPrimary || !primaryBinding || !primaryMapping) {
      return { value: null, error: null };
    }
    try {
      return {
        value: computeStaticSap(
          parsedPrimary,
          primaryBinding.chain,
          component.sequence,
          primaryMapping,
          primaryBinding.partnerChain
        ),
        error: null,
      };
    } catch (err) {
      return { value: null, error: err instanceof Error ? err.message : String(err) };
    }
  }, [sapVisible, colorMode, parsedPrimary, primaryBinding, primaryMapping, component.sequence]);
  const sapResult = sapCalculation.value;

  const superposition = useMemo(() => {
    if (!showOverlay || !primaryPdbText || !comparePdbText || !primaryBinding || !compareBinding) {
      return null;
    }
    const f = Number(fitFirst);
    const l = Number(fitLast);
    return superposePdbStructures(
      primaryPdbText,
      primaryBinding.chain,
      comparePdbText,
      compareBinding.chain,
      {
        first: Number.isFinite(f) && f > 0 ? f : undefined,
        last: Number.isFinite(l) && l > 0 ? l : undefined,
      }
    );
  }, [
    showOverlay,
    primaryPdbText,
    comparePdbText,
    primaryBinding,
    compareBinding,
    fitFirst,
    fitLast,
  ]);

  const numbered = useMemo(
    () =>
      component.kind === 'AA'
        ? numberAntibodySequence(component.sequence, component.chainRole, scheme)
        : [],
    [component, scheme]
  );

  const alignment = useMemo(() =>
    primaryBinding?.componentId === component.id && component.kind === 'AA' && compareComponent?.kind === 'AA'
      ? alignSequences(component, [compareComponent], scheme)
      : null,
    [component, compareComponent, primaryBinding, scheme]
  );
  const diffPositions = useMemo(() => {
    const substitutions = new Set<number>();
    if (alignment?.tracks[1]?.unique) {
      for (const column of alignment.diffColumns) {
        const pos = alignment.tracks[0].positions[column];
        if (pos !== null && alignment.tracks[1].positions[column] !== null) substitutions.add(pos);
      }
    }
    return substitutions;
  }, [alignment]);

  const activeResiKey = primaryMapping?.seqPosToResiKey.get(position);
  const activeNumbered = numbered.find((r) => r.seqPos === position && r.region !== 'Unassigned');
  const activeSap = activeResiKey ? sapResult?.scoresByResiKey[activeResiKey] : undefined;
  const activeBfactor = useMemo(() => {
    if (!parsedPrimary || !primaryBinding || !activeResiKey) return undefined;
    return parsedPrimary.residuesByChain[primaryBinding.chain]?.find(
      (r) => r.resiKey === activeResiKey
    )?.bfactor;
  }, [parsedPrimary, primaryBinding, activeResiKey]);

  const activeContact = useMemo(
    () => contacts?.find((c) => c.seqPos === position),
    [contacts, position]
  );
  const comparePos = alignment && mappedPosition(alignment, 1, position);
  const compareAa = comparePos ? compareComponent?.sequence[comparePos - 1]?.toUpperCase() : undefined;
  const activeAa = component.sequence[position - 1]?.toUpperCase();
  const isMutatedPos = Boolean(compareAa && activeAa && compareAa !== activeAa);

  // Render primary 3Dmol viewer (and overlay if in overlay mode)
  useEffect(() => {
    const container = primaryDivRef.current;
    if (!container || !primaryPdbText || !primaryBinding) {
      if (primaryViewerRef.current) {
        try {
          primaryViewerRef.current.clear();
          if (container && primaryBinding) {
            primaryViewerRef.current.render();
            return;
          }
        } catch {
          // ignore
        }
        primaryViewerRef.current = null;
      }
      if (container) container.innerHTML = '';
      return;
    }

    const bgHex = theme === 'dark' ? '#101720' : '#f5f7fa';
    let viewer = primaryViewerRef.current;
    if (!viewer) {
      try {
        container.innerHTML = '';
        viewer = $3Dmol.createViewer(container, {
          backgroundColor: bgHex,
          antialias: true,
        });
        primaryViewerRef.current = viewer;
      } catch (err) {
        setLoadError(`WebGL unavailable: ${String(err)}`);
        return;
      }
    }

    viewer.setBackgroundColor(bgHex, 1.0);
    viewer.clear();
    viewer.removeAllSurfaces();

    viewer.addModel(primaryPdbText, 'pdb');

    // Helper for style object
    const buildRepStyle = (
      baseColor: string | ((atom: $3Dmol.AtomSpec) => string)
    ): $3Dmol.AtomStyleSpec => {
      if (representation === 'Stick') return { stick: { radius: 0.16, color: typeof baseColor === 'string' ? baseColor : undefined, colorfunc: typeof baseColor === 'function' ? baseColor : undefined } };
      if (representation === 'Sphere') return { sphere: { scale: 0.35, color: typeof baseColor === 'string' ? baseColor : undefined, colorfunc: typeof baseColor === 'function' ? baseColor : undefined } };
      return {
        cartoon: {
          color: typeof baseColor === 'string' ? baseColor : undefined,
          colorfunc: typeof baseColor === 'function' ? baseColor : undefined,
        },
      };
    };

    const primaryColorFn = (atom: $3Dmol.AtomSpec): string => {
      if (colorMode === 'hydropathy') {
        const aaMap: Record<string, string> = {
          ALA: 'A', ARG: 'R', ASN: 'N', ASP: 'D', CYS: 'C', GLN: 'Q', GLU: 'E',
          GLY: 'G', HIS: 'H', ILE: 'I', LEU: 'L', LYS: 'K', MET: 'M', PHE: 'F',
          PRO: 'P', SER: 'S', THR: 'T', TRP: 'W', TYR: 'Y', VAL: 'V',
        };
        const kd = KD_HYDROPATHY[aaMap[atom.resn ?? ''] ?? ''] ?? 0;
        return colorForValue((kd + 4.5) / 9);
      }
      if (colorMode === 'bfactor') {
        return colorForValue(((atom.b ?? 20) - 10) / 50);
      }
      if (colorMode === 'sap' && sapResult) {
        const s = sapResult.scoresByResiKey[String(atom.resi)] ?? 0;
        return colorForValue((s + 1.5) / 3.0);
      }
      return theme === 'dark' ? '#63c2b5' : '#127369';
    };

    // Primary chain vs partner chain vs other
    viewer.setStyle({}, { cartoon: { color: theme === 'dark' ? '#36495a' : '#cfdbe4', opacity: 0.55 } });
    viewer.setStyle(
      { chain: primaryBinding.chain },
      buildRepStyle(colorMode === 'default' ? (theme === 'dark' ? '#63c2b5' : '#127369') : primaryColorFn)
    );
    if (primaryBinding.partnerChain) {
      viewer.setStyle(
        { chain: primaryBinding.partnerChain },
        {
          cartoon: {
            color: theme === 'dark' ? '#7b93aa' : '#89a3b8',
            opacity: 0.85,
          },
        }
      );
    }

    if (representation === 'Surface') {
      viewer.addSurface($3Dmol.SurfaceType.SES, {
        opacity: 0.78,
        color: theme === 'dark' ? '#497e86' : '#85bcb7',
      }, { chain: primaryBinding.chain });
    }

    // Highlight overlay model inside same viewer when compLayout === 'overlay'
    if (showOverlay && compLayout === 'overlay' && superposition) {
      viewer.addModel(superposition.transformedPdb, 'pdb');
      viewer.setStyle(
        { model: 1, chain: compareBinding?.chain },
        {
          cartoon: {
            color: theme === 'dark' ? '#f2a75c' : '#c96f18',
            opacity: 0.78,
          },
        }
      );
    }

    // Highlight interface contact residues in sky cyan when Interface toggle is on
    if (contacts && contacts.length > 0) {
      const ifaceResi = contacts
        .map((c) => parseInt(c.resiKey, 10))
        .filter((n) => Number.isFinite(n));
      if (ifaceResi.length > 0) {
        viewer.addStyle(
          { model: 0, chain: primaryBinding.chain, resi: ifaceResi },
          {
            stick: { radius: 0.14, color: '#0ea5e9' },
          }
        );
      }
    }

    // Highlight all sequence differences across the 3D fold when Mut toggle is on
    if (showMutations && diffPositions.size > 0 && primaryMapping) {
      const mutResi: number[] = [];
      for (const pos of diffPositions) {
        if (pos === position) continue;
        const rk = primaryMapping.seqPosToResiKey.get(pos);
        const rn = rk ? parseInt(rk, 10) : NaN;
        if (Number.isFinite(rn)) mutResi.push(rn);
      }
      if (mutResi.length > 0) {
        viewer.addStyle(
          { model: 0, chain: primaryBinding.chain, resi: mutResi },
          {
            stick: { radius: 0.17, color: '#eab308' },
            sphere: { radius: 0.28, color: '#eab308' },
          }
        );
      }
    }

    // Highlight active residue with crisp sticks + sphere
    if (activeResiKey) {
      const resiNum = parseInt(activeResiKey, 10);
      if (Number.isFinite(resiNum)) {
        viewer.addStyle(
          { model: 0, chain: primaryBinding.chain, resi: resiNum },
          {
            stick: { radius: 0.25, color: '#d77217' },
            sphere: { radius: 0.46, color: '#d77217' },
          }
        );
        if (showOverlay && compLayout === 'overlay' && compareBinding) {
          const cmpColor = theme === 'dark' ? '#60a5fa' : '#235ac5';
          viewer.addStyle(
            { model: 1, chain: compareBinding.chain, resi: resiNum },
            {
              stick: { radius: 0.22, color: cmpColor },
              sphere: { radius: 0.38, color: cmpColor },
            }
          );
        }
      }
    }

    // Click handler maps clicked PDB residue back to sequence position
    if (primaryMapping) {
      viewer.setClickable({ model: 0, chain: primaryBinding.chain }, true, (atom: $3Dmol.AtomSpec) => {
        if (!atom) return;
        const seqPos = primaryMapping.resiKeyToSeqPos.get(String(atom.resi));
        if (seqPos) onChangePositionRef.current(seqPos);
      });
    }

    viewer.resize();
    viewer.zoomTo({ model: 0, chain: primaryBinding.chain });
    viewer.render();
  }, [
    primaryPdbText,
    primaryBinding,
    representation,
    colorMode,
    theme,
    sapResult,
    showOverlay,
    compLayout,
    superposition,
    compareBinding,
    activeResiKey,
    primaryMapping,
    showMutations,
    diffPositions,
    position,
    contacts,
  ]);

  // Parallel side-by-side 2nd 3Dmol viewer
  useEffect(() => {
    const container = overlayDivRef.current;
    if (!showOverlay || compLayout !== 'parallel' || !container || !superposition || !compareBinding) {
      if (container) container.replaceChildren();
      overlayViewerRef.current = null;
      return;
    }

    const bgHex = theme === 'dark' ? '#101720' : '#f5f7fa';
    let viewer = overlayViewerRef.current;
    if (!viewer) {
      try {
        container.innerHTML = '';
        viewer = $3Dmol.createViewer(container, {
          backgroundColor: bgHex,
          antialias: true,
        });
        overlayViewerRef.current = viewer;
      } catch {
        return;
      }
    }

    viewer.setBackgroundColor(bgHex, 1.0);
    viewer.clear();
    viewer.addModel(superposition.transformedPdb, 'pdb');
    viewer.setStyle({}, { cartoon: { color: theme === 'dark' ? '#36495a' : '#cfdbe4', opacity: 0.5 } });
    viewer.setStyle(
      { chain: compareBinding.chain },
      { cartoon: { color: theme === 'dark' ? '#f2a75c' : '#c96f18' } }
    );
    if (activeResiKey) {
      const resiNum = parseInt(activeResiKey, 10);
      if (Number.isFinite(resiNum)) {
        const cmpColor = theme === 'dark' ? '#60a5fa' : '#235ac5';
        viewer.addStyle(
          { chain: compareBinding.chain, resi: resiNum },
          { stick: { radius: 0.24, color: cmpColor }, sphere: { radius: 0.42, color: cmpColor } }
        );
      }
    }
    viewer.resize();
    viewer.zoomTo({ chain: compareBinding.chain });
    viewer.render();
  }, [showOverlay, compLayout, superposition, compareBinding, theme, activeResiKey]);

  // Handle ResizeObserver so splitters re-fit canvas cleanly
  useEffect(() => {
    const el = primaryDivRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      primaryViewerRef.current?.resize();
      primaryViewerRef.current?.render();
      overlayViewerRef.current?.resize();
      overlayViewerRef.current?.render();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleFit = () => {
    const v = primaryViewerRef.current;
    if (!v || !primaryBinding) return;
    v.zoomTo({ model: 0, chain: primaryBinding.chain });
    v.render();
  };

  const handleFocusResidue = () => {
    const v = primaryViewerRef.current;
    if (!v || !primaryBinding || !activeResiKey) return;
    const resiNum = parseInt(activeResiKey, 10);
    if (!Number.isFinite(resiNum)) return;
    v.zoomTo({ model: 0, chain: primaryBinding.chain, resi: resiNum });
    v.render();
  };

  const handleCalculateSap = () => {
    if (sapVisible && colorMode === 'sap') {
      setSapVisible(false);
      setColorMode('default');
    } else if (primaryMapping) {
      setColorMode('sap');
      setSapVisible(true);
    }
  };

  const handleFindContacts = () => {
    if (contacts !== null) {
      setContacts(null);
      return;
    }
    if (!parsedPrimary || !primaryBinding || !primaryBinding.partnerChain || !primaryMapping) {
      setContacts([]);
      return;
    }
    const found = findInterfaceContacts(
      parsedPrimary,
      primaryBinding.chain,
      primaryBinding.partnerChain,
      primaryMapping,
      4.5
    );
    setContacts(found);
  };

  const handleSavePng = () => {
    const v = primaryViewerRef.current;
    if (!v) return;
    try {
      const uri = v.pngURI();
      const a = document.createElement('a');
      a.href = uri;
      a.download = `${primaryBinding?.label ?? 'structure'}.png`;
      a.click();
    } catch {
      // Ignore export error
    }
  };

  return (
    <section id="structures" className="pane-section" aria-labelledby="structuresTitle">
      <div className="pane-heading">
        <h1 id="structuresTitle">
          Structures{' '}
          <small id="structureIdentity">
            {primaryBinding
              ? `${primaryBinding.label} · ${primaryBinding.chain}${
                  primaryBinding.resolution ? ` · ${primaryBinding.resolution}` : ''
                }`
              : 'Unbound'}
          </small>
        </h1>
        {primaryBinding && (
          <button
            type="button"
            className="btn-ghost"
            onClick={() => onOpenStructureValues(primaryBinding, sapResult?.totalPositiveSap)}
            title="Inspect chain & residue values"
          >
            Values
          </button>
        )}
        <button
          type="button"
          className="btn-ghost"
          onClick={handleSavePng}
          disabled={!primaryPdbText}
          title="Save structure PNG"
        >
          PNG
        </button>
        <button
          type="button"
          className="pane-focus btn-ghost"
          aria-pressed={isMaximized}
          title={isMaximized ? 'Restore layout' : 'Maximize Structures pane'}
          onClick={onToggleMaximize}
        >
          {isMaximized ? '↙' : '⛶'}
        </button>
      </div>

      {/* Single Compact Structure Controls Strip */}
      <div className="strip !mb-1">
        <select
          aria-label="Structure representation"
          value={representation}
          onChange={(e) => setRepresentation(e.target.value as StructureRepresentation)}
        >
          <option value="Cartoon">Cartoon</option>
          <option value="Stick">Stick</option>
          <option value="Sphere">Sphere</option>
          <option value="Surface">Surface</option>
        </select>

        <select
          aria-label="Structure coloring"
          value={colorMode}
          title="Color 3D structure by chain, Kyte-Doolittle water-repelling scale, crystallographic flexibility (B-factor), or exposed hydrophobic aggregation patches (SAP)"
          onChange={(e) => {
            const next = e.target.value as StructureColorMode;
            setColorMode(next);
            setSapVisible(next === 'sap');
          }}
        >
          <option value="default">Chain</option>
          <option value="hydropathy">Water-repelling (KD)</option>
          <option value="bfactor">Flexibility (B-factor)</option>
          <option value="sap">Aggreg. risk (SAP)</option>
        </select>

        <div className="seg-group" role="group" aria-label="Structure tools">
          <button
            type="button"
            onClick={handleFit}
            disabled={!primaryPdbText}
            title="Fit chain to viewport"
          >
            Fit
          </button>
          <button
            type="button"
            onClick={handleFocusResidue}
            disabled={!primaryPdbText || !activeResiKey}
            title="Zoom to active residue"
          >
            Focus
          </button>
          <button
            type="button"
            aria-pressed={sapVisible && colorMode === 'sap'}
            onClick={handleCalculateSap}
            disabled={!parsedPrimary || !primaryMapping}
            title={
              sapCalculation.error ??
              'Surface Aggregation Propensity (SAP): highlights surface-exposed hydrophobic patches linked to aggregation risk'
            }
          >
            SAP
          </button>
          {primaryBinding?.partnerChain && (
            <button
              type="button"
              aria-pressed={contacts !== null}
              onClick={handleFindContacts}
              disabled={!parsedPrimary}
              title={`Find heavy↔light chain interface contacts (${primaryBinding.chain}↔${primaryBinding.partnerChain} ≤4.5 Å)`}
            >
              Interface
            </button>
          )}
          {diffPositions.size > 0 && (
            <button
              type="button"
              aria-pressed={showMutations}
              onClick={() => setShowMutations((p) => !p)}
              disabled={!primaryPdbText}
              title="Highlight all sequence differences vs compared chain on the 3D fold"
            >
              Mut {diffPositions.size}
            </button>
          )}
        </div>

        {compareBinding && (
          <button
            type="button"
            aria-pressed={showOverlay}
            onClick={onToggleOverlay}
            title={`Superpose ${compareBinding.label} onto ${primaryBinding?.label ?? 'primary'}`}
          >
            Overlay
          </button>
        )}
      </div>

      {sapCalculation.error && colorMode === 'sap' && (
        <div className="text-[11px] text-[var(--secondary)]" role="status">
          SAP unavailable: {sapCalculation.error}
        </div>
      )}

      {/* Compact Overlay Strip */}
      {showOverlay && compareBinding && (
        <div id="overlayControls" className="strip !mb-1">
          <div className="seg-group" role="group" aria-label="Comparison layout">
            <button
              type="button"
              aria-pressed={compLayout === 'overlay'}
              onClick={() => setCompLayout('overlay')}
            >
              Overlay
            </button>
            <button
              type="button"
              aria-pressed={compLayout === 'parallel'}
              onClick={() => setCompLayout('parallel')}
            >
              Split
            </button>
          </div>

          <span id="overlayRange" className="flex items-center gap-1 text-[11px] text-[var(--secondary)]">
            <input
              type="number"
              aria-label="Fit first residue"
              placeholder="1st"
              className="!w-12 !py-0.5 text-center tabular-nums"
              value={fitFirst}
              onChange={(e) => setFitFirst(e.target.value)}
            />
            –
            <input
              type="number"
              aria-label="Fit last residue"
              placeholder="Last"
              className="!w-12 !py-0.5 text-center tabular-nums"
              value={fitLast}
              onChange={(e) => setFitLast(e.target.value)}
            />
          </span>

          <span id="fitSummary" className="text-[11.5px] font-semibold text-[var(--accent)] tabular-nums">
            {superposition
              ? superposition.rmsd === null
                ? `${superposition.pairedCount} matched Cα · need at least 3`
                : `RMSD ${superposition.rmsd.toFixed(3)} Å · ${superposition.pairedCount} pairs`
              : 'Aligning…'}
          </span>
        </div>
      )}

      {/* Interactive Interface Residue Chips */}
      {contacts && contacts.length > 0 && (
        <div className="flex items-center gap-1 overflow-x-auto pb-1 text-[11px] flex-shrink-0">
          <span className="font-semibold text-[var(--secondary)] whitespace-nowrap">
            {primaryBinding?.chain}↔{primaryBinding?.partnerChain} ({contacts.length}):
          </span>
          {contacts.slice(0, 20).map((c) => (
            <button
              key={c.resiKey}
              type="button"
              className={`!py-0.5 !px-1.5 text-[11px] tabular-nums ${
                c.seqPos === position ? 'btn-primary' : ''
              }`}
              onClick={() => onChangePosition(c.seqPos)}
              title={`${c.aa1}${c.seqPos} (${c.resiKey}) ↔ ${c.partnerChain}:${c.partnerAa1}${c.partnerResiKey} (${c.minDistanceA} Å)`}
            >
              {c.aa1}
              {c.seqPos}
            </button>
          ))}
        </div>
      )}

      {/* 3Dmol Viewer Canvas Container */}
      <div id="structureViewport">
        <div className="mol-box">
          {primaryBinding && primaryPdbText && (
            <div className="mol-label-overlay">
              {primaryBinding.label} · {primaryBinding.chain}
              {primaryBinding.resolution ? ` · ${primaryBinding.resolution}` : ''}
              <span
                className="inline-block ml-1 px-1 rounded text-[9px] font-bold tracking-wide"
                style={{
                  background: primaryBinding.origin === 'Experimental' ? 'var(--exp)' : primaryBinding.origin === 'Predicted' ? 'var(--ext)' : 'var(--ref)',
                  color: primaryBinding.origin === 'Experimental' ? 'var(--exp-fg)' : primaryBinding.origin === 'Predicted' ? 'var(--ext-fg)' : 'var(--ref-fg)',
                }}
              >
                {primaryBinding.origin === 'Experimental' ? 'EXP' : primaryBinding.origin === 'Predicted' ? 'PRED' : 'REF'}
              </span>
            </div>
          )}

          {/* Floating RMSD chip (top-right) when overlay is active */}
          {showOverlay && superposition && superposition.rmsd !== null && (
            <div
              className="mol-coord-pill"
              style={{ left: 'auto', right: 8, bottom: 'auto', top: 8 }}
            >
              RMSD {superposition.rmsd.toFixed(2)} Å · {superposition.pairedCount} Cα
            </div>
          )}

          {/* Floating Active Coordinate Readout */}
          {primaryBinding && primaryPdbText && (
            <div id="structureContext" className="mol-coord-pill">
              {activeResiKey ? (
                <>
                  <strong>
                    {primaryBinding.chain}:{activeResiKey}
                  </strong>{' '}
                  {activeAa}
                  {position}
                  {isMutatedPos ? ` · Δ${compareAa}→${activeAa}` : ''}
                  {activeNumbered ? ` · ${scheme.toUpperCase()} ${activeNumbered.schemePos} (${activeNumbered.region})` : ''}
                  {activeBfactor !== undefined ? ` · B ${activeBfactor.toFixed(1)}` : ''}
                  {activeSap !== undefined ? ` · SAP ${activeSap}` : ''}
                  {activeContact
                    ? ` · ↔${activeContact.partnerChain}:${activeContact.partnerResiKey} (${activeContact.minDistanceA}Å)`
                    : ''}
                  {sapVisible && sapResult ? ` · ΣSAP+ ${sapResult.totalPositiveSap}` : ''}
                </>
              ) : (
                <span>
                  pos {position} ({component.sequence[position - 1] ?? '—'}) unobserved
                </span>
              )}
            </div>
          )}

          {!primaryBinding ? (
            <div
              key="unbound-empty"
              className="relative z-[2] flex flex-col items-center justify-center h-full gap-2 p-4 text-center text-[12px] text-[var(--secondary)]"
            >
              <span>
                {component.kind === 'AA'
                  ? `No PDB bound to ${component.label}. Drop a .pdb file or import one.`
                  : 'Select an amino-acid chain to inspect or bind a 3D structure.'}
              </span>
              {component.kind === 'AA' && onOpenImport && (
                <button type="button" onClick={onOpenImport}>
                  Import PDB…
                </button>
              )}
            </div>
          ) : loadError ? (
            <div key="load-error" className="p-4 text-[12px] text-[var(--diff-mark)]">
              {loadError}
            </div>
          ) : (
            <div key="molecule-canvas" ref={primaryDivRef} id="molecule" className="mol-canvas" />
          )}
        </div>

        {showOverlay && compLayout === 'parallel' && compareBinding && (
          <div className="mol-box">
            <div className="mol-label-overlay">
              {compareBinding.label} · {compareBinding.chain}
              {compareBinding.resolution ? ` · ${compareBinding.resolution}` : ''}
              <span
                className="inline-block ml-1 px-1 rounded text-[9px] font-bold tracking-wide"
                style={{
                  background: compareBinding.origin === 'Experimental' ? 'var(--exp)' : compareBinding.origin === 'Predicted' ? 'var(--ext)' : 'var(--ref)',
                  color: compareBinding.origin === 'Experimental' ? 'var(--exp-fg)' : compareBinding.origin === 'Predicted' ? 'var(--ext-fg)' : 'var(--ref-fg)',
                }}
              >
                {compareBinding.origin === 'Experimental' ? 'EXP' : compareBinding.origin === 'Predicted' ? 'PRED' : 'REF'}
              </span>
            </div>
            <div ref={overlayDivRef} id="overlayMolecule" className="mol-canvas" />
          </div>
        )}
      </div>
    </section>
  );
};
