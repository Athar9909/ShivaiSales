import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import {ErrorBoundary} from './components';
import './styles.css';
import './operations.css';
import './design-reset.css';
import './outreach/outreach.css';
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><ErrorBoundary full><App/></ErrorBoundary></React.StrictMode>);
