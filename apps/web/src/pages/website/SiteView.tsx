/**
 * How a company website looks. The same blocks draw the public site and the canvas of the builder, so what
 * the owner sees while editing is what visitors get.
 */
import '@fontsource/kalam/latin-700.css';
import { SITE_THEMES, type HeroArt, type SiteBlock, type SiteTheme } from '@oboo/shared';
import { Package, Quote } from 'lucide-react';
import { useState, type CSSProperties, type FormEvent, type MouseEvent, type ReactNode } from 'react';
import { api, errorMessage } from '../../lib/api';
import { roundMoney } from '../../lib/format';
import './site.css';

export interface SiteProduct {
  id: string;
  name: string;
  price: string;
  uom?: string | null;
}

export interface SiteLook {
  name: string;
  theme: SiteTheme | string;
}

export interface MenuItem {
  title: string;
  slug: string;
  isHome: boolean;
}

/** Colours of a theme as CSS variables, for the box the site is drawn in. */
export function themeStyle(theme: string): CSSProperties {
  const t = SITE_THEMES[theme as SiteTheme] ?? SITE_THEMES.sunset;
  return {
    '--ws-deep': t.deep,
    '--ws-main': t.main,
    '--ws-soft': t.soft,
    '--ws-paper': t.paper,
  } as CSSProperties;
}

/** Where a block's link goes, as an address the browser understands. */
export function linkHref(link: string, address: string): string | undefined {
  if (!link) return undefined;
  if (link.startsWith('#') || /^(https?:|mailto:|tel:)/i.test(link)) return link;
  return link === 'home' ? `/site/${address}` : `/site/${address}/${link}`;
}

interface ViewProps {
  site: SiteLook;
  address: string;
  menu: MenuItem[];
  current: string;
  currency: string;
  products: SiteProduct[];
  /** In the builder, links stay put and the form does not send. */
  editing?: boolean;
  children: ReactNode;
}

/** The frame of the site: its name and menu on top, a small footer below. */
export function SiteFrame({
  site,
  address,
  menu,
  current,
  editing,
  children,
}: Omit<ViewProps, 'currency' | 'products'>) {
  const stay = (e: MouseEvent) => editing && e.preventDefault();
  return (
    <div className="ws-site" style={themeStyle(site.theme)}>
      <header className="ws-top">
        <a className="ws-name" href={`/site/${address}`} onClick={stay}>
          <span className="ws-dot" aria-hidden />
          {site.name}
        </a>
        <nav aria-label="Site menu">
          {menu.map((m) => (
            <a
              key={m.slug}
              href={m.isHome ? `/site/${address}` : `/site/${address}/${m.slug}`}
              aria-current={m.slug === current ? 'page' : undefined}
              onClick={stay}
            >
              {m.title}
            </a>
          ))}
        </nav>
      </header>
      <main>{children}</main>
      <footer className="ws-foot">
        <span>
          © {new Date().getFullYear()} {site.name}
        </span>
        <span>Made with Oboo</span>
      </footer>
    </div>
  );
}

/** One block of a page. */
export function SiteBlockView({
  block,
  address,
  currency,
  products,
  page,
  editing,
}: {
  block: SiteBlock;
  address: string;
  currency: string;
  products: SiteProduct[];
  page: string;
  editing?: boolean;
}) {
  const stay = (e: MouseEvent) => editing && e.preventDefault();
  switch (block.type) {
    case 'hero': {
      const href = linkHref(block.link, address);
      const outside = /^https?:/i.test(block.link);
      return (
        <section className="ws-hero" data-art={block.art}>
          <div className="ws-hero-text">
            <h1>{block.title}</h1>
            {block.text && <p>{block.text}</p>}
            {block.button && (
              <a
                className="ws-button"
                href={href ?? '#'}
                onClick={stay}
                {...(outside ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              >
                {block.button}
              </a>
            )}
          </div>
          {block.art !== 'none' && <HeroPicture art={block.art} />}
        </section>
      );
    }
    case 'text':
      return (
        <section className="ws-text">
          {block.heading && <h2>{block.heading}</h2>}
          {block.body.split(/\n{2,}/).map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        </section>
      );
    case 'features':
      return (
        <section className="ws-features">
          {block.heading && <h2>{block.heading}</h2>}
          <ul>
            {block.items.map((item, i) => (
              <li key={i}>
                <span className="ws-num" aria-hidden>
                  {i + 1}
                </span>
                <h3>{item.title}</h3>
                {item.text && <p>{item.text}</p>}
              </li>
            ))}
          </ul>
        </section>
      );
    case 'products': {
      const shown = products.slice(0, block.count);
      return (
        <section className="ws-products">
          {block.heading && <h2>{block.heading}</h2>}
          {shown.length ? (
            <ul>
              {shown.map((p) => (
                <li key={p.id}>
                  <span className="ws-product-art" aria-hidden>
                    <Package />
                  </span>
                  <h3>{p.name}</h3>
                  <p>
                    {roundMoney(p.price, currency)}
                    {p.uom && !/^units?$/i.test(p.uom) ? ` / ${p.uom}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ws-empty">
              {editing ? 'Products you add in the Products app show here.' : 'New products are coming soon.'}
            </p>
          )}
        </section>
      );
    }
    case 'image':
      return (
        <figure className="ws-image">
          <img src={block.url} alt={block.alt} loading="lazy" referrerPolicy="no-referrer" />
          {block.caption && <figcaption>{block.caption}</figcaption>}
        </figure>
      );
    case 'quote':
      return (
        <figure className="ws-quote">
          <Quote aria-hidden />
          <blockquote>{block.quote}</blockquote>
          {block.author && <figcaption>{block.author}</figcaption>}
        </figure>
      );
    case 'contact':
      return <ContactForm block={block} address={address} page={page} editing={editing} />;
  }
}

/** A whole page: the frame with its blocks. */
export function SitePage(props: Omit<ViewProps, 'children'> & { blocks: SiteBlock[] }) {
  const { blocks, ...frame } = props;
  return (
    <SiteFrame {...frame}>
      {blocks.map((b) => (
        <SiteBlockView
          key={b.id}
          block={b}
          address={props.address}
          currency={props.currency}
          products={props.products}
          page={props.current}
          editing={props.editing}
        />
      ))}
    </SiteFrame>
  );
}

function ContactForm({
  block,
  address,
  page,
  editing,
}: {
  block: Extract<SiteBlock, { type: 'contact' }>;
  address: string;
  page: string;
  editing?: boolean;
}) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (editing) return;
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setState('sending');
    setError('');
    try {
      await api.post(`/public/sites/${address}/contact`, { ...data, phone: data.phone || undefined, page });
      setState('sent');
    } catch (err) {
      setError(errorMessage(err));
      setState('idle');
    }
  };
  return (
    <section className="ws-contact" id="contact">
      <div>
        {block.heading && <h2>{block.heading}</h2>}
        {block.text && <p>{block.text}</p>}
      </div>
      {state === 'sent' ? (
        <p className="ws-thanks" role="status">
          Thank you! Your message is with us, and we will answer soon.
        </p>
      ) : (
        <form onSubmit={submit}>
          <label>
            Your name
            <input name="name" required maxLength={80} autoComplete="name" disabled={editing} />
          </label>
          <label>
            Email
            <input
              name="email"
              type="email"
              required
              maxLength={160}
              autoComplete="email"
              disabled={editing}
            />
          </label>
          <label>
            Phone <small>(if you like)</small>
            <input name="phone" type="tel" maxLength={30} autoComplete="tel" disabled={editing} />
          </label>
          <label className="ws-wide">
            Message
            <textarea name="message" required maxLength={2000} rows={4} disabled={editing} />
          </label>
          {/* People never see this field. Robots fill it, and the server drops what they send. */}
          <input className="ws-trap" name="extra" tabIndex={-1} autoComplete="off" aria-hidden />
          {error && (
            <p className="ws-error ws-wide" role="alert">
              {error}
            </p>
          )}
          <button className="ws-button ws-wide" disabled={editing || state === 'sending'}>
            {state === 'sending' ? 'Sending…' : block.button || 'Send'}
          </button>
        </form>
      )}
    </section>
  );
}

/** Drawn pictures for the top banner, in the colours of the theme. Original artwork. */
function HeroPicture({ art }: { art: HeroArt }) {
  return (
    <svg className="ws-art" viewBox="0 0 320 240" aria-hidden>
      <ellipse cx="160" cy="214" rx="150" ry="16" className="ws-c-soft" />
      {art === 'shop' && (
        <>
          <rect x="52" y="78" width="216" height="134" rx="6" className="ws-c-paper" />
          <path d="M40 56h240l-10 40H50z" className="ws-c-deep" />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <path
              key={i}
              d={`M${50 + i * 37} 96a18.5 18.5 0 0 0 37 0z`}
              className={i % 2 ? 'ws-c-paper' : 'ws-c-main'}
            />
          ))}
          <rect x="72" y="126" width="88" height="62" rx="4" className="ws-c-soft" />
          <path d="M84 140h64" stroke="var(--ws-deep)" strokeWidth="4" strokeLinecap="round" />
          <path d="M98 140l-10 34h22zM132 140l-10 34h22z" className="ws-c-main ws-sway" />
          <rect x="182" y="120" width="62" height="92" rx="4" className="ws-c-deep" />
          <circle cx="232" cy="168" r="4" className="ws-c-paper" />
          <rect x="128" y="30" width="64" height="24" rx="12" className="ws-c-main" />
          <path d="M145 42h30" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
        </>
      )}
      {art === 'factory' && (
        <>
          <path d="M36 212V120l56-34v34l56-34v34l56-34v126z" className="ws-c-main" />
          <rect x="216" y="64" width="34" height="148" className="ws-c-deep" />
          <rect x="204" y="120" width="80" height="92" className="ws-c-deep" />
          {[0, 1, 2].map((i) => (
            <rect key={i} x={56 + i * 50} y="150" width="28" height="22" rx="3" className="ws-c-paper" />
          ))}
          <circle cx="242" cy="44" r="14" className="ws-c-soft ws-puff" />
          <circle cx="264" cy="26" r="10" className="ws-c-soft ws-puff ws-late" />
          <rect x="222" y="160" width="44" height="52" rx="3" className="ws-c-paper" />
          <rect x="250" y="186" width="30" height="26" rx="3" className="ws-c-soft" />
        </>
      )}
      {art === 'kitchen' && (
        <>
          <rect x="40" y="150" width="240" height="18" rx="9" className="ws-c-deep" />
          <path d="M80 104h110v34a26 26 0 0 1-26 26h-58a26 26 0 0 1-26-26z" className="ws-c-main" />
          <rect x="70" y="96" width="130" height="14" rx="7" className="ws-c-deep" />
          <path d="M60 116h20M190 116h20" stroke="var(--ws-deep)" strokeWidth="8" strokeLinecap="round" />
          <path
            d="M110 84c-8-12 8-18 0-32M136 84c-8-12 8-18 0-32M162 84c-8-12 8-18 0-32"
            fill="none"
            stroke="var(--ws-main)"
            strokeWidth="5"
            strokeLinecap="round"
            className="ws-steam"
          />
          <ellipse cx="240" cy="146" rx="34" ry="8" className="ws-c-paper" />
          <path d="M218 120h44l-6 24h-32z" className="ws-c-soft" />
        </>
      )}
      {art === 'office' && (
        <>
          <rect x="40" y="38" width="110" height="78" rx="6" className="ws-c-paper" />
          <path
            d="M58 98V78M80 98V62M102 98V70M124 98V52"
            stroke="var(--ws-main)"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <rect x="30" y="150" width="260" height="14" rx="7" className="ws-c-deep" />
          <path d="M60 164h12v48H60zM248 164h12v48h-12z" className="ws-c-deep" />
          <rect x="150" y="100" width="96" height="50" rx="5" className="ws-c-main" />
          <path d="M140 150h116" stroke="var(--ws-deep)" strokeWidth="6" strokeLinecap="round" />
          <rect x="198" y="40" width="34" height="34" rx="17" className="ws-c-soft" />
          <path d="M84 150v-20a14 14 0 0 1 28 0v20z" className="ws-c-main" />
          <path d="M98 116c-14-10-8-28 0-30 8 2 14 20 0 30z" className="ws-c-deep ws-sway" />
        </>
      )}
    </svg>
  );
}
