import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

// Use HashRouter when hosted on static subpaths like GitHub Pages so deep links work without 404s
const isGitHubPages =
  typeof window !== 'undefined' && window.location.hostname.endsWith('github.io');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App useHashRouter={isGitHubPages} />
  </StrictMode>
);
