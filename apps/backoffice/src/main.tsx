import { createRoot } from 'react-dom/client';
import { BackofficeApp } from './App.tsx';
import './styles.css';

const root = document.getElementById('root');
if (root) createRoot(root).render(<BackofficeApp />);
