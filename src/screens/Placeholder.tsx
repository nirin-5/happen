import { Page } from '../components/Page';
import { EmptyState } from '../components/ui';
import { Sparkle } from '../components/icons';

export function Placeholder({ title }: { title: string }) {
  return (
    <Page title={title}>
      <EmptyState icon={Sparkle} text="Dieser Bereich kommt in einer der nächsten Phasen." />
    </Page>
  );
}
