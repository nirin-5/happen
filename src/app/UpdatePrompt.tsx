// Hinweis, wenn eine neue Version der App bereitsteht (Service Worker wartet).
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Banner, Button } from '../components/ui';
import { ArrowClockwise } from '../components/icons';

export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // beim Öffnen und stündlich nach Updates sehen
      if (reg) window.setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
    },
  });
  if (!needRefresh) return null;
  return (
    <div className="update-bar">
      <Banner
        tone="accent"
        icon={ArrowClockwise}
        onDismiss={() => setNeedRefresh(false)}
        action={
          <Button variant="primary" className="btn--small" onClick={() => updateServiceWorker(true)}>
            Aktualisieren
          </Button>
        }
      >
        Neue Version verfügbar.
      </Banner>
    </div>
  );
}
