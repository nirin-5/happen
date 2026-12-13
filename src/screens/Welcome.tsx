// Erster Start: kurze Begrüßung und Profil anlegen.
import { Redirect, useLocation } from 'wouter';
import { ProfileForm } from './ProfileForm';
import { useProfile } from '../db/profile';

export function Welcome() {
  const [, navigate] = useLocation();
  const profile = useProfile();
  if (profile) return <Redirect to="/" replace />;
  return (
    <main className="page page--no-tabbar welcome">
      <div className="welcome__hero">
        <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width={72} height={72} className="welcome__icon" />
        <h1 className="page__title">Willkommen bei Happen</h1>
        <p className="muted">
          Ein paar Angaben, dann rechnet Happen dein Tagesziel aus. Alles bleibt auf deinem Gerät.
        </p>
      </div>
      {profile === null && <ProfileForm profile={null} submitLabel="Los geht’s" onSaved={() => navigate('/', { replace: true })} />}
    </main>
  );
}
