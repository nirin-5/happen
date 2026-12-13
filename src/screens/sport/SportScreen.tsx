// Sport eintragen/bearbeiten (2.3 S1–S5): Aktivität, Intensität, Dauer, Live-Vorschau der Gutschrift, Vorlagen.
import { useEffect, useState, type CSSProperties } from 'react';
import { useLocation } from 'wouter';
import { Page } from '../../components/Page';
import { Button, Card, Chip, Segmented } from '../../components/ui';
import { NumberField, TextField } from '../../components/fields';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { Bookmark, Trash } from '../../components/icons';
import { ACTIVITIES, ACTIVITY_BY_ID, CUSTOM_ACTIVITY, CUSTOM_ACTIVITY_NAME, INTENSITIES, INTENSITY_LABEL, activityName } from '../../data/activities';
import type { Intensity, WorkoutTemplate } from '../../db/types';
import {
  addActivity,
  deleteActivity,
  restoreActivity,
  saveWorkoutTemplate,
  updateActivity,
  useActivity,
  useWorkoutTemplates,
} from '../../db/sport';
import { useDayContext } from '../../db/plan';
import { customKcal, sportCredit, sportKcal } from '../../lib/calc/sport';
import { fmtDate, type ISODate } from '../../lib/date';
import { fmtInt, fmtMet } from '../../lib/format';
import { useUi } from '../../app/UiContext';
import { dayPath } from '../../app/routes';
import { ACTIVITY_ICONS } from './activityIcons';

const MINUTE_CHIPS = [30, 45, 60, 90];

export function templateLabel(t: Pick<WorkoutTemplate, 'activityId' | 'minutes' | 'level' | 'name' | 'kcal'>): string {
  const detail = t.activityId === CUSTOM_ACTIVITY ? `${fmtInt(t.kcal ?? 0)} kcal` : INTENSITY_LABEL[t.level];
  return `${activityName(t)} · ${fmtInt(t.minutes)} min · ${detail}`;
}

export function SportScreen({ date, id }: { date: ISODate; id?: string }) {
  const [, navigate] = useLocation();
  const { toast } = useUi();
  const ctx = useDayContext(date);
  const existing = useActivity(id);
  const templates = useWorkoutTemplates();
  const [activityId, setActivityId] = useState<string | null>(null);
  const [level, setLevel] = useState<Intensity>('medium');
  const [minutes, setMinutes] = useState<number | null>(60);
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  // beim Bearbeiten die gespeicherten Werte übernehmen
  useEffect(() => {
    if (existing) {
      setActivityId(existing.activityId);
      setLevel(existing.level);
      setMinutes(existing.minutes);
      if (existing.activityId === CUSTOM_ACTIVITY) {
        setName(existing.name ?? '');
        setKcal(existing.kcalNet);
      }
    }
  }, [existing]);

  const back = () => navigate(dayPath(date), { replace: true });
  const custom = activityId === CUSTOM_ACTIVITY;
  const def = activityId && !custom ? ACTIVITY_BY_ID[activityId] : null;
  const lvl = def?.levels[level];
  const selected = custom || !!def;
  const valid =
    selected && minutes != null && minutes >= 1 && minutes <= 600 && (!custom || (kcal != null && kcal >= 0 && kcal <= 5000));

  const preview = !ctx || !minutes
    ? { gross: 0, net: 0 }
    : custom
      ? customKcal(kcal ?? 0, minutes, ctx.plan.bmr)
      : lvl
        ? sportKcal(lvl.met, ctx.weightKg, minutes, ctx.plan.bmr)
        : { gross: 0, net: 0 };
  const share = ctx?.settings.creditShare ?? 0.5;
  const credit = sportCredit(preview.net, share);
  const adaptive = !!ctx?.plan.adaptive;

  const currentInput = () =>
    custom ? { activityId: CUSTOM_ACTIVITY, minutes: minutes ?? 0, level, name: name.trim() || undefined, kcal: kcal ?? 0 } : { activityId: def!.id, minutes: minutes ?? 0, level };

  const save = async () => {
    if (!valid) return;
    setBusy(true);
    const input = { date, ...currentInput() };
    if (id) {
      await updateActivity(id, input);
      toast('Training gespeichert');
    } else {
      const log = await addActivity(input);
      toast(`${activityName(input)} eingetragen`, { label: 'Rückgängig', onClick: () => deleteActivity(log.id) });
    }
    back();
  };

  const addFromTemplate = async (t: WorkoutTemplate) => {
    const log = await addActivity({ date, activityId: t.activityId, minutes: t.minutes, level: t.level, name: t.name, kcal: t.kcal });
    toast(`${templateLabel(t)} eingetragen`, { label: 'Rückgängig', onClick: () => deleteActivity(log.id) });
    back();
  };

  const remove = async () => {
    if (!id) return;
    const removed = await deleteActivity(id);
    if (removed) toast('Training gelöscht', { label: 'Rückgängig', onClick: () => restoreActivity(removed) });
    back();
  };

  const saveTemplate = async () => {
    if (!valid) return;
    const r = await saveWorkoutTemplate(currentInput());
    toast(r === 'saved' ? 'Als Vorlage gespeichert' : 'Diese Vorlage gibt es schon');
  };

  if (id && existing === null) {
    return (
      <Page title="Training" back noTabbar>
        <p className="muted">Dieses Training gibt es nicht mehr.</p>
      </Page>
    );
  }

  return (
    <Page title={id ? 'Training bearbeiten' : 'Sport eintragen'} back noTabbar>
      <div className="stack">
        <p className="muted secondary num sport__date">{fmtDate(date)}</p>

        {!id && templates && templates.length > 0 && (
          <section className="stack stack--tight" aria-labelledby="tpl-title">
            <h2 className="section-title" id="tpl-title">
              Vorlagen
            </h2>
            <div className="chip-row chip-row--wrap">
              {templates.map((t) => (
                <Chip key={t.id} icon={ACTIVITY_ICONS[t.activityId]} onClick={() => addFromTemplate(t)}>
                  {templateLabel(t)}
                </Chip>
              ))}
            </div>
            <p className="muted small">Ein Tipp trägt die Vorlage direkt ein.</p>
          </section>
        )}

        <section className="stack stack--tight" aria-labelledby="act-title">
          <h2 className="section-title" id="act-title">
            Aktivität
          </h2>
          <div className="quick-grid sport-grid">
            {ACTIVITIES.map((a) => {
              const I = ACTIVITY_ICONS[a.id];
              const active = a.id === activityId;
              return (
                <button
                  key={a.id}
                  type="button"
                  className={`quick-item ${active ? 'quick-item--active' : ''}`}
                  aria-pressed={active}
                  onClick={() => setActivityId(a.id)}
                  style={{ '--qi-bg': 'var(--sport-circle)', '--qi-fg': 'var(--sport)' } as CSSProperties}
                >
                  <span className="quick-item__icon">
                    <I size={26} weight="fill" />
                  </span>
                  <span className="quick-item__label">{a.name}</span>
                </button>
              );
            })}
            <button
              type="button"
              className={`quick-item ${custom ? 'quick-item--active' : ''}`}
              aria-pressed={custom}
              onClick={() => setActivityId(CUSTOM_ACTIVITY)}
              style={{ '--qi-bg': 'var(--accent-soft)', '--qi-fg': 'var(--accent-ink)' } as CSSProperties}
            >
              <span className="quick-item__icon">
                <ACTIVITY_ICONS.eigenes size={26} weight="fill" />
              </span>
              <span className="quick-item__label">{CUSTOM_ACTIVITY_NAME}</span>
            </button>
          </div>
        </section>

        {custom && (
          <>
            <Card className="stack">
              <TextField label="Name (optional)" value={name} onChange={setName} placeholder="z. B. Spinning, Klettern" maxLength={60} />
              <NumberField label="Dauer" unit="min" digits={0} integer value={minutes} onChange={setMinutes} min={1} max={600} />
              <div className="chip-row chip-row--wrap" role="group" aria-label="Dauer wählen">
                {MINUTE_CHIPS.map((m) => (
                  <Chip key={m} selected={minutes === m} onClick={() => setMinutes(m)}>
                    {m} min
                  </Chip>
                ))}
              </div>
              <NumberField
                label="Aktive Kalorien"
                unit="kcal"
                digits={0}
                integer
                value={kcal}
                onChange={setKcal}
                min={0}
                max={5000}
                hint="So, wie deine Fitnessuhr oder das Trainingsgerät sie anzeigt – ohne Ruheumsatz."
              />
            </Card>
          </>
        )}

        {def && lvl && (
          <>
            <Card className="stack">
              <div className="field">
                <span className="field__label">Intensität</span>
                <Segmented label="Intensität" value={level} onChange={setLevel} options={INTENSITIES} />
                <span className="field__hint">
                  {lvl.label} · MET {fmtMet(lvl.met)} (Compendium {lvl.code})
                </span>
              </div>
              <p className="muted small">Bei Training mit Pausen und Erklärungen eher eine Stufe niedriger wählen.</p>
              <NumberField label="Dauer" unit="min" digits={0} integer value={minutes} onChange={setMinutes} min={1} max={600} />
              <div className="chip-row chip-row--wrap" role="group" aria-label="Dauer wählen">
                {MINUTE_CHIPS.map((m) => (
                  <Chip key={m} selected={minutes === m} onClick={() => setMinutes(m)}>
                    {m} min
                  </Chip>
                ))}
              </div>
            </Card>

          </>
        )}

        {selected && (
          <>
            <Card className="stack" aria-live="polite">
              <dl className="kv">
                <div>
                  <dt>Verbrauch beim Training</dt>
                  <dd className="num">{fmtInt(preview.gross)} kcal</dd>
                </div>
                <div>
                  <dt>{custom ? 'davon aktiv (deine Angabe)' : 'davon über dem Ruheumsatz'}</dt>
                  <dd className="num">{fmtInt(preview.net)} kcal</dd>
                </div>
                <div className="kv__total">
                  <dt>{adaptive ? 'Gutschrift heute' : `Gutschrift (${fmtInt(share * 100)} %)`}</dt>
                  <dd className="num sport-credit">
                    +<AnimatedNumber value={Math.round(credit)} /> kcal
                  </dd>
                </div>
              </dl>
              <p className="muted small">
                {adaptive
                  ? 'Im lernenden Modus ist dein übliches Training schon im Verbrauch enthalten. Es zählt der Unterschied zu deinem Durchschnitt der letzten 4 Wochen.'
                  : 'Nur ein Teil der Sportkalorien kommt aufs Tagesziel, weil Schätzungen oft zu hoch liegen und der Körper einen Teil ausgleicht. Den Anteil stellst du unter Mehr → Sport-Gutschrift ein.'}
              </p>
            </Card>

            <Button variant="plain" icon={Bookmark} onClick={saveTemplate} disabled={!valid} className="sport__tpl">
              Als Vorlage speichern
            </Button>
          </>
        )}
      </div>

      {selected && (
        <div className="page-footer">
          <div className="btn-row">
            {id && (
              <Button variant="danger" icon={Trash} onClick={remove} className="btn--shrink">
                Löschen
              </Button>
            )}
            <Button onClick={save} disabled={!valid || busy || !ctx}>
              {id ? 'Speichern' : 'Eintragen'}
            </Button>
          </div>
        </div>
      )}
    </Page>
  );
}
