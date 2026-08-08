import { BarChart3, Compass, Radio } from 'lucide-react';
import { Brand } from './Brand';
import type { AppView } from '../types';

interface HeaderProps {
  active: AppView;
  onNavigate: (target: AppView) => void;
}

const navItems: Array<{ id: AppView; label: string; Icon: typeof Radio }> = [
  { id: 'live', label: 'Live', Icon: Radio },
  { id: 'explore', label: 'Explore', Icon: Compass },
  { id: 'stats', label: 'Stats', Icon: BarChart3 },
];

export function Header({ active, onNavigate }: HeaderProps) {
  return (
    <>
      <header className="site-header">
        <Brand onHome={() => onNavigate('live')} />
        <nav className="desktop-nav" aria-label="Primary navigation">
          {navItems.map(({ id, label }) => (
            <button aria-pressed={active === id} className={active === id ? 'active' : ''} key={id} onClick={() => onNavigate(id)}>{label}</button>
          ))}
        </nav>
        <span className="live-status"><i aria-hidden="true" /> Live</span>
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
