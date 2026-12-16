import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Tooltip } from 'radix-ui';
import App from './App';
import Credits from './Credits';
import type { Role } from './types';
// Instrument Serif (SIL OFL 1.1), bundled rather than loaded from Google Fonts so visitors' IPs aren't sent to Google.
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import './index.css';

// Each page (/, /musical-guests/, /cast/) mounts the same app; data-role picks the view.
const root = document.getElementById('root')!;
const credits = root.dataset.role === 'credits';
const role: Role = root.dataset.role === 'guests' || root.dataset.role === 'cast' ? root.dataset.role : 'hosts';

createRoot(root).render(
  <StrictMode>
    <Tooltip.Provider delayDuration={300}>
      {credits ? <Credits /> : <App role={role} />}
    </Tooltip.Provider>
  </StrictMode>,
);
