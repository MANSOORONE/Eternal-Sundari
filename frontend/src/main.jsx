import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

// Import CSS stylesheets verbatim from legacy
import './styles/globals.css';
import './styles/cart-drawer.css';
import './styles/catalog-grid.css';
import './styles/product-detail.css';

import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);
