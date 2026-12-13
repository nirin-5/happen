// Liste eigener (und per Barcode gespeicherter) Lebensmittel.
import { Link, useLocation } from 'wouter';
import { Page } from '../components/Page';
import { Button, EmptyState } from '../components/ui';
import { CaretRight, Carrot, Plus } from '../components/icons';
import { useCustomFoods } from '../db/foods';
import { fmtInt } from '../lib/format';

export function CustomFoods() {
  const foods = useCustomFoods();
  const [, navigate] = useLocation();
  return (
    <Page
      title="Eigene Lebensmittel"
      back="/mehr"
      actions={
        <button type="button" className="icon-btn icon-btn--accent" aria-label="Neues Lebensmittel" onClick={() => navigate('/lebensmittel/neu')}>
          <Plus size={24} weight="bold" />
        </button>
      }
    >
      {foods && foods.length === 0 && (
        <EmptyState
          icon={Carrot}
          circleVar="--meal-lunch"
          iconVar="--meal-lunch-icon"
          text="Leg Lebensmittel an, die du oft isst und die es im BLS nicht gibt, z. B. dein Lieblingsbrot."
          action={
            <Button variant="secondary" icon={Plus} onClick={() => navigate('/lebensmittel/neu')}>
              Lebensmittel anlegen
            </Button>
          }
        />
      )}
      {foods && foods.length > 0 && (
        <div className="list-group__items">
          {foods.map((f) => (
            <Link key={f.id} href={`/lebensmittel/${encodeURIComponent(f.id)}`} className="list-row">
              <span className="list-row__main">
                <span className="list-row__title">{f.name}</span>
                <span className="list-row__sub">
                  {[f.brand, f.source === 'off' ? 'Open Food Facts' : null].filter(Boolean).join(' · ') || 'Eigenes Lebensmittel'}
                </span>
              </span>
              <span className="list-row__value num">{fmtInt(f.per100g.kcal)} kcal</span>
              <CaretRight size={16} className="list-row__chevron" aria-hidden />
            </Link>
          ))}
        </div>
      )}
    </Page>
  );
}
