import { CircleDot } from 'lucide-react';

interface BrandProps { onHome?: () => void }

export function Brand({ onHome }: BrandProps) {
  return (
    <a className="brand" href="#live" aria-label="Idea Map home" onClick={(event) => {
      if (!onHome) return;
      event.preventDefault();
      onHome();
    }}>
      <CircleDot className="brand-mark" aria-hidden="true" />
      <span>IDEA <b>MAP</b></span>
    </a>
  );
}
