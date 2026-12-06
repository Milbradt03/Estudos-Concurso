import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';
import { iniciarAtualizacaoAutomatica } from './ui/atualizacaoApp';

iniciarAtualizacaoAutomatica();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
