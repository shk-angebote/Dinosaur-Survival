import './services/characterSlot'; // ZUERST: legt den Charakter-Platz fest, bevor andere Teile den Browser-Speicher lesen
import { createRoot } from 'react-dom/client';
import './index.css';
import './multiplayerBridge';
import './village3d';
import './worldmap3d';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
