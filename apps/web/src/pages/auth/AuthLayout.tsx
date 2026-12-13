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
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-brand-600 via-brand-700 to-brand-900 lg:block">
        <div className="absolute -right-24 -top-24 size-96 rounded-full border-[40px] border-white/10" />
        <div className="absolute -bottom-32 left-10 size-[28rem] rounded-full border-[48px] border-brand-300/20" />
        <div className="relative flex h-full flex-col justify-center px-16 text-white">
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
