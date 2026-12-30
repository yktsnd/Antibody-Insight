import {UsageChoice} from './UsageChoice';
import {begin,loadError} from './usage';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { initializeNumberingEngine } from './domain/sequenceTools';
import './index.css';
import './workspace-controls.css';

const rootNode = document.getElementById('root');
if (!rootNode) throw new Error('Application root is missing.');

const root = createRoot(rootNode);
begin();
root.render(
  <main role="status" className="app-loading-screen">
    <span className="app-loading-name">Antibody Insight</span>
    <span className="app-loading-status">Loading local sequence tools…</span>
  </main>
);
void initializeNumberingEngine()
  .then(() => root.render(<><UsageChoice/><ErrorBoundary><App /></ErrorBoundary></>))
  .catch(() => {
    loadError();
    root.render(<>
    <UsageChoice/>
    <main role="alert" className="app-loading-screen">
      <span className="app-loading-name" style={{color: 'var(--danger, #dc2626)'}}>Load Error</span>
      <span className="app-loading-status">Local sequence tools could not be loaded. Restart Antibody Insight and try again.</span>
    </main>
    </>);
  });
