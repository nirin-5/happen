import { useEffect, useLayoutEffect } from 'react';
import { Route, Router, Switch, useLocation } from 'wouter';
import { useHashLocation } from 'wouter/use-hash-location';
import { TabBar } from './components/TabBar';
import { UiProvider, useUi } from './app/UiContext';
import { UpdatePrompt } from './app/UpdatePrompt';
import { QuickMenu } from './app/QuickMenu';
import { BlsLoader } from './app/BlsLoader';
import { useKeyboardInset } from './hooks/useKeyboardInset';
import { useThemeSync } from './app/theme';
import { Today } from './screens/Today';
import { Welcome } from './screens/Welcome';
import { AddFood } from './screens/add/AddFood';
import { FoodForm } from './screens/FoodForm';
import { More } from './screens/More';
import { ProfileSettings } from './screens/ProfileSettings';
import { CustomFoods } from './screens/CustomFoods';
import { BackupScreen } from './screens/settings/BackupScreen';
import { StorageScreen } from './screens/settings/StorageScreen';
import { SourcesScreen } from './screens/settings/SourcesScreen';
import { SportSettings } from './screens/settings/SportSettings';
import { SportScreen } from './screens/sport/SportScreen';
import { Progress } from './screens/progress/Progress';
import { BodyMeasureScreen } from './screens/progress/BodyMeasureScreen';
import { TrendSettings } from './screens/settings/TrendSettings';
import { TemplateEditScreen, TemplatesScreen } from './screens/settings/TemplatesScreen';
import { WorkoutTemplateEditScreen } from './screens/sport/WorkoutTemplates';
import { RecipesScreen } from './screens/recipes/RecipesScreen';
import { MacroSettings } from './screens/settings/MacroSettings';
import { MealSplitSettings } from './screens/settings/MealSplitSettings';
import { MicroSettings } from './screens/settings/MicroSettings';
import { AdaptiveSettings } from './screens/settings/AdaptiveSettings';
import { ExclusionsScreen } from './screens/settings/ExclusionsScreen';
import { SuggestScreen } from './screens/suggest/SuggestScreen';
import { RecipeIdeaScreen } from './screens/recipes/RecipeIdeaScreen';
import { WeekPlanScreen } from './screens/plan/WeekPlanScreen';
import { WeekPlanItemScreen } from './screens/plan/WeekPlanItemScreen';
import { GeminiSettings } from './screens/settings/GeminiSettings';
import { DesignScreen } from './screens/settings/DesignScreen';
import { RecipeDetail } from './screens/recipes/RecipeDetail';
import { RecipeEditor } from './screens/recipes/RecipeEditor';
import { requestPersistOnce } from './db/storage';
import { WeightEntryScreen } from './screens/WeightEntryScreen';
import { Placeholder } from './screens/Placeholder';
import { isMealId } from './lib/meals';
import { todayISO } from './lib/date';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Bildschirme ohne Tab-Leiste (Vollbild-Abläufe) */
const FULLSCREEN = [/^\/willkommen/, /^\/hinzufuegen\//, /^\/lebensmittel\//, /^\/scannen\//, /^\/schnell\//, /^\/gewicht\//, /^\/sport\//, /^\/koerpermasse\//, /^\/rezepte\/.+/, /^\/vorschlaege\//, /^\/rezept-idee/, /^\/wochenplan/];

/**
 * Neue Seite beginnt oben – vor dem ersten Zeichnen. Steht vor den Routen, damit das vor dem
 * Fokus eines Eingabefelds der neuen Seite passiert (sonst scrollt iOS sichtbar dorthin).
 */
function ScrollReset({ location }: { location: string }) {
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [location]);
  return null;
}

function Shell() {
  const { quickMenuOpen, setQuickMenuOpen } = useUi();
  const [location] = useLocation();
  useKeyboardInset();
  useThemeSync();
  const fullscreen = FULLSCREEN.some((r) => r.test(location));
  // beim ersten Start dauerhaften Speicher anfragen (2.7 D2)
  useEffect(() => {
    requestPersistOnce();
  }, []);
  return (
    <div className="app">
      <UpdatePrompt />
      <ScrollReset location={location} />
      <Switch>
        <Route path="/">{() => <Today />}</Route>
        <Route path="/tag/:date">{(p) => (ISO.test(p.date) ? <Today key={p.date} date={p.date} /> : <Today />)}</Route>
        <Route path="/willkommen" component={Welcome} />
        <Route path="/hinzufuegen/:date/:meal">
          {(p) => <AddFood key={`search-${p.date}-${p.meal}`} date={ISO.test(p.date) ? p.date : todayISO()} meal={isMealId(p.meal) ? p.meal : 'snack'} />}
        </Route>
        <Route path="/scannen/:date/:meal">
          {(p) => <AddFood key={`scan-${p.date}-${p.meal}`} start="scan" date={ISO.test(p.date) ? p.date : todayISO()} meal={isMealId(p.meal) ? p.meal : 'snack'} />}
        </Route>
        <Route path="/schnell/:date/:meal">
          {(p) => <AddFood key={`quick-${p.date}-${p.meal}`} start="quick" date={ISO.test(p.date) ? p.date : todayISO()} meal={isMealId(p.meal) ? p.meal : 'snack'} />}
        </Route>
        <Route path="/lebensmittel/neu/:name?">{(p) => <FoodForm prefillName={p.name ? decodeURIComponent(p.name) : ''} />}</Route>
        <Route path="/lebensmittel/barcode/:ean/:name?">
          {(p) => <FoodForm prefillEan={p.ean.replace(/\D/g, '')} prefillName={p.name ? decodeURIComponent(p.name) : ''} />}
        </Route>
        <Route path="/lebensmittel/:id">{(p) => <FoodForm key={p.id} id={decodeURIComponent(p.id)} />}</Route>
        <Route path="/sport/:date/:id">{(p) => <SportScreen key={p.id} date={ISO.test(p.date) ? p.date : todayISO()} id={p.id} />}</Route>
        <Route path="/sport/:date">{(p) => <SportScreen date={ISO.test(p.date) ? p.date : todayISO()} />}</Route>
        <Route path="/gewicht/:date">{(p) => <WeightEntryScreen date={ISO.test(p.date) ? p.date : todayISO()} />}</Route>
        <Route path="/vorschlaege/:date/:meal">
          {(p) => <SuggestScreen key={`${p.date}-${p.meal}`} date={ISO.test(p.date) ? p.date : todayISO()} meal={isMealId(p.meal) ? p.meal : 'snack'} />}
        </Route>
        <Route path="/rezept-idee/:date/:meal">
          {(p) => <RecipeIdeaScreen key={`${p.date}-${p.meal}`} date={ISO.test(p.date) ? p.date : todayISO()} meal={isMealId(p.meal) ? p.meal : 'snack'} />}
        </Route>
        <Route path="/rezept-idee">{() => <RecipeIdeaScreen key="plan" />}</Route>
        <Route path="/wochenplan" component={WeekPlanScreen} />
        <Route path="/wochenplan/:id">{(p) => <WeekPlanItemScreen key={p.id} id={p.id} />}</Route>
        <Route path="/wochenplan/:id/:date/:meal">
          {(p) => <WeekPlanItemScreen key={`${p.id}/${p.date}/${p.meal}`} id={p.id} date={p.date} meal={p.meal} />}
        </Route>
        <Route path="/rezepte" component={RecipesScreen} />
        <Route path="/rezepte/neu">{() => <RecipeEditor key="neu" />}</Route>
        <Route path="/rezepte/:id/bearbeiten">{(p) => <RecipeEditor key={`edit-${p.id}`} id={p.id} />}</Route>
        <Route path="/rezepte/:id">{(p) => <RecipeDetail key={p.id} id={p.id} />}</Route>
        <Route path="/fortschritt" component={Progress} />
        <Route path="/koerpermasse/:date">{(p) => <BodyMeasureScreen key={p.date} date={ISO.test(p.date) ? p.date : todayISO()} />}</Route>
        <Route path="/mehr" component={More} />
        <Route path="/mehr/profil" component={ProfileSettings} />
        <Route path="/mehr/lebensmittel" component={CustomFoods} />
        <Route path="/mehr/sport" component={SportSettings} />
        <Route path="/mehr/makros" component={MacroSettings} />
        <Route path="/mehr/mahlzeiten" component={MealSplitSettings} />
        <Route path="/mehr/mikros" component={MicroSettings} />
        <Route path="/mehr/verbrauch" component={AdaptiveSettings} />
        <Route path="/mehr/gemini" component={GeminiSettings} />
        <Route path="/mehr/ausschluss" component={ExclusionsScreen} />
        <Route path="/mehr/trend" component={TrendSettings} />
        <Route path="/mehr/vorlagen" component={TemplatesScreen} />
        <Route path="/mehr/vorlagen/sport/:id">{(p) => <WorkoutTemplateEditScreen key={p.id} id={p.id} />}</Route>
        <Route path="/mehr/vorlagen/:id">{(p) => <TemplateEditScreen key={p.id} id={p.id} />}</Route>
        <Route path="/mehr/backup" component={BackupScreen} />
        <Route path="/mehr/speicher" component={StorageScreen} />
        <Route path="/mehr/quellen" component={SourcesScreen} />
        <Route path="/mehr/design" component={DesignScreen} />
        <Route>{() => <Placeholder title="Nicht gefunden" />}</Route>
      </Switch>
      {!fullscreen && <TabBar onPlus={() => setQuickMenuOpen(true)} plusOpen={quickMenuOpen} />}
      <QuickMenu />
    </div>
  );
}

export function App() {
  return (
    <Router hook={useHashLocation}>
      <UiProvider>
        <BlsLoader>
          <Shell />
        </BlsLoader>
      </UiProvider>
    </Router>
  );
}
