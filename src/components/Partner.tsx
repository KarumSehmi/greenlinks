import { partner, storeLink } from '../lib/partner.ts';
import { IconApple, IconPlay } from './Icons.tsx';

export function Wordmark() {
  return (
    <span className="yoi-word">
      You<b>On</b>It
    </span>
  );
}

export function StoreButtons() {
  return (
    <div className="stores">
      <a className="store" href={partner.appStore} target="_blank" rel="noopener" aria-label="Download YouOnIt on the App Store">
        <IconApple size={20} />
        <span>
          <small>Download on the</small>App Store
        </span>
      </a>
      <a className="store" href={partner.googlePlay} target="_blank" rel="noopener" aria-label="Get YouOnIt on Google Play">
        <IconPlay size={18} />
        <span>
          <small>Get it on</small>Google Play
        </span>
      </a>
    </div>
  );
}

/** Slim "in partnership with" line for the header area and footer. */
export function PartnerLine() {
  return (
    <a className="partner-line" aria-label="In partnership with YouOnIt. Get the app" href={storeLink()} target="_blank" rel="noopener">
      <span>In partnership with</span>
      <img src={partner.logo} alt="" width={22} height={22} />
      <Wordmark />
    </a>
  );
}

/** Full promo card with logo and store buttons. */
export function PartnerCard() {
  return (
    <aside className="partner-card">
      <img className="pc-logo" src={partner.logo} alt="YouOnIt" width={72} height={72} />
      <div className="pc-body">
        <p className="pc-eyebrow">In partnership with</p>
        <h3>
          <Wordmark />
        </h3>
        <p className="pc-pitch">
          <strong>{partner.tagline}</strong> {partner.pitch}
        </p>
        <StoreButtons />
      </div>
    </aside>
  );
}
