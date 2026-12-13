// Rezepte (9.6): Kartenliste mit Name, kcal und Protein pro Portion, Tag-Chips; Suche und Tag-Filter oben.
import { useMemo, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Page } from '../../components/Page';
import { Button, Chip, EmptyState } from '../../components/ui';
import { BookOpenText, Clock, MagnifyingGlass, Plus, Robot, XCircle } from '../../components/icons';
import { useSettings } from '../../db/settings';
import { useOnline } from '../../app/useOnline';
import { FEATURES } from '../../app/features';
import { allTags, useRecipes } from '../../db/recipes';
import { missingText } from '../../lib/calc/recipe';
import { fmtInt } from '../../lib/format';
import { normalize } from '../../lib/search';

export function RecipesScreen() {
  const recipes = useRecipes();
  const [, navigate] = useLocation();
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const tags = useMemo(() => (recipes ? allTags(recipes) : []), [recipes]);
  const online = useOnline();
  const { geminiKey } = useSettings();
  const showIdea = FEATURES.gemini && !!geminiKey && online;

  const list = useMemo(() => {
    if (!recipes) return undefined;
    const q = normalize(query.trim());
    return recipes.filter(
      ({ recipe }) =>
        (!tag || recipe.tags.includes(tag)) &&
        (!q || normalize(recipe.name).includes(q) || recipe.ingredients.some((i) => normalize(i.name).includes(q))),
    );
  }, [recipes, query, tag]);

  return (
    <Page
      title="Rezepte"
      actions={
        <>
          {showIdea && (
            <button type="button" className="icon-btn icon-btn--accent" aria-label="Neues Rezept vorschlagen (Gemini)" onClick={() => navigate('/rezept-idee')}>
              <Robot size={24} weight="bold" />
            </button>
          )}
          <button type="button" className="icon-btn icon-btn--accent" aria-label="Neues Rezept" onClick={() => navigate('/rezepte/neu')}>
            <Plus size={24} weight="bold" />
          </button>
        </>
      }
    >
      {recipes && recipes.length === 0 ? (
        <EmptyState
          icon={BookOpenText}
          circleVar="--meal-dinner"
          iconVar="--meal-dinner-icon"
          title="Noch keine Rezepte"
          text="Leg dein erstes Rezept an. Die Nährwerte pro Portion rechnet Happen aus den Zutaten."
          action={
            <Button variant="secondary" icon={Plus} onClick={() => navigate('/rezepte/neu')}>
              Rezept anlegen
            </Button>
          }
        />
      ) : (
        <div className="stack">
          <div className="search search--static" role="search">
            <MagnifyingGlass size={20} className="search__icon" aria-hidden />
            <input
              className="search__input"
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              placeholder="Rezepte oder Zutaten suchen"
              aria-label="Rezepte suchen"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button type="button" className="search__clear" aria-label="Suche leeren" onClick={() => setQuery('')}>
                <XCircle size={20} weight="fill" />
              </button>
            )}
          </div>
          {tags.length > 0 && (
            <div className="chip-row" role="group" aria-label="Nach Tag filtern">
              <Chip selected={tag === null} onClick={() => setTag(null)}>
                Alle
              </Chip>
              {tags.map((t) => (
                <Chip key={t} selected={tag === t} onClick={() => setTag(tag === t ? null : t)}>
                  {t}
                </Chip>
              ))}
            </div>
          )}
          {list && list.length === 0 && <p className="muted center">Kein Rezept passt zu deiner Suche.</p>}
          <ul className="recipe-list">
            {list?.map(({ recipe, nutrition }) => {
              const missing = missingText(nutrition.missing.length);
              return (
                <li key={recipe.id}>
                  <Link href={`/rezepte/${recipe.id}`} className={`card recipe-card ${recipe.image ? 'recipe-card--img' : ''}`}>
                    {recipe.image && <img className="recipe-card__img" src={recipe.image} alt="" loading="lazy" decoding="async" />}
                    <span className="recipe-card__name">{recipe.name}</span>
                    <span className="recipe-card__facts num">
                      <strong>{fmtInt(nutrition.perServing.kcal)} kcal</strong> · {fmtInt(nutrition.perServing.protein)} g Protein pro Portion
                      {recipe.prepMinutes ? (
                        <span className="recipe-card__time">
                          <Clock size={14} weight="fill" aria-hidden /> {fmtInt(recipe.prepMinutes)} min
                        </span>
                      ) : null}
                    </span>
                    {missing && <span className="recipe-card__missing">{missing}</span>}
                    {recipe.tags.length > 0 && (
                      <span className="tag-row">
                        {recipe.tags.map((t) => (
                          <span key={t} className="tag">
                            {t}
                          </span>
                        ))}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Page>
  );
}
