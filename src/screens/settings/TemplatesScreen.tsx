// Vorlagen verwalten (E8): Mahlzeiten (umbenennen, Mahlzeit ändern, Teile entfernen, löschen) und Trainings.
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Page } from '../../components/Page';
import { Button, Card, EmptyState, ListGroup, Segmented } from '../../components/ui';
import { TextField } from '../../components/fields';
import { Bookmark, CaretRight, Trash } from '../../components/icons';
import { deleteTemplate, restoreTemplate, saveTemplate, templateKcal, useTemplate, useTemplates } from '../../db/templates';
import type { MealTemplate, TemplateItem } from '../../db/types';
import { useUi } from '../../app/UiContext';
import { fmtCount, fmtInt, fmtKcal } from '../../lib/format';
import { MEAL_BY_ID, MEAL_OPTIONS, type MealId } from '../../lib/meals';
import { entryAmountText } from '../today/EntryRow';
import { useWorkoutTemplates } from '../../db/sport';
import { WorkoutTemplateRows } from '../sport/WorkoutTemplates';

export function TemplatesScreen() {
  const templates = useTemplates();
  const workouts = useWorkoutTemplates();
  if (!templates || !workouts) return <Page title="Vorlagen" back="/mehr">{null}</Page>;
  return (
    <Page title="Vorlagen" back="/mehr">
      {templates.length === 0 && workouts.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          text="Noch keine Vorlagen. Öffne auf der Heute-Seite eine Mahlzeit und tippe auf „Als Vorlage speichern“ – oder beim Eintragen eines Trainings. Danach trägst du sie mit einem Tipp ein."
        />
      ) : (
        <div className="stack">
          <ListGroup
            title="Mahlzeiten"
            footer={templates.length === 0 ? 'Öffne auf der Heute-Seite eine Mahlzeit und tippe auf „Als Vorlage speichern“.' : undefined}
          >
            {templates.map((t) => (
              <Link key={t.id} href={`/mehr/vorlagen/${t.id}`} className="list-row">
                <span className="list-row__main">
                  <span className="list-row__title">{t.name}</span>
                  <span className="list-row__sub">
                    {t.meal ? `${MEAL_BY_ID[t.meal].label} · ` : ''}
                    {fmtCount(t.items.length, 'Teil', 'Teile')}
                  </span>
                </span>
                <span className="list-row__value num">{fmtInt(templateKcal(t))} kcal</span>
                <CaretRight size={16} className="list-row__chevron" aria-hidden />
              </Link>
            ))}
            {templates.length === 0 && <EmptyRow text="Noch keine Mahlzeit-Vorlagen" />}
          </ListGroup>
          <ListGroup
            title="Sport"
            footer={
              workouts.length === 0
                ? 'Beim Eintragen eines Trainings tippst du auf „Als Vorlage speichern“.'
                : 'Ein Tipp auf eine Vorlage im Sport-Bildschirm trägt sie direkt ein.'
            }
          >
            <WorkoutTemplateRows templates={workouts} />
            {workouts.length === 0 && <EmptyRow text="Noch keine Trainingsvorlagen" />}
          </ListGroup>
        </div>
      )}
    </Page>
  );
}

function EmptyRow({ text }: { text: string }) {
  return (
    <div className="list-row">
      <span className="list-row__main">
        <span className="list-row__title muted">{text}</span>
      </span>
    </div>
  );
}

export function TemplateEditScreen({ id }: { id: string }) {
  const template = useTemplate(id);
  const [, navigate] = useLocation();
  const { toast } = useUi();
  const [name, setName] = useState('');
  const [meal, setMeal] = useState<MealId>('breakfast');
  const [items, setItems] = useState<TemplateItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (template && !loaded) {
      setName(template.name);
      setMeal(template.meal ?? 'breakfast');
      setItems(template.items);
      setLoaded(true);
    }
  }, [template, loaded]);

  if (template === null) {
    return (
      <Page title="Vorlage" back="/mehr/vorlagen">
        <p className="muted">Diese Vorlage gibt es nicht mehr.</p>
      </Page>
    );
  }

  const valid = name.trim().length > 0 && items.length > 0;
  const preview: MealTemplate = { id, name, meal, items, updatedAt: 0 };

  const save = async () => {
    if (!valid) return;
    await saveTemplate({ id, name: name.trim(), meal, items });
    toast('Vorlage gespeichert');
    navigate('/mehr/vorlagen', { replace: true });
  };

  const remove = async () => {
    const removed = await deleteTemplate(id);
    navigate('/mehr/vorlagen', { replace: true });
    if (removed) toast(`Vorlage „${removed.name}“ gelöscht`, { label: 'Rückgängig', onClick: () => restoreTemplate(removed) });
  };

  return (
    <Page title="Vorlage bearbeiten" back="/mehr/vorlagen">
      {template && (
        <div className="stack">
          <Card className="stack">
            <TextField label="Name" value={name} onChange={setName} maxLength={40} />
            <div className="field">
              <span className="field__label">Passt zu</span>
              <Segmented label="Passt zu" value={meal} onChange={setMeal} options={MEAL_OPTIONS} />
            </div>
          </Card>

          <h2 className="section-title">Enthält · {fmtKcal(templateKcal(preview))}</h2>
          <div className="list-group__items">
            {items.map((it, i) => (
              <div key={`${it.refId ?? it.label}-${i}`} className="list-row">
                <span className="list-row__main">
                  <span className="list-row__title">{it.label}</span>
                  <span className="list-row__sub num">{it.type === 'quick' ? 'Quick-Add' : entryAmountText({ ...it, id: '', date: '', meal, createdAt: 0 })}</span>
                </span>
                <span className="list-row__value num">{fmtInt(it.nutrients.kcal)} kcal</span>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`„${it.label}“ aus der Vorlage entfernen`}
                  onClick={() => setItems(items.filter((_, j) => j !== i))}
                >
                  <Trash size={20} />
                </button>
              </div>
            ))}
          </div>
          {items.length === 0 && <p className="field__hint">Eine Vorlage braucht mindestens einen Teil. Lösch sie sonst lieber ganz.</p>}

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
