import { ArrowLeft, KeyRound, LockKeyhole } from 'lucide-react';
import type { AccountSession, Idea } from '../types';
import { TrustWorkspace } from './TrustWorkspace';

interface TrustCenterProps {
  session: AccountSession;
  ideas: Idea[];
  onBack: () => void;
  onTrustChanged: () => void;
}

export function TrustCenter({ session, ideas, onBack, onTrustChanged }: TrustCenterProps) {
  return (
    <section className="trust-center-page" aria-labelledby="trust-center-heading">
      <header>
        <button type="button" onClick={onBack}><ArrowLeft aria-hidden="true" />Zurück zum Profil</button>
        <span><LockKeyhole aria-hidden="true" />Privater Arbeitsbereich</span>
        <h1 id="trust-center-heading">Projekt-Vertrauen</h1>
        <p>Claims, Nachweise und Organisationen sind bewusst vom persönlichen Profil und vom lokalen Portfolio-Review getrennt.</p>
      </header>
      <div className="trust-center-surface">
        <div className="trust-center-intro"><KeyRound aria-hidden="true" /><span><b>Kontrolle ist nicht dasselbe wie ein bestätigtes Konto.</b> Eine bestätigte E-Mail erzeugt niemals automatisch einen Creator-Badge.</span></div>
        <TrustWorkspace session={session} ideas={ideas} onTrustChanged={onTrustChanged} />
      </div>
    </section>
  );
}
