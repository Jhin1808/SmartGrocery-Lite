import React from 'react';
import ReactDOM from 'react-dom/client';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import './theme.css';
import './index.css';
import './workspace.css';
import './auth.css';
import './market.css';
import './storefront.css';
import './signed.css';
import './harvest.css';
import App from './App';
import reportWebVitals from './reportWebVitals';

import { captureInvite } from './components/JoinList';

captureInvite();
reportWebVitals();

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
