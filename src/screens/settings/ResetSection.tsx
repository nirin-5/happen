// Zurücksetzen unter Profil & Ziele: nur die eingetragenen Werte oder alles (mit Rückfrage).
import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, Card } from '../../components/ui';
import { ArrowCounterClockwise, Trash } from '../../components/icons';
import { useBackupReminder, useDataCounts } from '../../db/backup';
import { resetAll, resetEntries } from '../../db/reset';
import { fmtCount, fmtInt } from '../../lib/format';
import { useUi } from '../../app/UiContext';
import { lastBackupText } from './BackupScreen';

type Kind = 'entries' | 'all';

const TEXT: Record<Kind, { title: string; card: string; sheet: string; keeps: string; confirm: string; done: string }> = {
  entries: {
    title: 'Eingetragenes löschen',
    card: 'Löscht Tagebuch, Sport, Gewicht und Körpermaße. Profil, Ziele, Rezepte, eigene Lebensmittel und Vorlagen bleiben.',
    sheet: 'Gelöscht werden Tagebuch, Sport, Gewicht, Körpermaße und der daraus gelernte Verbrauch.',
    keeps: 'Profil, Ziele, eigene Lebensmittel, Rezepte, Vorlagen und Einstellungen bleiben.',
    confirm: 'Löschen',
    done: 'Einträge gelöscht',
  },
  all: {
    title: 'Alles zurücksetzen',
    card: 'Löscht alle deine Daten und Einstellungen, danach richtest du Happen neu ein. Design und Gemini-Schlüssel bleiben.',
    sheet: 'Gelöscht werden alle deine Daten und Einstellungen: Profil, Ziele, Tagebuch, Gewicht, Rezepte, eigene Lebensmittel und Vorlagen. Danach richtest du Happen neu ein.',
    keeps: 'Design und Gemini-Schlüssel bleiben auf diesem Gerät.',
    confirm: 'Zurücksetzen',
    done: 'Happen ist zurückgesetzt',
  },
};

export function ResetSection() {
  const [kind, setKind] = useState<Kind | null>(null);
  const [busy, setBusy] = useState(false);
  const counts = useDataCounts();
  const backup = useBackupReminder();
  const { toast } = useUi();
  const [, navigate] = useLocation();
  const t = kind ? TEXT[kind] : null;

  const run = async () => {
    if (!kind) return;
    setBusy(true);
    try {
      if (kind === 'all') {
        await resetAll();
        navigate('/willkommen', { replace: true });
      } else {
        await resetEntries();
        navigate('/', { replace: true });
      }
      toast(TEXT[kind].done);
    } finally {
      setBusy(false);
      setKind(null);
    }
  };

  return (
    <section className="stack" aria-labelledby="reset-title">
      <h2 className="section-title" id="reset-title">
        Zurücksetzen
      </h2>
      <Card className="reset">
        {(['entries', 'all'] as const).map((k) => (
          <div key={k} className="reset__option">
            <h3 className="reset__title">{TEXT[k].title}</h3>
            <p className="secondary">{TEXT[k].card}</p>
            <Button variant="danger" icon={k === 'all' ? ArrowCounterClockwise : Trash} onClick={() => setKind(k)}>
              {TEXT[k].title} …
            </Button>
          </div>
        ))}
      </Card>

      <BottomSheet
        open={!!kind}
        onClose={() => !busy && setKind(null)}
        title={t ? `${t.title}?` : undefined}
        footer={
          <div className="btn-row">
            <Button variant="secondary" onClick={() => setKind(null)} disabled={busy}>
              Abbrechen
            </Button>
            <Button variant="danger" onClick={run} disabled={busy}>
              {busy ? 'Wird gelöscht …' : t?.confirm}
            </Button>
          </div>
        }
      >
        {t && (
          <div className="stack">
            <p>
              {t.sheet}
              {counts && counts.entries + counts.weights > 0 && (
                <>
                  {' '}
                  Darunter{' '}
                  <span className="num">
                    {fmtCount(counts.entries, 'Eintrag', 'Einträge')} an {fmtCount(counts.days, 'Tag', 'Tagen')}
                    {counts.weights > 0 && ` und ${fmtInt(counts.weights)} Gewichtswerte`}
                  </span>
                  .
                </>
              )}
            </p>
            <p className="secondary">{t.keeps}</p>
            <p className="secondary">
              Das lässt sich nicht rückgängig machen. {backup ? `${lastBackupText(backup.lastBackupAt)}. ` : ''}
              <Link href="/mehr/backup" className="link">
                Vorher sichern
              </Link>
            </p>
          </div>
        )}
      </BottomSheet>
    </section>
  );
}
