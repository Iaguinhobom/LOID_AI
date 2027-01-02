import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './aurora.css';
import './nebula.css';
import { installTouchFeedback } from './utils/touchFeedback';

installTouchFeedback();

createRoot(document.getElementById('root')!).render(<App />);
