/** A company website as visitors see it, at /site/<company address>/<page>. No sign-in needed. */
import type { SiteBlock } from '@oboo/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { PageLoader } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { SitePage, type MenuItem, type SiteLook, type SiteProduct } from './SiteView';

interface PublicPage {
  site: SiteLook;
  currency: string;
  menu: MenuItem[];
  page: { title: string; slug: string; blocks: SiteBlock[] };
  products: SiteProduct[];
}

export function PublicSite() {
  const { address = '', page } = useParams();
  const query = useQuery({
    queryKey: ['public-site', address, page ?? ''],
    queryFn: () =>
      api.get<PublicPage>(
        `/public/sites/${encodeURIComponent(address)}${page ? `?page=${encodeURIComponent(page)}` : ''}`,
      ),
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
  });
  const data = query.data;
  useEffect(() => {
    if (data)
      document.title = data.page.slug === 'home' ? data.site.name : `${data.page.title} · ${data.site.name}`;
  }, [data]);

  if (query.isError)
    return (
      <div className="ws-closed">
        <div>
          <h1>
            {query.error instanceof ApiError && query.error.status === 404
              ? 'This page is not open'
              : 'Something went wrong'}
          </h1>
          <p className="mt-2 text-neutral-700">
            {query.error instanceof ApiError && query.error.status === 404
              ? 'The website may be offline right now, or the address has a typo.'
              : 'Please try again in a moment.'}
          </p>
          {page && (
            <Link
              className="mt-4 inline-block font-semibold text-brand-700 underline"
              to={`/site/${address}`}
            >
              Go to the home page
            </Link>
          )}
        </div>
      </div>
    );
  if (!data) return <PageLoader />;
  return (
    <div className="ws-public">
      <SitePage
        site={data.site}
        address={address}
        menu={data.menu}
        current={data.page.slug}
        currency={data.currency}
        products={data.products}
        blocks={data.page.blocks}
      />
    </div>
  );
}
