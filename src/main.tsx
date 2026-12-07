import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import 'leaflet/dist/leaflet.css';
import App from './App.tsx';
import './index.css';

// Capture sensitive NFC/QR query parameters synchronously before first paint
// and erase the full URL from browser address bar & web history immediately.
declare global {
  interface Window {
    __ANIDA_BOOT_SEARCH__?: string;
  }
}

if (typeof window !== 'undefined' && window.location.search) {
  const params = new URLSearchParams(window.location.search);
  if (
    params.has('token') ||
    params.has('code') ||
    params.has('pin') ||
    params.has('especie')
  ) {
    window.__ANIDA_BOOT_SEARCH__ = window.location.search;
    const preservedHash = window.location.hash === '#admin' ? '#admin' : '';
    window.history.replaceState(null, '', `${window.location.pathname}${preservedHash}`);
  }
}

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(<App />);
