import { Route, Router, Switch } from 'wouter';
import { useHashLocation } from 'wouter/use-hash-location';
import { TabBar } from './components/TabBar';
import { BottomSheet } from './components/BottomSheet';
import { UiProvider, useUi } from './app/UiContext';
import { UpdatePrompt } from './app/UpdatePrompt';
import { useKeyboardInset } from './hooks/useKeyboardInset';
import { TodayPreview } from './screens/TodayPreview';
import { Placeholder } from './screens/Placeholder';

function Shell() {
  const { quickMenuOpen, setQuickMenuOpen } = useUi();
  useKeyboardInset();
  return (
    <div className="app">
      <UpdatePrompt />
      <Switch>
        <Route path="/" component={TodayPreview} />
        <Route path="/rezepte">{() => <Placeholder title="Rezepte" />}</Route>
        <Route path="/fortschritt">{() => <Placeholder title="Fortschritt" />}</Route>
        <Route path="/mehr">{() => <Placeholder title="Mehr" />}</Route>
        <Route>{() => <Placeholder title="Nicht gefunden" />}</Route>
      </Switch>
      <TabBar onPlus={() => setQuickMenuOpen(true)} plusOpen={quickMenuOpen} />
      <BottomSheet open={quickMenuOpen} onClose={() => setQuickMenuOpen(false)} title="Eintragen">
        <p className="muted">Schnellmenü: Lebensmittel · Scannen · Quick-Add · Sport · Gewicht</p>
      </BottomSheet>
    </div>
  );
}

export function App() {
  return (
    <Router hook={useHashLocation}>
      <UiProvider>
        <Shell />
      </UiProvider>
    </Router>
  );
}
