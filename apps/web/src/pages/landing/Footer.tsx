import { BRAND, INDUSTRIES, MODULE_MAP, type ModuleKey } from '@oboo/shared';
import { Link } from 'react-router';
import { Logo } from '../../components/Logo';
import { COMING, READY } from './AppsSection';

/** Apps with their own part of the page. The others are in the full list. */
const SECTION: Partial<Record<ModuleKey, string>> = {
  crm: '#crm',
  sales: '#sale',
  inventory: '#inventory',
  accounting: '#accounting',
};

/** Only links that lead somewhere. Add contact, legal and social links when those pages and accounts exist. */
export function Footer({
  signup,
  onAllApps,
  onBusiness,
}: {
  /** The sign-up page, with the kind of business that was picked here. */
  signup: string;
  onAllApps: () => void;
  onBusiness: (industry: string) => void;
}) {
  return (
    <footer className="lp-footer">
      <div className="lp-wrap">
        <div className="lp-footer-about">
          <Logo tone="onBrand" />
          <p>
            {BRAND.name} keeps your customers, sales, stock, purchases and accounts together, so a small team
            can run the whole business.
          </p>
          <Link className="lp-btn lp-btn-light" to={signup}>
            Create a workspace
          </Link>
        </div>
        <nav aria-label="Apps ready now">
          <h3>Ready now</h3>
          <ul>
            {READY.map((key) => (
              <li key={key}>
                <a href={SECTION[key] ?? '#all-apps'} onClick={SECTION[key] ? undefined : onAllApps}>
                  {MODULE_MAP[key].name}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          <h3>Coming next</h3>
          <ul>
            {COMING.map((key) => (
              <li key={key}>{MODULE_MAP[key].name}</li>
            ))}
          </ul>
        </div>
        <nav aria-label="Your kind of business">
          <h3>Your business</h3>
          <ul>
            {INDUSTRIES.map(({ key, name }) => (
              <li key={key}>
                <a href="#setup" onClick={() => onBusiness(key)}>
                  {name}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="More">
          <h3>Get started</h3>
          <ul>
            <li>
              <Link to={signup}>Sign up</Link>
            </li>
            <li>
              <Link to="/login">Sign in</Link>
            </li>
            <li>
              <a href="#sale">Watch a sale</a>
            </li>
            <li>
              <a href="#setup">How setup works</a>
            </li>
            <li>
              <a href="#data">Your data</a>
            </li>
          </ul>
        </nav>
        <p className="lp-footer-end">
          <span>
            © {new Date().getFullYear()} {BRAND.name}
          </span>
          <span>Version 0.1</span>
          <span>The people and shops on this page are made up.</span>
        </p>
      </div>
    </footer>
  );
}
