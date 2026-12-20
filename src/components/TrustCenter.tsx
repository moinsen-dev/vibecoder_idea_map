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
        <button type="button" onClick={onBack}><ArrowLeft aria-hidden="true" />Back to profile</button>
        <span><LockKeyhole aria-hidden="true" />Privater Arbeitsbereich</span>
        <h1 id="trust-center-heading">Projekt-Vertrauen</h1>
        <p>Claims, evidence and organizations are deliberately kept apart from the personal profile and the local portfolio review.</p>
      </header>
      <div className="trust-center-surface">
        <div className="trust-center-intro"><KeyRound aria-hidden="true" /><span><b>Control is not the same as a confirmed account.</b> A confirmed email never creates a creator badge automatically.</span></div>
        <TrustWorkspace session={session} ideas={ideas} onTrustChanged={onTrustChanged} />
      </div>
    </section>
  );
}
