import '@fontsource/kalam/latin-700.css';
import { BRAND } from '@oboo/shared';
import { useEffect, useRef, type ReactNode, type Ref } from 'react';
import { Link } from 'react-router';
import { Logo } from '../../components/Logo';
import '../../components/icon-motion.css';
import './start.css';

/** What you fill in on one side, and the street with your shop on the other. On a phone the street is on top. */
export function StartLayout({
  page,
  title,
  guest,
  corner,
  street,
  streetRef,
  over,
  children,
}: {
  /** Also the key: a new page slides in, starts at its top and takes the focus. */
  page: string;
  title: string;
  /** Guests can go back to the homepage by the logo. */
  guest: boolean;
  corner?: ReactNode;
  street: ReactNode;
  streetRef?: Ref<HTMLElement>;
  /** An app is held over the street. */
  over?: boolean;
  children: ReactNode;
}) {
  const main = useRef<HTMLElement>(null);
  const shown = useRef(page);

  useEffect(() => {
    document.title = `${title} · ${BRAND.name}`;
    return () => {
      document.title = BRAND.name;
    };
  }, [title]);

  useEffect(() => {
    if (shown.current === page) return;
    shown.current = page;
    scrollTo({ top: 0, behavior: 'instant' });
    main.current!.focus({ preventScroll: true });
  }, [page]);

  return (
    <div className="start" data-page={page}>
      <div className="st-left">
        <header>
          {guest ? (
            <Link to="/" className="st-home">
              <Logo />
            </Link>
          ) : (
            <Logo />
          )}
          {corner}
        </header>
        <main key={page} ref={main} tabIndex={-1}>
          {children}
        </main>
      </div>
      <aside ref={streetRef} className="st-right" data-over={over || undefined}>
        {street}
      </aside>
    </div>
  );
}
