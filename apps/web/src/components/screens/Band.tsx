import '@fontsource/kalam/latin-700.css';
import type { ModuleKey } from '@oboo/shared';
import type { CSSProperties, ReactNode } from 'react';
import { APP_TINT } from '../../lib/apps';
import { Underline, type BrushColor } from '../../pages/landing/Brush';
import { AppIcon } from '../AppIcon';
import '../icon-motion.css';
import { Scene } from './scenes';

const BRUSH: Partial<Record<ModuleKey, BrushColor>> = {
  crm: 'pink',
  inventory: 'teal',
  accounting: 'blue',
  contacts: 'blue',
};

/**
 * The top of each app: its own colour, its own drawing, one line of news and the main button. Lower on a page
 * that has its own title, it is a card with an h2 and without the app's icon.
 */
export function Band({
  app,
  title,
  news,
  actions,
  heading: Heading = 'h1',
  icon = true,
}: {
  app: ModuleKey;
  title: string;
  news: ReactNode;
  actions?: ReactNode;
  heading?: 'h1' | 'h2';
  icon?: boolean;
}) {
  return (
    <section
      className="sc-band icon-motion"
      data-app={app}
      data-actions={actions ? '' : undefined}
      data-bare={icon ? undefined : ''}
      style={{ '--tint': APP_TINT[app] } as CSSProperties}
    >
      {icon && <AppIcon moduleKey={app} size="lg" />}
      <div className="sc-band-text">
        <Heading>
          <Underline color={BRUSH[app] ?? 'orange'}>{title}</Underline>
        </Heading>
        <p>{news}</p>
        {actions && <div className="sc-actions">{actions}</div>}
      </div>
      <Scene app={app} />
    </section>
  );
}
