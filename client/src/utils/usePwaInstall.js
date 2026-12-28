import { useEffect, useState, useCallback } from 'react';

let deferredPromptEvent = null;

export const usePwaInstall = () => {
  const [canInstall, setCanInstall] = useState(Boolean(deferredPromptEvent));

  useEffect(() => {
    const isStandalone =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator?.standalone === true);

    if (isStandalone) {
      setCanInstall(false);
      return undefined;
    }

    const handleBeforeInstall = (event) => {
      event.preventDefault();
      deferredPromptEvent = event;
      setCanInstall(true);
    };

    const handleAppInstalled = () => {
      deferredPromptEvent = null;
      setCanInstall(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPromptEvent) return false;
    deferredPromptEvent.prompt();
    const { outcome } = await deferredPromptEvent.userChoice;
    deferredPromptEvent = null;
    setCanInstall(false);
    return outcome === 'accepted';
  }, []);

  return { canInstall, promptInstall };
};
