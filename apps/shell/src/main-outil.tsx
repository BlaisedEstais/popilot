import { useBrowserBridge } from '@popilot/ui';
import { createRoot } from 'react-dom/client';
import { ToolPlaceholder } from './maquettes/outil/ToolPlaceholder.tsx';
import { useHashPath } from './maquettes/router.ts';
import './styles.css';

function App() {
  const id = new URLSearchParams(window.location.search).get('outil') ?? 'jalon';
  const [path, navigate] = useHashPath('/');
  useBrowserBridge(path, undefined, navigate);
  return <ToolPlaceholder toolId={id} path={path} />;
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);
