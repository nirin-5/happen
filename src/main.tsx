import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { App } from './App';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/themes.css';
import './styles/global.css';
import './styles/components.css';
import { cachedTheme } from './db/theme';
import { applyTheme } from './app/theme';
import { trackNavigation } from './app/navStack';

applyTheme(cachedTheme());
trackNavigation();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
);
