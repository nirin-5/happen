// Vorschläge je Mahlzeit (6.1–6.3): Restbudget, Top 5 aus Rezepten, Vorlagen, Häufigem und Proteinquellen,
// „Kombi bauen“ aus bekannten Lebensmitteln. Ein Tipp trägt den Vorschlag ein (mit „Rückgängig“).
import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Page } from '../../components/Page';
import { Banner, Button, Card, EmptyState } from '../../components/ui';
import { Bookmark, CookingPot, Egg, Info, Prohibit, Robot, Shuffle, Sparkle, Star, type Icon } from '../../components/icons';
import { useDayContext } from '../../db/plan';
import { addSuggestion, useSuggestions } from '../../db/suggest';
import { deleteEntries } from '../../db/diary';
import { useUi } from '../../app/UiContext';
import { useOnline } from '../../app/useOnline';
import { FEATURES } from '../../app/features';
import { useSettings } from '../../db/settings';
import { dayPath } from '../../app/routes';
import { buildCombo, type Suggestion, type SuggestionKind } from '../../lib/calc/suggest';
import { relativeDayLabel, type ISODate } from '../../lib/date';
import { fmtInt } from '../../lib/format';
import { MEAL_BY_ID, type MealId } from '../../lib/meals';

const KIND: Record<SuggestionKind, { label: string; icon: Icon }> = {
  recipe: { label: 'Rezept', icon: CookingPot },
  template: { label: 'Vorlage', icon: Bookmark },
  frequent: { label: 'Häufig', icon: Star },
  protein: { label: 'Proteinquelle', icon: Egg },
  combo: { label: 'Kombi', icon: Sparkle },
  light: { label: 'Leicht', icon: Egg },
};

export function SuggestScreen({ date, meal }: { date: ISODate; meal: MealId }) {
  const [, navigate] = useLocation();
  const { toast, setPendingFly } = useUi();
  const ctx = useDayContext(date);
  const plan = ctx
    ? {
        target: ctx.plan.target,
        proteinGoal: ctx.plan.macros.protein,
        slotShare: ctx.settings.mealSplit[meal] / (Object.values(ctx.settings.mealSplit).reduce((a, b) => a + b, 0) || 100),
      }
    : null;
  const data = useSuggestions(date, meal, plan);
  const [variant, setVariant] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const m = MEAL_BY_ID[meal];
  const online = useOnline();
  const { geminiKey } = useSettings();
  const hasGemini = !!geminiKey;

  const combo = data && variant != null ? buildCombo(data.comboFoods, data.budget, data.exclusions, variant) : null;

  const take = async (s: Suggestion) => {
    if (busy) return;
    setBusy(true);
    try {
      const added = await addSuggestion(s.entries, date, meal);
      toast(`${s.label} eingetragen`, { label: 'Rückgängig', onClick: () => deleteEntries(added.map((e) => e.id)) });
      setPendingFly({ date, meal, kcal: added.reduce((a, e) => a + e.nutrients.kcal, 0) });
      navigate(dayPath(date), { replace: true });
    } finally {
      setBusy(false);
    }
  };

  const row = (s: Suggestion) => {
    const k = KIND[s.kind];
    const I = k.icon;
    return (
      <li key={s.key}>
        <button type="button" className="result suggestion" onClick={() => take(s)} disabled={busy}>
          <span className="result__icon" aria-hidden>
            <I size={22} weight="fill" />
          </span>
          <span className="result__main">
            <span className="result__name">{s.label}</span>
            <span className="result__sub num">
              {k.label} · {s.amount}
            </span>
          </span>
          <span className="result__kcal num">
            {fmtInt(s.kcal)}
            <span className="result__unit">kcal · {fmtInt(s.protein)} g P</span>
          </span>
        </button>
      </li>
    );
  };

  return (
    <Page title="Vorschläge" back={dayPath(date)} noTabbar className="suggest">
      <div className="stack">
        <Card className="suggest__budget">
          <span className="suggest__meal">
            {m.label} · {relativeDayLabel(date)}
          </span>
          {data && (
            <span className="suggest__rest num">
              {data.budget.over ? (
                'Budget aufgebraucht'
              ) : (
                <>
                  noch <strong>{fmtInt(data.budget.kcal)} kcal</strong> · {fmtInt(data.budget.protein)} g Protein
                </>
              )}
            </span>
          )}
        </Card>

        {data?.budget.over ? (
          <>
            <Banner tone="info" icon={Info}>
              {data.dayOver
                ? 'Dein Tagesziel ist erreicht – heute braucht es keine weitere Mahlzeit.'
                : `Für ${m.label === 'Snacks' ? 'die Snacks' : `das ${m.label}`} ist das Budget aufgebraucht.`}{' '}
              {data.light.length > 0 ? 'Falls du doch noch Hunger hast: leichte, proteinreiche Optionen.' : ''}
            </Banner>
            {data.light.length > 0 && (
              <ul className="result-list" aria-label="Leichte Optionen">
                {data.light.map(row)}
              </ul>
            )}
          </>
        ) : (
          data && (
            <>
              {data.suggestions.length > 0 ? (
                <section>
                  <h2 className="list-heading">Passt zu deinem Rest</h2>
                  <ul className="result-list" aria-label="Vorschläge">
                    {data.suggestions.map(row)}
                  </ul>
                  <p className="muted small suggest__hint">Ein Tipp trägt den Vorschlag ein – mit „Rückgängig“, falls es doch nicht passt.</p>
                </section>
              ) : (
                <EmptyState
                  icon={Sparkle}
                  text="Noch keine passenden Vorschläge. Je mehr du einträgst und je mehr Rezepte und Vorlagen du anlegst, desto besser werden sie."
                />
              )}

              <section className="stack suggest__combo">
                <h2 className="list-heading">Kombi aus bekannten Lebensmitteln</h2>
                {variant == null ? (
                  <Button variant="secondary" icon={Sparkle} onClick={() => setVariant(0)}>
                    Kombi bauen
                  </Button>
                ) : combo ? (
                  <>
                    <ul className="result-list" aria-label="Kombi">
                      {row(combo)}
                    </ul>
                    <Button variant="plain" icon={Shuffle} onClick={() => setVariant(variant + 1)}>
                      Andere Kombi
                    </Button>
                  </>
                ) : (
                  <p className="muted secondary">
                    Dafür kennt Happen noch zu wenige Lebensmittel – es braucht mindestens eine Proteinquelle und eine Beilage
                    oder Gemüse aus deinem Verlauf.
                  </p>
                )}
              </section>

              {FEATURES.gemini && hasGemini && online && (
                <section className="stack">
                  <h2 className="list-heading">Etwas ganz Neues</h2>
                  <Button variant="secondary" icon={Robot} onClick={() => navigate(`/rezept-idee/${date}/${meal}`)}>
                    Neues Rezept vorschlagen
                  </Button>
                </section>
              )}
            </>
          )
        )}

        <p className="muted small center">
          <Link href="/mehr/ausschluss" className="link link--icon">
            <Prohibit size={14} weight="bold" aria-hidden /> Ausschlussliste
            {data && data.exclusions.length > 0 ? ` (${data.exclusions.length})` : ''}
          </Link>
        </p>
      </div>
    </Page>
  );
}
