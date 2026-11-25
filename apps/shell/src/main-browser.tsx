import { createRoot } from 'react-dom/client';
import { Browser } from './browser/Browser.tsx';
import './styles.css';

// `#support.app/jalon/tickets/48262` opens the demo on that page (handy for links and captures).
const start = decodeURIComponent(window.location.hash.slice(1)) || undefined;

const root = document.getElementById('root');
if (root) createRoot(root).render(<Browser startUrl={start} />);
