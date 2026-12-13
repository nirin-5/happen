// Gemini (6.4): API-Schlüssel (nur lokal), Modellwahl, Datenschutz-Hinweis.
// Zur Wahl stehen nur Modelle, die bei der Prüfung mit dem Schlüssel geantwortet haben.
import { useEffect, useId, useRef, useState } from 'react';
import { Page } from '../../components/Page';
import { Banner, Button, Card, ExtLink, ListGroup } from '../../components/ui';
import { SwitchRow } from '../../components/fields';
import { CheckCircle, Eye, EyeSlash, Warning } from '../../components/icons';
import { setSettings, useSettings } from '../../db/settings';
import { useOnline } from '../../app/useOnline';
import { useUi } from '../../app/UiContext';
import { checkModels, DEFAULT_GEMINI_MODEL, geminiErrorText, toGeminiError, type GeminiErrorKind } from '../../lib/gemini';
import { fmtCount, fmtInt } from '../../lib/format';
import { fmtDate, toISODate } from '../../lib/date';

type Check =
  | { state: 'idle' }
  | { state: 'checking'; done: number; total: number }
  | { state: 'ok'; usable: number; tested: number }
  | { state: 'error'; kind: GeminiErrorKind; detail: string };

const MODEL_NOTE: Record<string, string> = {
  'gemini-flash-latest': 'Standard · zeigt immer auf das aktuelle Flash-Modell',
  'gemini-flash-lite-latest': 'schneller und sparsamer, Rezepte etwas einfacher',
};

export function GeminiSettings() {
  const settings = useSettings();
  const online = useOnline();
  const { toast } = useUi();
  const keyId = useId();
  const [draft, setDraft] = useState('');
  const [show, setShow] = useState(false);
  const [check, setCheck] = useState<Check>({ state: 'idle' });
  const saved = settings.geminiKey;
  const model = settings.geminiModel || DEFAULT_GEMINI_MODEL;
  const verified = settings.geminiModels;
  const autoChecked = useRef(false);

  useEffect(() => setCheck({ state: 'idle' }), [saved]);

  const test = async (key: string) => {
    setCheck({ state: 'checking', done: 0, total: 0 });
    try {
      const { usable, tested, imageModel } = await checkModels(key, (done, total) => setCheck({ state: 'checking', done, total }));
      const switchTo = usable.includes(model) ? null : usable[0];
      await setSettings({
        geminiModels: usable,
        geminiCheckedAt: Date.now(),
        geminiImageModel: imageModel ?? '',
        ...(switchTo ? { geminiModel: switchTo } : {}),
      });
      setCheck({ state: 'ok', usable: usable.length, tested });
      if (switchTo) toast(`Modell auf „${switchTo}“ umgestellt`);
    } catch (e) {
      const ge = toGeminiError(e);
      setCheck({ state: 'error', kind: ge.kind, detail: ge.detail ?? '' });
    }
  };

  // Schlüssel aus der Zeit vor der Modellprüfung: einmal von selbst prüfen
  useEffect(() => {
    if (!saved || settings.geminiCheckedAt != null || !online || autoChecked.current) return;
    autoChecked.current = true;
    test(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved, settings.geminiCheckedAt, online]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = draft.trim();
    if (!key) return;
    autoChecked.current = true;
    await setSettings({ geminiKey: key, geminiModels: [], geminiCheckedAt: null, geminiImageModel: '' });
    setDraft('');
    setShow(false);
    toast('Schlüssel gespeichert');
    if (online) test(key);
  };

  const remove = async () => {
    await setSettings({ geminiKey: '', geminiModels: [], geminiCheckedAt: null, geminiImageModel: '' });
    toast('Schlüssel gelöscht');
  };

  const models = verified.length ? verified : [model];

  return (
    <Page title="Gemini" back="/mehr">
      <div className="stack">
        <p className="page-intro secondary">
          Mit einem kostenlosen API-Schlüssel von Google schlägt Happen neue Rezepte passend zu deinem Rest vor. Die Nährwerte
          rechnet Happen selbst mit dem BLS nach – nicht die KI.
        </p>

        <Card className="stack">
          <h2 className="section-head__title">API-Schlüssel</h2>
          {saved ? (
            <>
              <p className="secondary">
                Gespeichert auf diesem Gerät: <span className="num">••••{saved.slice(-4)}</span>
              </p>
              {check.state === 'checking' && (
                <p className="secondary num" role="status">
                  {check.total ? `Modelle werden geprüft … ${fmtInt(check.done)} von ${fmtInt(check.total)}` : 'Schlüssel wird geprüft …'}
                </p>
              )}
              {check.state === 'ok' && (
                <p className="status-line status-line--ok" role="status">
                  <CheckCircle size={20} weight="fill" aria-hidden /> Schlüssel funktioniert,{' '}
                  {check.usable === check.tested
                    ? `${fmtCount(check.usable, 'Modell', 'Modelle')} nutzbar`
                    : `${fmtInt(check.usable)} von ${fmtCount(check.tested, 'Modell', 'Modellen')} nutzbar`}
                </p>
              )}
              {check.state === 'error' && (
                <Banner tone={check.kind === 'quota' ? 'warning' : 'danger'} icon={Warning}>
                  {geminiErrorText(check.kind, model)}
                  {check.detail && <span className="banner__detail">Details: {check.detail}</span>}
                </Banner>
              )}
              <div className="btn-row">
                <Button variant="secondary" onClick={() => test(saved)} disabled={!online || check.state === 'checking'}>
                  Prüfen
                </Button>
                <Button variant="danger" onClick={remove}>
                  Löschen
                </Button>
              </div>
              {!online && <p className="muted small">Zum Prüfen brauchst du eine Internetverbindung.</p>}
            </>
          ) : (
            <ol className="plain-steps secondary">
              <li>
                <ExtLink href="https://aistudio.google.com/apikey">Google AI Studio</ExtLink> öffnen und mit einem Google-Konto
                anmelden.
              </li>
              <li>„API-Schlüssel erstellen“ wählen (kostenlos, ohne Zahlungsdaten).</li>
              <li>Schlüssel kopieren und hier einfügen.</li>
            </ol>
          )}
          <form className="stack" onSubmit={save}>
            <div className="field">
              <label className="field__label" htmlFor={keyId}>
                {saved ? 'Neuen Schlüssel einfügen' : 'Schlüssel einfügen'}
              </label>
              <div className="input-with-action">
                <input
                  id={keyId}
                  className="input"
                  type={show ? 'text' : 'password'}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={200}
                />
                <button type="button" className="icon-btn" onClick={() => setShow((s) => !s)} aria-label={show ? 'Schlüssel verbergen' : 'Schlüssel anzeigen'}>
                  {show ? <EyeSlash size={22} /> : <Eye size={22} />}
                </button>
              </div>
            </div>
            <Button type="submit" disabled={!draft.trim()}>
              Speichern
            </Button>
          </form>
        </Card>

        <Card className="stack">
          <h2 className="section-head__title">Modell</h2>
          <div className="choice-list" role="radiogroup" aria-label="Gemini-Modell">
            {models.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={m === model}
                className={`choice ${m === model ? 'choice--active' : ''}`}
                onClick={() => setSettings({ geminiModel: m })}
              >
                <span className="choice__main">
                  <span className="choice__title">{m}</span>
                  {MODEL_NOTE[m] && <span className="choice__sub">{MODEL_NOTE[m]}</span>}
                </span>
                {m === model && <CheckCircle size={22} weight="fill" className="choice__check" aria-hidden />}
              </button>
            ))}
          </div>
          <p className="muted small">
            {verified.length && settings.geminiCheckedAt
              ? `Zur Wahl stehen nur Modelle, die bei der Prüfung am ${fmtDate(toISODate(new Date(settings.geminiCheckedAt)))} mit deinem Schlüssel geantwortet haben.`
              : 'Noch nicht geprüft. „Prüfen“ schickt jedem Flash-Modell eine kurze Testanfrage; danach stehen nur die zur Wahl, die antworten.'}{' '}
            Jede Testanfrage zählt zum kostenlosen Kontingent, das Google AI Studio anzeigt.
          </p>
        </Card>

        {settings.geminiImageModel ? (
          <ListGroup
            title="Bilder"
            footer="Jedes Bild ist eine eigene Anfrage an Google, bei drei Vorschlägen also drei. Gespeicherte Rezepte behalten ihr Bild, verkleinert auf diesem Gerät."
          >
            <SwitchRow
              label="Bilder zu Rezeptideen"
              sub={`mit ${settings.geminiImageModel}`}
              checked={settings.geminiImages}
              onChange={(v) => setSettings({ geminiImages: v })}
            />
          </ListGroup>
        ) : (
          <Card className="stack">
            <h2 className="section-head__title">Bilder</h2>
            <p className="secondary">
              {settings.geminiCheckedAt
                ? 'Bei der Prüfung hat kein Bildmodell mit deinem Schlüssel geantwortet. Bilder erzeugt Google oft nur mit aktivierter Abrechnung – die Rezeptideen kommen dann ohne Bild.'
                : 'Nach der Prüfung siehst du hier, ob dein Schlüssel auch Bilder zu den Rezeptideen erzeugen kann.'}
            </p>
          </Card>
        )}

        <Card className="stack">
          <h2 className="section-head__title">Datenschutz</h2>
          <p className="secondary">
            Anfragen gehen direkt von deinem Gerät an Google (Gemini API). Gesendet werden nur die Mahlzeit, das Ziel pro
            Portion, deine Ausschlussliste und dein Wunsch, für Bilder Rezeptname und Hauptzutaten – keine Einträge, kein
            Gewicht, kein Profil.
          </p>
          <p className="secondary">
            Der Schlüssel bleibt nur auf diesem Gerät gespeichert und kommt nicht ins Backup. Je nach Kontingent darf Google
            Anfragen zur Verbesserung seiner Dienste nutzen – schreib deshalb nichts Persönliches in deinen Wunsch.
          </p>
        </Card>
      </div>
    </Page>
  );
}
