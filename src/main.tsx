import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Tooltip } from 'radix-ui';
import App from './App';
import Credits from './Credits';
import type { Role } from './types';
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
