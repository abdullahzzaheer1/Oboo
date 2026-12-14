import { MODULE_KEYS } from '@oboo/shared';
import { AppIconArt } from '../../components/AppIcon';

/** A stack of coins, for the payment step. There is no payment app. */
function PaymentArt() {
  return (
    <>
      <rect width="64" height="64" rx="15" fill="#b94305" />
      <ellipse cx="32" cy="44" rx="17" ry="8" fill="#ffd053" />
      <ellipse cx="32" cy="34" rx="17" ry="8" fill="#f5b301" />
      <ellipse cx="32" cy="24" rx="17" ry="8" fill="#fff1c9" />
    </>
  );
}

export function PaymentIcon() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden>
      <PaymentArt />
    </svg>
  );
}

/** Lets the drawings in ./art show the app icons with <use href="#icon-crm">, so each icon is drawn only once. */
export function PictureIcons() {
  return (
    <svg className="lp-picture-icons" aria-hidden>
      <defs>
        {MODULE_KEYS.map((key) => (
          <g key={key} id={`icon-${key}`}>
            <AppIconArt moduleKey={key} />
          </g>
        ))}
        <g id="icon-payment">
          <PaymentArt />
        </g>
      </defs>
    </svg>
  );
}
