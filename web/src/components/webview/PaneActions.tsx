import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AppWindow, Download, Maximize2, Minimize2, PanelLeftClose } from 'lucide-react';
import type { PaneId } from '../../domain/webviewTypes';
import { t } from '../../workspaceText';

export const PlotHeader = createContext<HTMLDivElement|null>(null);
const WindowContext = createContext<{ detached: boolean; toggle: () => void } | null>(null);

interface FrameProps {
  id: PaneId;
  children: React.ReactNode;
  theme: string;
  onMessage: (message: string) => void;
  onCandidate: (candidateId: string) => void;
}

export const candidateType = 'application/x-antibody-candidate';

// Keep the same React tree, event root and WebGL canvas while moving the pane.
export function PaneFrame({ id, theme, children, onMessage, onCandidate }: FrameProps) {
  const dock = useRef<HTMLDivElement>(null);
  const [host] = useState(() => document.createElement('div'));
  const [popup, setPopup] = useState<Window | null>(null);
  const acceptsCandidate = id === 'structures' || id === 'sequences';

  useLayoutEffect(() => {
    host.className = 'pane-host';
    host.dataset.pane = id;
    host.tabIndex = -1;
    const container = popup?.document.body ?? dock.current;
    container?.appendChild(host);
    const restore = () => {
      dock.current?.appendChild(host);
      setPopup(null);
    };
    const close = () => popup?.close();
    popup?.addEventListener('pagehide', restore);
    window.addEventListener('pagehide', close);
    window.dispatchEvent(new Event('resize'));
    return () => {
      window.removeEventListener('pagehide', close);
      popup?.removeEventListener('pagehide', restore);
      host.remove();
      close();
    };
  }, [popup, host, id]);

  useEffect(() => {
    if (popup && !popup.closed) popup.document.documentElement.dataset.theme = theme;
  }, [popup, theme]);

  useEffect(() => {
    if (!acceptsCandidate) return;
    const over = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes(candidateType)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      host.classList.add('drop-ready');
    };
    const leave = () => host.classList.remove('drop-ready');
    const drop = (event: DragEvent) => {
      leave();
      const candidate = event.dataTransfer?.getData(candidateType);
      if (!candidate) return;
      event.preventDefault();
      event.stopPropagation();
      onCandidate(candidate);
      host.focus();
    };
    host.addEventListener('dragover', over);
    host.addEventListener('dragleave', leave);
    host.addEventListener('drop', drop);
    return () => {
      host.removeEventListener('dragover', over);
      host.removeEventListener('dragleave', leave);
      host.removeEventListener('drop', drop);
    };
  }, [acceptsCandidate, host, onCandidate]);

  function toggle() {
    if (popup) {
      setPopup(null);
      return;
    }
    const child = window.open('', '_blank', 'popup,width=980,height=720');
    if (!child) return onMessage(t('blocked'));
    child.document.title = t(id) + ' · Antibody Insight';
    child.document.documentElement.lang = document.documentElement.lang;
    child.document.body.className = 'pane-window wv-shell';
    document.querySelectorAll('style,link[rel="stylesheet"]').forEach(node => {
      child.document.head.appendChild(node.cloneNode(true));
    });
    setPopup(child);
  }

  return <div className="pane-dock" ref={dock} data-dock={id}>
    {popup && <div className="pane-vacancy">
      <button type="button" onClick={() => popup.focus()}>{t(id)} · {t('focus')}</button>
      <button type="button" onClick={toggle}>{t('attach')}</button>
    </div>}
    <WindowContext.Provider value={{ detached: !!popup, toggle }}>
      {createPortal(children, host)}
    </WindowContext.Provider>
  </div>;
}

interface ActionsProps {
  id: PaneId;
  isMaximized: boolean;
  onToggleMaximize: () => void;
  onExport: () => void;
  exportLabel: string;
  disabled?: boolean;
}

export function PaneActions({ id, isMaximized, onToggleMaximize, onExport, exportLabel, disabled }: ActionsProps) {
  const pane = useContext(WindowContext);
  const popLabel = (pane?.detached ? t('attach') : t('detach')) + ' · ' + t(id);
  const sizeLabel = (isMaximized ? t('restore') : t('maximize')) + ' · ' + t(id);
  const header=useContext(PlotHeader);
  const actions=<div className="pane-actions">
    <button type="button" title={popLabel} aria-label={popLabel} onClick={pane?.toggle}>
      {pane?.detached ? <PanelLeftClose /> : <AppWindow />}
    </button>
    {!pane?.detached && <button type="button" className="pane-focus" onClick={onToggleMaximize}
      aria-label={sizeLabel} title={sizeLabel} aria-pressed={isMaximized}>
      {isMaximized ? <Minimize2 /> : <Maximize2 />}
    </button>}
    <button type="button" title={exportLabel} aria-label={exportLabel} disabled={disabled} onClick={onExport}>
      <Download />
    </button>
  </div>;
  return header&&id==='plots'?createPortal(actions,header):actions;
}
