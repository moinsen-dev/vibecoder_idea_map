import { BarChart3, CircleUserRound, Compass, FolderSearch, Globe2, Lightbulb, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Brand } from './Brand';
import type { AccountState, AppView } from '../types';

interface HeaderProps {
  active: AppView;
  onNavigate: (target: AppView) => void;
  account: AccountState;
  onAccount: () => void;
}

const navItems: Array<{ id: AppView; label: string; Icon: typeof Search }> = [
  { id: 'find', label: 'Find', Icon: Search },
  { id: 'live', label: 'Globe', Icon: Globe2 },
  { id: 'explore', label: 'Explore', Icon: Compass },
  { id: 'stats', label: 'Stats', Icon: BarChart3 },
  { id: 'mine', label: 'My ideas', Icon: Lightbulb },
  { id: 'portfolio', label: 'Portfolio', Icon: FolderSearch },
];

function memberLabel(email: string): string {
  const localPart = email.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || 'Member';
  return localPart.replace(/(^|\s)([a-z])/g, (_match, lead: string, letter: string) => `${lead}${letter.toUpperCase()}`);
}

export function Header({ active, onNavigate, account, onAccount }: HeaderProps) {
  const member = account.kind === 'member' ? account.session : null;
  const suspended = member?.account.status === 'suspended';
  return (
    <>
      <header className="site-header">
        <Brand onHome={() => onNavigate('find')} />
        <nav className="desktop-nav" aria-label="Primary navigation">
          {navItems.map(({ id, label }) => (
            <button aria-pressed={active === id} className={active === id ? 'active' : ''} key={id} onClick={() => onNavigate(id)}>{label}</button>
          ))}
        </nav>
        <div className="header-actions">
          {active === 'live' ? <span className="live-status"><i aria-hidden="true" /> Live</span> : null}
          <button className={`account-button ${member?.canPublish ? 'verified' : suspended ? 'paused' : ''}`} type="button" onClick={onAccount}>
            {member?.canPublish ? <ShieldCheck aria-hidden="true" /> : suspended ? <ShieldAlert aria-hidden="true" /> : <CircleUserRound aria-hidden="true" />}
            <span className="account-button-copy">
              <b>Profile</b>
              <em>{member ? memberLabel(member.actor.email) : account.kind === 'loading' ? 'Loading' : 'Sign in'}</em>
            </span>
          </button>
        </div>
      </header>
      <nav className="mobile-nav" aria-label="Primary navigation">
        {navItems.map(({ id, label, Icon }) => (
          <button aria-pressed={active === id} className={active === id ? 'active' : ''} key={id} onClick={() => onNavigate(id)}>
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}
