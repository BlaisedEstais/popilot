import { createRoot } from 'react-dom/client';
import { JalonApp } from './App.tsx';
import './styles.css';

const root = document.getElementById('root');
if (root) createRoot(root).render(<JalonApp />);
