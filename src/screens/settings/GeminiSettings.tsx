// Gemini (6.4): API-Schlüssel (nur lokal), Modellwahl, Datenschutz-Hinweis.
import { useEffect, useId, useState } from 'react';
import { Page } from '../../components/Page';
import { Banner, Button, Card, ExtLink } from '../../components/ui';
import { CheckCircle, Eye, EyeSlash, Warning } from '../../components/icons';
import { setSettings, useSettings } from '../../db/settings';
import { useOnline } from '../../app/useOnline';
import { useUi } from '../../app/UiContext';
import {
  DEFAULT_GEMINI_MODEL,
  FALLBACK_MODELS,
  geminiErrorText,
  listTextModels,
  toGeminiError,
  type GeminiErrorKind,
} from '../../lib/gemini';
import { fmtCount } from '../../lib/format';

type Check = { state: 'idle' } | { state: 'checking' } | { state: 'ok'; models: string[] } | { state: 'error'; kind: GeminiErrorKind; detail: string };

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

  useEffect(() => setCheck({ state: 'idle' }), [saved]);

  const test = async (key: string) => {
    setCheck({ state: 'checking' });
    try {
      const models = await listTextModels(key);
      setCheck({ state: 'ok', models });
      return true;
    } catch (e) {
      const ge = toGeminiError(e);
      setCheck({ state: 'error', kind: ge.kind, detail: ge.detail ?? '' });
      return false;
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = draft.trim();
    if (!key) return;
    await setSettings({ geminiKey: key });
    setDraft('');
    setShow(false);
    toast('Schlüssel gespeichert');
    if (online) test(key);
  };

  const remove = async () => {
    await setSettings({ geminiKey: '' });
    toast('Schlüssel gelöscht');
  };

  const fetched = check.state === 'ok' && check.models.length ? check.models : null;
  const models = fetched ? [...fetched, ...(fetched.includes(model) ? [] : [model])] : [...new Set([...FALLBACK_MODELS, model])];
  const note = (m: string) => (fetched && !fetched.includes(m) ? 'für deinen Schlüssel nicht verfügbar – bitte ein anderes wählen' : MODEL_NOTE[m]);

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
              {check.state === 'checking' && <p className="secondary" role="status">Wird geprüft …</p>}
              {check.state === 'ok' && (
                <p className="status-line status-line--ok" role="status">
                  <CheckCircle size={20} weight="fill" aria-hidden /> Schlüssel funktioniert ·{' '}
                  {fmtCount(check.models.length, 'Flash-Modell', 'Flash-Modelle')} verfügbar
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
                  {note(m) && <span className="choice__sub">{note(m)}</span>}
                </span>
                {m === model && <CheckCircle size={22} weight="fill" className="choice__check" aria-hidden />}
              </button>
            ))}
          </div>
          <p className="muted small">
            {check.state === 'ok'
              ? 'Die Liste kommt direkt von Google und zeigt die Flash-Modelle, die dein Schlüssel nutzen kann.'
              : 'Mit „Prüfen“ holt Happen die aktuelle Modellliste von Google.'}{' '}
            Wie viele Anfragen das kostenlose Kontingent pro Tag erlaubt, zeigt Google AI Studio.
          </p>
        </Card>

        <Card className="stack">
          <h2 className="section-head__title">Datenschutz</h2>
          <p className="secondary">
            Anfragen gehen direkt von deinem Gerät an Google (Gemini API). Gesendet werden nur die Mahlzeit, das Ziel pro
            Portion, deine Ausschlussliste und dein Wunsch – keine Einträge, kein Gewicht, kein Profil.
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
