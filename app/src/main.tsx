import '@fontsource/bebas-neue/latin-400.css';
import '@fontsource/montserrat/latin-400.css';
import '@fontsource/montserrat/latin-500.css';
import '@fontsource/montserrat/latin-600.css';
import '@fontsource/montserrat/latin-700.css';
import '@fontsource/montserrat/latin-800.css';
import './estilos.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ProvedorLogin } from './login';

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <ProvedorLogin>
      <App />
    </ProvedorLogin>
  </StrictMode>,
);
