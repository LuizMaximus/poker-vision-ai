import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {AnalyticsConsentBanner} from './components/AnalyticsConsentBanner';

createRoot(document.getElementById('root')!).render(<><App /><AnalyticsConsentBanner /></>);
