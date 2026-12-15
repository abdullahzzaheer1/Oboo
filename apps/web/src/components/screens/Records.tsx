import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';

/** `on` is the place of a cell on a phone, where each row turns into a small card. */
export interface Col<T> {
  key: string;
  head: ReactNode;
  cell: (row: T) => ReactNode;
  right?: boolean;
  on?: 'title' | 'side' | 'end' | 'hide';
}

/** A table on a computer, cards on a phone. The title is a real link, and the whole row opens it too. */
export function Records<T extends { id: string }>({
  rows,
  cols,
  to,
}: {
  rows: T[];
  cols: Col<T>[];
  to: (row: T) => string;
}) {
  const navigate = useNavigate();
  return (
    <div className="sc-records">
      <table>
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c.key} scope="col" data-right={c.right ? '' : undefined}>
                {c.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              onClick={(e) => {
                // Buttons and links in the row do their own work, and selecting text opens nothing.
                if ((e.target as Element).closest('a, button') || getSelection()?.toString()) return;
                navigate(to(row));
              }}
            >
              {cols.map((c) => (
                <td key={c.key} data-right={c.right ? '' : undefined} data-on={c.on}>
                  {c.on === 'title' ? <Link to={to(row)}>{c.cell(row)}</Link> : c.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The two lines of a title cell. */
export const RowTitle = ({ children, small }: { children: ReactNode; small?: ReactNode }) => (
  <>
    <b className="font-medium text-neutral-900">{children}</b>
    {small && <span className="block text-sm text-neutral-600">{small}</span>}
  </>
);

/** Lists only show the newest records. This says so when there are more. */
export function MoreToFind({ shown, total, filtered }: { shown: number; total: number; filtered: boolean }) {
  if (filtered || shown >= total) return null;
  return (
    <p className="mt-4 text-center text-sm text-neutral-600">
      These are {shown} of {total}. Use the search to find the others.
    </p>
  );
}
