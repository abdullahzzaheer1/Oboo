import { INDUSTRIES, MODULE_MAP } from '@oboo/shared';
import type { CSSProperties } from 'react';
import { AppIcon } from '../../components/AppIcon';

/** The same starting sets that the sign-up page offers. */
export function BusinessPicker({
  chosen,
  onChoose,
}: {
  chosen: string;
  onChoose: (industry: string) => void;
}) {
  const apps = INDUSTRIES.find(({ key }) => key === chosen)?.modules ?? [];
  return (
    <>
      <div className="lp-chips" role="group" aria-label="Type of business">
        {INDUSTRIES.map(({ key, name }) => (
          <button key={key} type="button" aria-pressed={key === chosen} onClick={() => onChoose(key)}>
            {name}
          </button>
        ))}
      </div>
      <div className="lp-set" aria-live="polite">
        {/* A new key for each business, so the icons pop in again. */}
        <ul key={chosen}>
          {apps.map((key, i) => (
            <li key={key} style={{ '--i': i } as CSSProperties}>
              <AppIcon moduleKey={key} size="lg" />
              {MODULE_MAP[key].name}
              {MODULE_MAP[key].status === 'planned' && <em>Coming</em>}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
