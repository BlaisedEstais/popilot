/**
 * The entry of the doc tab (`docs/index.html`, served at `/popilot/docs/`): the repository's docs
 * and the deck's place, in POpilot's identity, without the app's sidebar nor its API.
 */
import { createRoot } from 'react-dom/client';
import { DocsApp } from './docs/DocsApp.tsx';
import './styles.css';
import './docs/docs.css';

const root = document.getElementById('root');
if (root) createRoot(root).render(<DocsApp />);
