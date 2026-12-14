import { BRAND } from '@oboo/shared';
import { CircleCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { Logo } from '../../components/Logo';

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Logo className="mb-10" />
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">{title}</h1>
          <p className="mt-1 text-sm text-neutral-500">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-brand-700 lg:block">
        <svg
          viewBox="0 0 460 300"
          className="absolute -right-24 -top-18 w-[460px] fill-none stroke-[42]"
          aria-hidden
        >
          <circle cx="150" cy="130" r="98" className="stroke-brand-500" />
          <circle cx="320" cy="130" r="98" className="stroke-brand-300" />
        </svg>
        {/* The top padding keeps the white text clear of the light rings. */}
        <div className="relative flex h-full flex-col justify-center px-16 pb-12 pt-52 text-white">
          <p className="text-3xl font-semibold leading-tight">{BRAND.tagline}</p>
          <ul className="mt-8 space-y-3 text-brand-50">
            {[
              'CRM, sales, inventory, purchase and accounting in one place',
              'Pick your apps with drag and drop - no consultants',
              'Every company isolated, every change audited',
            ].map((line) => (
              <li key={line} className="flex items-start gap-2">
                <CircleCheck className="mt-0.5 size-5 shrink-0 text-brand-200" /> {line}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
