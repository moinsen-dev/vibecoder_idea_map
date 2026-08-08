interface BrandProps { onHome?: () => void }

export function Brand({ onHome }: BrandProps) {
  return (
    <a className="brand" href="#live" aria-label="Idea Map home" onClick={(event) => {
      if (!onHome) return;
      event.preventDefault();
      onHome();
    }}>
      <span className="brand-mark" aria-hidden="true"><i /></span>
      <span>IDEA <b>MAP</b></span>
    </a>
  );
}
