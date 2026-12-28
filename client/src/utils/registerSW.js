import { toast } from 'sonner';

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000; // Check every hour while open

const promptForUpdate = (registration) => {
  if (!registration?.waiting) return;

  toast.info('A new version of Accusoft is available.', {
    id: 'pwa-update-available',
    duration: Infinity,
    action: {
      label: 'Update Now',
      onClick: () => {
        registration.waiting?.postMessage({ type: 'SKIP_WAITING' });
      },
    },
  });
};

export const registerServiceWorker = () => {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD) return;

  let refreshing = false;

  // Reload once the newly activated service worker takes control
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((registration) => {
        // Check immediately in case a new version was already installed
        if (registration.waiting) {
          promptForUpdate(registration);
        }

        // Listen for newly deployed service workers
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (!newWorker) return;

          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              promptForUpdate(registration);
            }
          });
        });

        // Proactively check for updates whenever user returns to the app / installed PWA
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            registration.update().catch(() => {});
          }
        });

        // Periodic background check for long-running desktop tabs / PWAs
        setInterval(() => {
          registration.update().catch(() => {});
        }, UPDATE_CHECK_INTERVAL_MS);
      })
      .catch(() => {
        // Service worker registration failed (non-fatal)
      });
  });
};
