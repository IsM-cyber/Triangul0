import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    TRIANGUL0_MP_SERVER?: string;
  }
}

const env = (import.meta as { env?: Record<string, string | undefined> }).env;
const mpServerUrl = env?.VITE_MP_SERVER_URL?.trim();
if (mpServerUrl) {
  window.TRIANGUL0_MP_SERVER = mpServerUrl;
}

createRoot(document.getElementById('root')!).render(<App />);
