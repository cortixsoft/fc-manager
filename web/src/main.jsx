import { createRoot } from 'react-dom/client';
import '../../src/styles.css';
import './web.css';
import App from './App';
import ErrorBoundary from '../../src/components/ErrorBoundary';
import { takeInviteFromLocation } from './inviteLocation.mjs';

// Read once, before React renders (and before StrictMode could run it twice): the #secret leaves the address bar.
const invite = takeInviteFromLocation(window.location, window.history);

createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <App invite={invite} />
  </ErrorBoundary>
);
