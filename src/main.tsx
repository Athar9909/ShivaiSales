import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import {ErrorBoundary} from './components';
import './styles.css';
import './operations.css';
import './design-reset.css';
import './outreach/outreach.css';
import {reloadForNewVersion} from './chunkReload';
// A new version went live while this tab was open: load it instead of showing an error.
window.addEventListener('vite:preloadError',event=>{if(reloadForNewVersion())event.preventDefault()});
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><ErrorBoundary full><App/></ErrorBoundary></React.StrictMode>);
