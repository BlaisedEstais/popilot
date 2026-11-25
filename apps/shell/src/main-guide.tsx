import { createRoot } from 'react-dom/client';
import { Guide } from './guide/Guide.tsx';
import './styles.css';

const root = document.getElementById('root');
if (root) createRoot(root).render(<Guide />);
