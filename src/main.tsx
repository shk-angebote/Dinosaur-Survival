import './services/characterSlot'; // ZUERST: legt den Charakter-Platz fest, bevor andere Teile den Browser-Speicher lesen
import { redirectToLastWorld } from './services/lastWorld';
import { startClientDiag } from './services/clientDiag';
import { createRoot } from 'react-dom/client';
import './index.css';
import './services/assetCache'; // vor allem, was 3D-Modelle lädt
import './multiplayerBridge';
import './village3d';
import './worldmap3d';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';

// Hauptadresse: zuerst in die zuletzt gespielte Welt weiterleiten (sonst landet man immer in Welt 1)
if (!redirectToLastWorld()) {
  startClientDiag();
  createRoot(document.getElementById('root')!).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}
