// Mehr → Design: zwischen den Designs wählen. Jede Karte zeigt eine kleine Vorschau im jeweiligen Design.
import { Page } from '../../components/Page';
import { IconCircle } from '../../components/ui';
import { CheckCircle, Plus, SunHorizon } from '../../components/icons';
import { saveTheme, useStoredTheme } from '../../db/theme';
import { applyTheme } from '../../app/theme';
import { THEMES, type ThemeDef, type ThemeId } from '../../lib/themes';

export function DesignScreen() {
  const current = useStoredTheme();
  const choose = (id: ThemeId) => {
    applyTheme(id);
    void saveTheme(id);
  };
  return (
    <Page title="Design" back="/mehr">
      <fieldset className="theme-grid">
        <legend className="visually-hidden">Design wählen</legend>
        {THEMES.map((t) => (
          <ThemeOption key={t.id} theme={t} checked={current === t.id} onChoose={() => choose(t.id)} />
        ))}
      </fieldset>
      <p className="muted secondary theme-note">Hell oder dunkel richtet sich nach der Einstellung deines Geräts. Die Wahl gilt sofort und kommt mit ins Backup.</p>
    </Page>
  );
}

function ThemeOption({ theme, checked, onChoose }: { theme: ThemeDef; checked: boolean; onChoose: () => void }) {
  const descId = `theme-${theme.id}-desc`;
  return (
    <label className={`theme-option ${checked ? 'theme-option--checked' : ''}`}>
      <input type="radio" name="theme" className="visually-hidden" checked={checked} onChange={onChoose} aria-describedby={descId} />
      <ThemePreview id={theme.id} />
      <span className="theme-option__name">
        {theme.name}
        {checked && <CheckCircle size={20} weight="fill" className="theme-option__check" aria-hidden />}
      </span>
      <span id={descId} className="theme-option__desc">
        {theme.description}
      </span>
    </label>
  );
}

/** Ausschnitt von „Heute“ im gewählten Design – nur Dekoration, Werte sind Beispiele */
function ThemePreview({ id }: { id: ThemeId }) {
  const size = 58;
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className="theme-preview" data-theme={id} aria-hidden>
      <span className="theme-preview__title">Heute</span>
      <span className="card hero theme-preview__hero">
        <span className="ring theme-preview__ring">
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            <circle className="ring__track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" />
            <circle
              className="ring__bar"
              cx={size / 2}
              cy={size / 2}
              r={r}
              strokeWidth={stroke}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${c * 0.62} ${c}`}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          </svg>
        </span>
        <span className="theme-preview__stats">
          <span className="theme-preview__num">1.579</span>
          <span className="theme-preview__unit">kcal übrig</span>
        </span>
      </span>
      <span className="card theme-preview__meal">
        <IconCircle icon={SunHorizon} circleVar="--meal-breakfast" iconVar="--meal-breakfast-icon" size={26} />
        <span className="theme-preview__meal-name">Frühstück</span>
        <Plus size={16} weight="bold" className="theme-preview__plus" />
      </span>
      <span className="btn btn--primary theme-preview__btn">Eintragen</span>
    </span>
  );
}
