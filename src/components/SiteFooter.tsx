export type LegalPageId = 'impressum' | 'datenschutz' | 'nutzungsbedingungen';

interface SiteFooterProps {
  onLegalNavigate: (page: LegalPageId) => void;
}

const links: Array<{ id: LegalPageId; label: string }> = [
  { id: 'impressum', label: 'Impressum' },
  { id: 'datenschutz', label: 'Datenschutz' },
  { id: 'nutzungsbedingungen', label: 'Nutzungsbedingungen' },
];

export function SiteFooter({ onLegalNavigate }: SiteFooterProps) {
  return (
    <footer className="site-footer">
      <span>© 2026 Ulrich Diedrichsen · Idea Map is a free non-profit project.</span>
      <nav aria-label="Legal information">
        {links.map(({ id, label }) => (
          <a key={id} href={`/${id}`} onClick={(event) => {
            event.preventDefault();
            onLegalNavigate(id);
          }}>{label}</a>
        ))}
      </nav>
    </footer>
  );
}
