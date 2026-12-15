import { partner } from '../lib/partner.ts';

export function PartnerBadge({ variant = 'footer' }: { variant?: 'footer' | 'card' }) {
  const hasLinks = partner.appStore || partner.googlePlay;
  const logo = partner.logo ? <img src={partner.logo} alt={partner.name} className="partner-logo" /> : <span className="partner-word">{partner.name}</span>;
  return (
    <div className={`partner partner--${variant}`}>
      <span className="partner-label">In partnership with</span>
      {partner.website ? (
        <a href={partner.website} target="_blank" rel="noopener" className="partner-brand">
          {logo}
        </a>
      ) : (
        <span className="partner-brand">{logo}</span>
      )}
      {hasLinks && (
        <div className="store-links">
          {variant === 'card' && <span className="partner-tagline">{partner.tagline}</span>}
          {partner.appStore && (
            <a className="store-btn" href={partner.appStore} target="_blank" rel="noopener">
               App Store
            </a>
          )}
          {partner.googlePlay && (
            <a className="store-btn" href={partner.googlePlay} target="_blank" rel="noopener">
              ▶ Google Play
            </a>
          )}
        </div>
      )}
    </div>
  );
}
