// Barcode-Scanner (9.6): Vollbild-Kamera, Scanrahmen mit Ecken in Koralle, Link „EAN eingeben“.
// Treffer → Mengenauswahl; kein Treffer → „Als eigenes Lebensmittel anlegen“.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BottomSheet } from '../../components/BottomSheet';
import { Button } from '../../components/ui';
import { ArrowClockwise, Keyboard, Plus, X } from '../../components/icons';
import { lookupBarcode, type BarcodeLookup } from '../../db/barcode';
import type { Food } from '../../db/types';
import { normalizeEan } from '../../lib/off';
import type { BarcodeReader } from '../../lib/barcodeReader';

type State =
  | { kind: 'starting' }
  | { kind: 'scanning' }
  | { kind: 'camera_error'; message: string }
  | { kind: 'looking'; ean: string }
  | { kind: 'not_found'; ean: string; name?: string }
  | { kind: 'error'; ean: string; message: string };

function cameraMessage(e: unknown): string {
  const name = (e as Error)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return 'Kein Zugriff auf die Kamera. Erlaube ihn in den Einstellungen deines iPhones (Safari → Kamera) oder gib die EAN ein.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'NoCamera') return 'Keine Kamera gefunden. Gib die EAN stattdessen ein.';
  if (name === 'NotReadableError') return 'Die Kamera wird gerade von einer anderen App benutzt. Schließ sie und versuch es erneut.';
  return 'Die Kamera ließ sich nicht starten. Gib die EAN stattdessen ein.';
}

export function lookupMessage(r: Extract<BarcodeLookup, { kind: 'error' }>): string {
  if (r.reason === 'offline') return 'Du bist offline. Der Barcode-Abruf braucht eine Internetverbindung. Versuch es später oder leg das Produkt selbst an.';
  if (r.reason === 'rate') return `Zu viele Abfragen in kurzer Zeit. Versuch es in ${r.waitSec ?? 60} Sekunden erneut.`;
  return 'Open Food Facts antwortet gerade nicht. Versuch es später oder leg das Produkt selbst an.';
}

export function Scanner({
  open,
  onClose,
  onFound,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onFound: (food: Food) => void;
  onCreate: (ean: string, name?: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<State>({ kind: 'starting' });
  const [manual, setManual] = useState(false);
  const [run, setRun] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const stopCameraRef = useRef<() => void>(() => undefined);
  const onFoundRef = useRef(onFound);
  onFoundRef.current = onFound;

  const lookup = async (ean: string) => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setState({ kind: 'looking', ean });
    try {
      const r = await lookupBarcode(ean, ac.signal);
      if (ac.signal.aborted) return;
      if (r.kind === 'found') onFoundRef.current(r.food);
      else if (r.kind === 'not_found') setState({ kind: 'not_found', ean, name: r.name });
      else setState({ kind: 'error', ean, message: lookupMessage(r) });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setState({ kind: 'error', ean, message: 'Das hat nicht geklappt. Versuch es noch einmal.' });
    }
  };
  const lookupRef = useRef(lookup);
  lookupRef.current = lookup;

  // Kamera starten und Bilder auswerten, bis ein gültiger Code erkannt ist
  useEffect(() => {
    if (!open) return;
    let alive = true;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    setState({ kind: 'starting' });

    const stop = () => {
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      window.clearTimeout(timer);
    };
    stopCameraRef.current = () => {
      alive = false;
      stop();
    };

    (async () => {
      let reader: BarcodeReader;
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no camera'), { name: 'NoCamera' });
        const [mod, s] = await Promise.all([
          import('../../lib/barcodeReader'),
          navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          }),
        ]);
        stream = s;
        if (!alive) return stop();
        reader = mod.createBarcodeReader();
        const video = videoRef.current!;
        video.srcObject = s;
        await video.play().catch(() => undefined);
      } catch (e) {
        stop();
        if (alive) setState({ kind: 'camera_error', message: cameraMessage(e) });
        return;
      }
      if (!alive) return stop();
      setState({ kind: 'scanning' });

      const tick = async () => {
        if (!alive) return;
        const video = videoRef.current;
        if (video && video.readyState >= 2) {
          try {
            const ean = (await reader.detect(video)).map(normalizeEan).find((c): c is string => !!c);
            if (ean && alive) {
              stop();
              navigator.vibrate?.(30);
              lookupRef.current(ean);
              return;
            }
          } catch {
            // einzelnes Bild nicht lesbar → weiter
          }
        }
        timer = window.setTimeout(tick, 120);
      };
      tick();
    })();

    return () => {
      alive = false;
      stop();
      abortRef.current?.abort();
    };
  }, [open, run]);

  // Escape schließt (außer das EAN-Sheet ist offen); Fokus beim Öffnen auf „Schließen“
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const manualRef = useRef(manual);
  manualRef.current = manual;
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => closeRef.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !manualRef.current) onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!open) return null;

  const retry = () => setRun((r) => r + 1);
  const showFrame = state.kind === 'starting' || state.kind === 'scanning';

  return createPortal(
    <div className="scanner" role="dialog" aria-modal="true" aria-label="Barcode scannen">
      <video ref={videoRef} className="scanner__video" playsInline muted aria-hidden />
      {showFrame && (
        <div className="scanner__frame" aria-hidden>
          <span className="scanner__corner scanner__corner--tl" />
          <span className="scanner__corner scanner__corner--tr" />
          <span className="scanner__corner scanner__corner--bl" />
          <span className="scanner__corner scanner__corner--br" />
        </div>
      )}

      <div className="scanner__top">
        <button ref={closeRef} type="button" className="scanner__close" aria-label="Scanner schließen" onClick={onClose}>
          <X size={22} weight="bold" />
        </button>
        <h1 className="scanner__title">Barcode scannen</h1>
      </div>

      <div className="scanner__bottom" aria-live="polite">
        {showFrame && (
          <>
            <p className="scanner__hint">{state.kind === 'starting' ? 'Kamera wird gestartet …' : 'Halte den Barcode in den Rahmen.'}</p>
            <button type="button" className="scanner__link" onClick={() => setManual(true)}>
              <Keyboard size={20} weight="fill" aria-hidden />
              EAN eingeben
            </button>
          </>
        )}

        {state.kind === 'looking' && (
          <div className="scanner__panel">
            <p className="scanner__panel-title">Suche Produkt …</p>
            <p className="muted secondary num">EAN {state.ean}</p>
          </div>
        )}

        {state.kind === 'camera_error' && (
          <div className="scanner__panel">
            <p>{state.message}</p>
            <div className="scanner__actions">
              <Button icon={Keyboard} onClick={() => setManual(true)}>
                EAN eingeben
              </Button>
              <Button variant="secondary" icon={ArrowClockwise} onClick={retry}>
                Kamera erneut starten
              </Button>
            </div>
          </div>
        )}

        {state.kind === 'not_found' && (
          <div className="scanner__panel">
            <p className="scanner__panel-title">Kein Produkt zu diesem Barcode gefunden.</p>
            <p className="muted secondary">
              {state.name ? `„${state.name}“ ist bei Open Food Facts ohne vollständige Nährwerte eingetragen. ` : ''}
              Leg es als eigenes Lebensmittel an – beim nächsten Scan ist es sofort da.
            </p>
            <p className="muted small num">EAN {state.ean}</p>
            <div className="scanner__actions">
              <Button icon={Plus} onClick={() => onCreate(state.ean, state.name)}>
                Als eigenes Lebensmittel anlegen
              </Button>
              <Button variant="secondary" icon={ArrowClockwise} onClick={retry}>
                Erneut scannen
              </Button>
            </div>
          </div>
        )}

        {state.kind === 'error' && (
          <div className="scanner__panel">
            <p>{state.message}</p>
            <div className="scanner__actions">
              <Button icon={ArrowClockwise} onClick={() => lookup(state.ean)}>
                Erneut versuchen
              </Button>
              <Button variant="secondary" icon={Plus} onClick={() => onCreate(state.ean)}>
                Selbst anlegen
              </Button>
            </div>
          </div>
        )}
      </div>

      <EanSheet
        open={manual}
        onClose={() => setManual(false)}
        onSubmit={(ean) => {
          setManual(false);
          stopCameraRef.current();
          lookup(ean);
        }}
      />
    </div>,
    document.body,
  );
}

function EanSheet({ open, onClose, onSubmit }: { open: boolean; onClose: () => void; onSubmit: (ean: string) => void }) {
  const [value, setValue] = useState('');
  const [touched, setTouched] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const ean = normalizeEan(value);
  const digits = value.replace(/\D/g, '').length;
  const error = touched && !ean ? (digits < 8 ? 'Eine EAN hat 8 oder 13 Ziffern.' : 'Die Prüfziffer passt nicht. Bitte prüf die Nummer.') : null;

  useEffect(() => {
    if (open) {
      setValue('');
      setTouched(false);
    }
  }, [open]);

  const submit = () => {
    setTouched(true);
    if (ean) onSubmit(ean);
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="EAN eingeben"
      initialFocus={inputRef}
      footer={
        <Button block onClick={submit} disabled={digits < 8}>
          Produkt suchen
        </Button>
      }
    >
      <div className="field">
        <label className="field__label" htmlFor="ean-input">
          Nummer unter dem Barcode
        </label>
        <input
          id="ean-input"
          ref={inputRef}
          className="input num"
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="search"
          maxLength={18}
          placeholder="z. B. 4008400402222"
          value={value}
          aria-invalid={!!error}
          onChange={(e) => setValue(e.target.value.replace(/[^\d ]/g, ''))}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
        />
        {error ? <span className="field__error">{error}</span> : <span className="field__hint">8 oder 13 Ziffern, ohne Leerzeichen.</span>}
      </div>
    </BottomSheet>
  );
}
