import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Register offline-first service worker for PWA installability
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration skipped if blocked in restricted context
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
