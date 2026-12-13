import { useLocation } from 'wouter';
import { Page } from '../components/Page';
import { ProfileForm } from './ProfileForm';
import { useProfile, useWeightOn } from '../db/profile';
import { todayISO } from '../lib/date';
import { useUi } from '../app/UiContext';
import { ResetSection } from './settings/ResetSection';

export function ProfileSettings() {
  const profile = useProfile();
  const weight = useWeightOn(todayISO());
  const [, navigate] = useLocation();
  const { toast } = useUi();
  return (
    <Page title="Profil & Ziele" back="/mehr">
      {profile !== undefined && weight !== undefined && (
        <div className="stack stack--loose">
          <ProfileForm
            profile={profile}
            currentWeight={weight}
            advanced
            submitLabel="Speichern"
            onSaved={() => {
              toast('Profil gespeichert');
              navigate('/mehr');
            }}
          />
          {profile && <ResetSection />}
        </div>
      )}
    </Page>
  );
}
