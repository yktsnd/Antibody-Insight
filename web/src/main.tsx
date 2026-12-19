import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { initializeNumberingEngine } from './domain/sequenceTools';
import './index.css';

const rootNode = document.getElementById('root');
if (!rootNode) throw new Error('Application root is missing.');

const root = createRoot(rootNode);
root.render(<main role="status">Loading local sequence tools…</main>);
void initializeNumberingEngine()
  .then(() => root.render(<ErrorBoundary><App /></ErrorBoundary>))
  .catch(() => root.render(<main role="alert">Local sequence tools could not be loaded. Restart Antibody Insight and try again.</main>));
