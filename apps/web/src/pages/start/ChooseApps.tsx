import { useDraggable } from '@dnd-kit/core';
import { CORE_MODULES, INDUSTRIES, MODULE_MAP, MODULES, type ModuleKey } from '@oboo/shared';
import { Check, Plus } from 'lucide-react';
import type { CSSProperties } from 'react';
import { AppIcon } from '../../components/AppIcon';
import { APP_TINT } from '../../lib/apps';
import { Swipe, Underline } from '../landing/Brush';
import { APP_LOOK, art, BUSINESS_ART } from './look';

const GROUPS = [
  { key: 'sell', title: 'Sell', color: 'yellow' },
  { key: 'make', title: 'Make, buy and store', color: 'mint' },
  { key: 'money', title: 'Customers and money', color: 'sky' },
  { key: 'team', title: 'Team and work', color: 'rose' },
] as const;

function AppButton({ app, on, onToggle }: { app: ModuleKey; on: boolean; onToggle: () => void }) {
  const { name, tagline, status } = MODULE_MAP[app];
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: app, disabled: on });
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...listeners}
      className="st-app icon-motion"
      data-app={app}
      data-dragging={isDragging || undefined}
      aria-pressed={on}
      onClick={onToggle}
      style={{ '--tint': APP_TINT[app] } as CSSProperties}
    >
      <AppIcon moduleKey={app} size="lg" />
      <span>
        <strong>{name}</strong>
        <small>
          {CORE_MODULES.includes(app)
            ? 'Always included'
            : status === 'planned'
              ? 'Coming next. We’ll keep its window.'
              : tagline}
        </small>
      </span>
      <i className="st-tick">{on ? <Check strokeWidth={3} /> : <Plus strokeWidth={2.5} />}</i>
    </button>
  );
}

/** Tap an app to add or remove it. With a mouse it can also be dragged into the building. */
export function ChooseApps({
  industry,
  apps,
  onIndustry,
  onToggle,
}: {
  industry: string;
  apps: ModuleKey[];
  onIndustry: (key: string) => void;
  onToggle: (app: ModuleKey) => void;
}) {
  return (
    <>
      <h1>
        Build your business, <Swipe color="yellow">app by app</Swipe>
      </h1>
      <p className="st-lead">
        Tap an app and it moves into your building. You can add or remove apps any day.
      </p>
      <h2>
        <Underline color="pink">What do you run?</Underline>
      </h2>
      <div className="st-business" role="group" aria-label="Type of business">
        {INDUSTRIES.map(({ key, name }) => (
          <button key={key} type="button" aria-pressed={key === industry} onClick={() => onIndustry(key)}>
            <img src={art(BUSINESS_ART[key])} alt="" />
            {name}
          </button>
        ))}
      </div>
      {GROUPS.map((group) => (
        <section key={group.key}>
          <h2>
            <Underline color={group.color}>{group.title}</Underline>
          </h2>
          <div className="st-apps">
            {MODULES.filter(({ key }) => APP_LOOK[key].group === group.key).map(({ key }) => (
              <AppButton key={key} app={key} on={apps.includes(key)} onToggle={() => onToggle(key)} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
