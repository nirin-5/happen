// Sport-Gutschrift (2.3 S4): Anteil der Netto-Sportkalorien fürs Tagesziel, Trainingsvorlagen verwalten.
import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { Page } from '../../components/Page';
import { Card, Chip, ListGroup } from '../../components/ui';
import { Trash } from '../../components/icons';
import { setSetting, useSettings } from '../../db/settings';
import { deleteWorkoutTemplate, useWorkoutTemplates } from '../../db/sport';
import { useDayContext } from '../../db/plan';
import { ACTIVITY_BY_ID } from '../../data/activities';
import { sportCredit, sportKcal } from '../../lib/calc/sport';
import { todayISO } from '../../lib/date';
import { fmtInt } from '../../lib/format';
import { templateLabel } from '../sport/SportScreen';
import { ACTIVITY_ICONS } from '../sport/activityIcons';

const DEFAULT_SHARE = 0.5;

export function SportSettings() {
  const settings = useSettings();
  const ctx = useDayContext(todayISO());
  const templates = useWorkoutTemplates();
  const [share, setShare] = useState(settings.creditShare);
  useEffect(() => setShare(settings.creditShare), [settings.creditShare]);

  const commit = (v: number) => {
    setShare(v);
    setSetting('creditShare', v);
  };

  const example = ctx ? sportKcal(ACTIVITY_BY_ID.fussball.levels.medium.met, ctx.weightKg, 90, ctx.plan.bmr) : null;

  return (
    <Page title="Sport-Gutschrift" back="/mehr">
      <div className="stack">
        <Card className="stack">
          <div className="rate-display">
            <span className="rate-display__main num">{fmtInt(share * 100)} %</span>
            <span className="muted secondary">der Sportkalorien kommen aufs Tagesziel</span>
          </div>
          <input
            type="range"
            className="range"
            min={0}
            max={1}
            step={0.05}
            value={share}
            aria-label="Anteil der Sportkalorien in Prozent"
            aria-valuetext={`${fmtInt(share * 100)} Prozent`}
            onChange={(e) => setShare(Number(e.target.value))}
            onPointerUp={(e) => commit(Number((e.target as HTMLInputElement).value))}
            onKeyUp={(e) => commit(Number((e.target as HTMLInputElement).value))}
            onBlur={(e) => commit(Number(e.target.value))}
          />
          <div className="chip-row chip-row--wrap">
            <Chip selected={share === DEFAULT_SHARE} onClick={() => commit(DEFAULT_SHARE)}>
              Empfohlen: 50 %
            </Chip>
          </div>
          {example && (
            <p className="secondary num">
              Beispiel: 90 min Fußball (mittel) bei {fmtInt(ctx!.weightKg)} kg ≈ {fmtInt(example.net)} kcal über dem Ruheumsatz →{' '}
              <strong className="sport-credit">+{fmtInt(sportCredit(example.net, share))} kcal</strong> aufs Tagesziel.
            </p>
          )}
          <p className="muted small">
            Warum nicht 100 %? MET-Werte und Uhren schätzen den Verbrauch oft zu hoch, und der Körper gleicht einen Teil des
            Mehrverbrauchs im Alltag wieder aus. Mit 50 % bleibt das Defizit verlässlich.{' '}
            <Link href="/mehr/quellen" className="link">
              Quellen
            </Link>
          </p>
        </Card>

        <ListGroup
          title="Trainingsvorlagen"
          footer="Vorlagen legst du beim Eintragen eines Trainings an. Ein Tipp auf eine Vorlage trägt sie direkt ein."
        >
          {templates && templates.length === 0 && (
            <div className="list-row">
              <span className="list-row__main">
                <span className="list-row__title muted">Noch keine Vorlagen</span>
              </span>
            </div>
          )}
          {templates?.map((t) => {
            const I = ACTIVITY_ICONS[t.activityId];
            return (
              <div key={t.id} className="list-row list-row--icon">
                <span className="list-row__icon" style={{ ['--row-icon-bg' as string]: 'var(--sport-circle)', ['--row-icon-fg' as string]: 'var(--sport)' }}>
                  {I && <I size={18} weight="fill" />}
                </span>
                <span className="list-row__main">
                  <span className="list-row__title">{templateLabel(t)}</span>
                </span>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Vorlage ${templateLabel(t)} löschen`}
                  onClick={() => deleteWorkoutTemplate(t.id)}
                >
                  <Trash size={20} />
                </button>
              </div>
            );
          })}
        </ListGroup>
      </div>
    </Page>
  );
}
