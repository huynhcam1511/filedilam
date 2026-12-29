import React from 'react';
import { createRoot } from 'react-dom/client';
import { Agentation } from 'agentation';

const hostId = 'fdl-react-agentation-root';
if (typeof document !== 'undefined' && !document.getElementById(hostId)) {
  const container = document.createElement('div');
  container.id = hostId;
  document.body.appendChild(container);
  createRoot(container).render(React.createElement(Agentation));
}
