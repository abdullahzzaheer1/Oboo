import { CalendarCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { plural } from '../../lib/format';
import { useOutsideClose } from '../../lib/hooks';
import { pathOf, useMyFollowUps } from '../../lib/records';
import { Due, KindSign } from './follow';

/** In the top bar of every page: what I still have to do, late ones first. */
export function MyFollowUps() {
  const [open, setOpen] = useState(false);
  const box = useOutsideClose(open, () => setOpen(false));
  const { data } = useMyFollowUps();
  const now = data?.now ?? 0;
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`My follow-ups, ${now} to do now`}
        className="relative flex h-11 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
      >
        <CalendarCheck className="size-5" aria-hidden />
        <span className="hidden md:inline">Follow-ups</span>
        {now > 0 && (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-700 px-1.5 text-xs font-semibold text-white">
            {now > 99 ? '99+' : now}
          </span>
        )}
      </button>
      {open && (
        <div className="sc-mine">
          <p className="px-2 pb-2 pt-1 font-semibold">
            {now ? `${plural(now, 'follow-up')} to do now` : 'Nothing to do now'}
          </p>
          {data?.items.length ? (
            <ul>
              {data.items.map((f) => (
                <li key={f.id}>
                  <Link to={pathOf(f.entity, f.entityId)} onClick={() => setOpen(false)}>
                    <KindSign kind={f.kind} />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-sm font-medium leading-snug text-neutral-900">
                        {f.text}
                      </span>
                      <span className="block truncate text-sm text-neutral-600">{f.title}</span>
                    </span>
                    <Due follow={f} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-2 pb-2 text-sm leading-relaxed text-neutral-600">
              Open a deal, an order or a customer and choose “Plan a follow-up”. It shows up here on the day.
            </p>
          )}
          {data && data.total > data.items.length && (
            <p className="px-2 pt-2 text-sm text-neutral-600">
              And {data.total - data.items.length} more, due later.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
