import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import { aplicarTema, temaGuardado } from './lib/temas';
import App from './App';

aplicarTema(temaGuardado());

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
