import { createRoot } from 'react-dom/client';
import { PopilotApp } from './maquettes/popilot/App.tsx';
import './styles.css';

const root = document.getElementById('root');
if (root) createRoot(root).render(<PopilotApp />);
