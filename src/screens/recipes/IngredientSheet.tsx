// Zutat wählen: Lebensmittel suchen, Menge + Einheit; Gramm über Portionen oder die Einheitentabelle.
import { useEffect, useMemo, useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { Button } from '../../components/ui';
import { NumberField } from '../../components/fields';
import { CaretLeft, MagnifyingGlass, Trash, XCircle } from '../../components/icons';
import { getFood, useFoodSearchIndex } from '../../db/foods';
import type { Food, RecipeIngredient } from '../../db/types';
import { UNITS, type Unit } from '../../data/units';
import { gramsFor, type GramBasis } from '../../lib/units';
import { scaleNutrients } from '../../lib/calc/nutrients';
import { fmtDec1, fmtInt } from '../../lib/format';
import type { SearchDoc } from '../../lib/search';
import { sourceLabel } from '../add/QuantitySheet';

const BASIS_TEXT: Record<GramBasis, string> = {
  exact: '',
  food: 'laut Portion des Lebensmittels',
  table: 'laut Einheitentabelle',
  estimate: 'Schätzwert',
};

export function IngredientSheet({
  open,
  initial,
  onClose,
  onSave,
  onRemove,
  startInPick,
}: {
  open: boolean;
  initial?: RecipeIngredient;
  /** Zutat ohne Lebensmittel: gleich mit der Suche (Name als Suchbegriff) beginnen */
  startInPick?: boolean;
  onClose: () => void;
  onSave: (ing: RecipeIngredient) => void;
  onRemove?: () => void;
}) {
  const [stage, setStage] = useState<'pick' | 'amount'>('pick');
  const [query, setQuery] = useState('');
  const [food, setFood] = useState<Food | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState<number | null>(100);
  const [unit, setUnit] = useState<Unit>('g');
  const [manual, setManual] = useState(false);
  const [manualGrams, setManualGrams] = useState<number | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const index = useFoodSearchIndex();

  useEffect(() => {
    if (!open) return;
    setQuery(initial && !initial.foodId ? initial.name : '');
    setName(initial?.name ?? '');
    setAmount(initial?.amount ?? 100);
    setUnit((initial?.unit as Unit) ?? 'g');
    setManual(false);
    setManualGrams(initial && initial.grams > 0 ? initial.grams : null);
    setFood(null);
    if (initial?.foodId) {
      setStage('amount');
      getFood(initial.foodId).then((f) => {
        if (!f) return setStage('pick');
        setFood(f);
        // eigene Grammzahl beibehalten, wenn sie von der Umrechnung abweicht
        const auto = gramsFor(initial.amount, initial.unit as Unit, f);
        setManual(!auto || Math.abs(auto.grams - initial.grams) > 0.05);
      });
    } else {
      setStage(initial && !startInPick ? 'amount' : 'pick');
    }
  }, [open, initial, startInPick]);

  const results = useMemo<SearchDoc[]>(() => (index && query.trim() ? index.search(query, { limit: 30 }) : []), [index, query]);

  const auto = amount != null ? gramsFor(amount, unit, food ?? { name, liquid: false, servings: [] }) : null;
  const grams = unit === 'g' ? (amount ?? 0) : manual || !auto ? (manualGrams ?? 0) : auto.grams;
  const kcal = food && grams > 0 ? scaleNutrients(food.per100g, grams).kcal : null;
  const valid = amount != null && amount > 0 && (food ? grams > 0 : name.trim().length > 0);

  const pick = async (doc: SearchDoc) => {
    const f = await getFood(doc.id);
    if (!f) return;
    setFood(f);
    setName(f.name);
    if (!initial) {
      setUnit(f.liquid ? 'ml' : 'g');
      setAmount(100);
    }
    setManual(false);
    setStage('amount');
    window.setTimeout(() => amountRef.current?.focus(), 50);
  };

  const save = () => {
    if (!valid) return;
    onSave({ foodId: food?.id, name: (food?.name ?? name).trim(), amount: amount!, unit, grams: Math.round(grams * 10) / 10 });
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={stage === 'pick' ? 'Zutat suchen' : 'Menge'}
      size="full"
      initialFocus={stage === 'pick' ? searchRef : amountRef}
      footer={
        stage === 'amount' ? (
          <div className="btn-row">
            {onRemove && (
              <Button variant="danger" icon={Trash} className="btn--shrink" onClick={onRemove}>
                Entfernen
              </Button>
            )}
            <Button onClick={save} disabled={!valid}>
              Übernehmen
            </Button>
          </div>
        ) : undefined
      }
    >
      {stage === 'pick' ? (
        <div className="stack">
          <div className="search search--static" role="search">
            <MagnifyingGlass size={20} className="search__icon" aria-hidden />
            <input
              ref={searchRef}
              className="search__input"
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Lebensmittel suchen"
              aria-label="Lebensmittel für die Zutat suchen"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button type="button" className="search__clear" aria-label="Suche leeren" onClick={() => setQuery('')}>
                <XCircle size={20} weight="fill" />
              </button>
            )}
          </div>
          {results.length > 0 && (
            <ul className="result-list" aria-label="Suchergebnisse">
              {results.map((d) => (
                <li key={d.id}>
                  <button type="button" className="result" onClick={() => pick(d)}>
                    <span className="result__main">
                      <span className="result__name">{d.name}</span>
                      <span className="result__sub">{sourceLabel({ source: d.source as Food['source'], brand: d.brand })}</span>
                    </span>
                    <span className="result__kcal num">
                      {fmtInt(d.kcal)}
                      <span className="result__unit">kcal/100 {d.liquid ? 'ml' : 'g'}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {query.trim() && (
            <Button
              variant="plain"
              onClick={() => {
                setFood(null);
                setName(query.trim());
                setStage('amount');
              }}
            >
              „{query.trim()}“ ohne Nährwerte übernehmen
            </Button>
          )}
          {!query.trim() && <p className="muted secondary">Tipp: Kurze Begriffe finden mehr, z. B. „Mehl“ statt „Weizenmehl Type 405“.</p>}
        </div>
      ) : (
        <div className="stack">
          <div className="ingredient-head">
            <div className="ingredient-head__text">
              <span className="ingredient-head__name">{food?.name ?? name}</span>
              <span className="muted small">
                {food ? `${sourceLabel(food)} · ${fmtInt(food.per100g.kcal)} kcal pro 100 ${food.liquid ? 'ml' : 'g'}` : 'ohne Nährwerte – zählt nicht mit'}
              </span>
            </div>
            <button type="button" className="text-btn" onClick={() => setStage('pick')}>
              <CaretLeft size={16} weight="bold" aria-hidden />
              Ändern
            </button>
          </div>

          <div className="ingredient-amount">
            <NumberField inputRef={amountRef} label="Menge" value={amount} onChange={setAmount} digits={2} min={0} max={10000} />
            <div className="field">
              <label className="field__label" htmlFor="ing-unit">
                Einheit
              </label>
              <select id="ing-unit" className="input" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
                {UNITS.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {food && unit !== 'g' && auto && !manual && (
            <div className="ingredient-grams">
              <p className="num">
                = <strong>{fmtDec1(auto.grams)} g</strong> {BASIS_TEXT[auto.basis] && <span className="muted">· {BASIS_TEXT[auto.basis]}</span>}
              </p>
              {auto.note && <p className="muted small">{auto.note}</p>}
              <button
                type="button"
                className="text-btn"
                onClick={() => {
                  setManualGrams(Math.round(auto.grams * 10) / 10);
                  setManual(true);
                }}
              >
                Gramm selbst eingeben
              </button>
            </div>
          )}
          {food && unit !== 'g' && (manual || !auto) && (
            <NumberField
              label={`Gewicht für ${amount != null ? fmtDec1(amount) : ''} ${unit}`}
              unit="g"
              value={manualGrams}
              onChange={setManualGrams}
              min={0}
              max={20000}
              hint={!auto ? `Für „${unit}“ gibt es bei diesem Lebensmittel keinen geprüften Wert. Wie viel wiegt die Menge?` : undefined}
            />
          )}

          {kcal != null && (
            <p className="ingredient-kcal num">
              {fmtInt(kcal)} <span className="muted">kcal</span>
            </p>
          )}
        </div>
      )}
    </BottomSheet>
  );
}
