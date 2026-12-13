// Trainingsvorlagen verwalten: Liste (Mehr → Vorlagen und Sport-Gutschrift) und Bearbeiten.
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Page } from '../../components/Page';
import { Button, Card, Segmented } from '../../components/ui';
import { NumberField, TextField } from '../../components/fields';
import { CaretRight, Trash } from '../../components/icons';
import { ACTIVITY_BY_ID, CUSTOM_ACTIVITY, INTENSITIES, INTENSITY_LABEL, activityName } from '../../data/activities';
import { deleteWorkoutTemplate, restoreWorkoutTemplate, updateWorkoutTemplate, useWorkoutTemplate } from '../../db/sport';
import type { Intensity, WorkoutTemplate } from '../../db/types';
import { fmtInt, fmtMet } from '../../lib/format';
import { useUi } from '../../app/UiContext';
import { ACTIVITY_ICONS } from './activityIcons';
import { DurationField } from './DurationField';

const ROW_ICON = { ['--row-icon-bg' as string]: 'var(--sport-circle)', ['--row-icon-fg' as string]: 'var(--sport)' };

export function workoutTemplateSub(t: WorkoutTemplate): string {
  return t.activityId === CUSTOM_ACTIVITY
    ? `${fmtInt(t.minutes)} min, ${fmtInt(t.kcal ?? 0)} kcal aktiv`
    : `${fmtInt(t.minutes)} min, ${INTENSITY_LABEL[t.level]}`;
}

/** Zeilen für eine `list-group__items`-Liste; jede führt zum Bearbeiten */
export function WorkoutTemplateRows({ templates }: { templates: WorkoutTemplate[] }) {
  return (
    <>
      {templates.map((t) => {
        const I = ACTIVITY_ICONS[t.activityId];
        return (
          <Link key={t.id} href={`/mehr/vorlagen/sport/${t.id}`} className="list-row list-row--icon">
            <span className="list-row__icon" style={ROW_ICON}>
              {I && <I size={18} weight="fill" />}
            </span>
            <span className="list-row__main">
              <span className="list-row__title">{activityName(t)}</span>
              <span className="list-row__sub num">{workoutTemplateSub(t)}</span>
            </span>
            <CaretRight size={16} className="list-row__chevron" aria-hidden />
          </Link>
        );
      })}
    </>
  );
}

export function WorkoutTemplateEditScreen({ id }: { id: string }) {
  const template = useWorkoutTemplate(id);
  const [, navigate] = useLocation();
  const { toast } = useUi();
  const [minutes, setMinutes] = useState<number | null>(null);
  const [level, setLevel] = useState<Intensity>('medium');
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (template && !loaded) {
      setMinutes(template.minutes);
      setLevel(template.level);
      setName(template.name ?? '');
      setKcal(template.kcal ?? null);
      setLoaded(true);
    }
  }, [template, loaded]);

  if (template === null) {
    return (
      <Page title="Trainingsvorlage" back="/mehr/vorlagen">
        <p className="muted">Diese Vorlage gibt es nicht mehr.</p>
      </Page>
    );
  }

  const custom = template?.activityId === CUSTOM_ACTIVITY;
  const def = template && !custom ? ACTIVITY_BY_ID[template.activityId] : undefined;
  const lvl = def?.levels[level];
  const Icon = template ? ACTIVITY_ICONS[template.activityId] : undefined;
  const valid = minutes != null && minutes >= 1 && minutes <= 600 && (!custom || (kcal != null && kcal >= 0 && kcal <= 5000));

  const save = async () => {
    if (!template || !valid) return;
    await updateWorkoutTemplate({
      ...template,
      minutes: minutes!,
      level,
      ...(custom ? { name: name.trim() || undefined, kcal: kcal! } : {}),
    });
    toast('Vorlage gespeichert');
    navigate('/mehr/vorlagen', { replace: true });
  };

  const remove = async () => {
    const removed = await deleteWorkoutTemplate(id);
    navigate('/mehr/vorlagen', { replace: true });
    if (removed) toast(`Vorlage „${activityName(removed)}“ gelöscht`, { label: 'Rückgängig', onClick: () => restoreWorkoutTemplate(removed) });
  };

  return (
    <Page title="Trainingsvorlage" back="/mehr/vorlagen">
      {template && loaded && (
        <div className="stack">
          <Card className="stack">
            <div className="tpl-head">
              <span className="list-row__icon" style={ROW_ICON}>
                {Icon && <Icon size={18} weight="fill" />}
              </span>
              <span className="tpl-head__title">{activityName(template)}</span>
            </div>
            {custom && <TextField label="Name (optional)" value={name} onChange={setName} placeholder="z. B. Spinning, Klettern" maxLength={60} />}
            {def && lvl && (
              <div className="field">
                <span className="field__label">Intensität</span>
                <Segmented label="Intensität" value={level} onChange={setLevel} options={INTENSITIES} />
                <span className="field__hint">
                  {lvl.label} · MET {fmtMet(lvl.met)} (Compendium {lvl.code})
                </span>
              </div>
            )}
            <DurationField minutes={minutes} onChange={setMinutes} />
            {custom && (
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
            )}
          </Card>
          <p className="muted small">Bereits eingetragene Trainings bleiben, wie sie sind.</p>
          <Button block onClick={save} disabled={!valid}>
            Speichern
          </Button>
          <Button block variant="danger" icon={Trash} onClick={remove}>
            Vorlage löschen
          </Button>
        </div>
      )}
    </Page>
  );
}
