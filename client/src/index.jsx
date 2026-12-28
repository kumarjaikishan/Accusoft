import React, { useState } from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import Preloader from './preloader';
import StartupSplashLoader from './components/StartupSplashLoader';
import reportWebVitals from './reportWebVitals';
import { Provider } from 'react-redux';
import store from './store/store';
import { PersistGate } from 'redux-persist/integration/react';
import { persistStore } from 'redux-persist';
import { Toaster } from 'sonner';
import { registerServiceWorker } from './utils/registerSW';

registerServiceWorker();

const hasSeenSplash = () => {
  try {
    return typeof window !== 'undefined' && window.sessionStorage.getItem('accusoft_splash_seen') === '1';
  } catch {
    return false;
  }
};

const ENABLE_STARTUP_SPLASH =
  (typeof window === 'undefined' || window.__ACCUSOFT_SPLASH__ !== false) &&
  import.meta.env.VITE_ENABLE_STARTUP_SPLASH !== 'false' &&
  !hasSeenSplash();

const root = ReactDOM.createRoot(document.getElementById('root'));
let persistor = persistStore(store);

const RootShell = () => {
  const [showSplash, setShowSplash] = useState(ENABLE_STARTUP_SPLASH);

  return (
    <Provider store={store}>
      <Toaster position="top-right" richColors closeButton duration={3500} />
      {showSplash && (
        <StartupSplashLoader
          onComplete={() => {
            try {
              window.sessionStorage.setItem('accusoft_splash_seen', '1');
            } catch {
              // ignore storage errors in restricted contexts
            }
            document.documentElement.classList.remove('splash-active');
            setShowSplash(false);
          }}
        />
      )}
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <PersistGate loading={showSplash ? null : <Preloader />} persistor={persistor}>
          <App splashActive={showSplash} />
        </PersistGate>
      </BrowserRouter>
    </Provider>
  );
};

root.render(<RootShell />);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
