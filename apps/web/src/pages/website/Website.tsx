/** The Website app: the look of the site, its pages, and the switch that puts it online. */
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { SITE_THEME_KEYS, SITE_THEMES, type SiteTheme } from '@oboo/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Band } from '../../components/screens/Band';
import { Failed } from '../../components/screens/RecordPage';
import { useToast } from '../../components/toast';
import { Badge, Button, Card, Field, Input, PageLoader } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useSession } from '../../lib/session';
import './site.css';

export interface PageRow {
  id: string;
  title: string;
  slug: string;
  isHome: boolean;
  published: boolean;
  position: number;
  updatedAt: string;
}
export interface WebsiteView {
  site: { name: string; theme: SiteTheme; published: boolean; updatedAt: string };
  address: string;
  pages: PageRow[];
}

export const siteUrl = (address: string, page?: PageRow | { slug: string; isHome: boolean }) =>
  `/site/${address}${page && !page.isHome ? `/${page.slug}` : ''}`;

/** A page address from a page name: "About us" becomes "about-us". */
export const slugify = (title: string) =>
  title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

export function Website() {
  const { can } = useSession();
  const toast = useToast();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['website'], queryFn: () => api.get<WebsiteView>('/website') });
  const write = can('website.write');

  const save = useMutation({
    mutationFn: (patch: Partial<WebsiteView['site']>) => api.patch<WebsiteView['site']>('/website', patch),
    onSuccess: (site, patch) => {
      qc.setQueryData<WebsiteView>(['website'], (old) => old && { ...old, site });
      if ('published' in patch)
        toast(site.published ? 'Your website is online' : 'Your website is offline now');
      else toast('Saved');
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  if (query.isError && !query.data)
    return <Failed back="/" backText="Home" error={query.error} retry={query.refetch} />;
  if (!query.data) return <PageLoader />;
  const { site, address, pages } = query.data;
  const home = siteUrl(address);

  return (
    <>
      <Band
        app="website"
        title="Website"
        news={
          site.published ? (
            <>
              Your site is online at{' '}
              <a className="font-semibold underline" href={home} target="_blank" rel="noreferrer">
                {window.location.host}
                {home}
              </a>
            </>
          ) : (
            'Your site is ready but offline. Shape it, then put it online.'
          )
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {site.published && (
              <a href={home} target="_blank" rel="noreferrer">
                <Button variant="secondary">
                  <ExternalLink className="size-4" /> View site
                </Button>
              </a>
            )}
            {write && (
              <Button
                variant={site.published ? 'secondary' : 'primary'}
                loading={save.isPending && save.variables && 'published' in save.variables}
                onClick={() => save.mutate({ published: !site.published })}
              >
                {site.published ? 'Take offline' : 'Put online'}
              </Button>
            )}
          </div>
        }
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Card className="p-5 sm:p-6">
          <h2 className="text-lg font-semibold tracking-tight">Look</h2>
          <p className="text-sm text-neutral-600">
            The name on top of every page, and the colours of the site.
          </p>
          <SiteName
            name={site.name}
            disabled={!write}
            saving={save.isPending}
            onSave={(name) => save.mutate({ name })}
          />
          <p className="mt-5 mb-2 text-sm font-medium text-neutral-800">Colours</p>
          <div className="wb-themes" role="group" aria-label="Colours">
            {SITE_THEME_KEYS.map((key) => {
              const t = SITE_THEMES[key];
              return (
                <button
                  key={key}
                  type="button"
                  className="wb-theme"
                  aria-pressed={site.theme === key}
                  disabled={!write}
                  onClick={() => site.theme !== key && save.mutate({ theme: key })}
                >
                  <span className="wb-swatch" aria-hidden>
                    <i style={{ background: t.deep }} />
                    <i style={{ background: t.main }} />
                    <i style={{ background: t.soft }} />
                  </span>
                  {t.name}
                </button>
              );
            })}
          </div>
          {!site.published && (
            <p className="mt-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              Visitors cannot see the site while it is offline. Build the pages, then press Put online.
            </p>
          )}
        </Card>

        <Pages pages={pages} address={address} write={write} sitePublished={site.published} />
      </div>
    </>
  );
}

function SiteName({
  name,
  disabled,
  saving,
  onSave,
}: {
  name: string;
  disabled: boolean;
  saving: boolean;
  onSave: (name: string) => void;
}) {
  const [value, setValue] = useState(name);
  useEffect(() => setValue(name), [name]);
  return (
    <form
      className="mt-4 flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim() && value.trim() !== name) onSave(value.trim());
      }}
    >
      <Field label="Site name" className="flex-1">
        {(id) => (
          <Input
            id={id}
            value={value}
            maxLength={80}
            onChange={(e) => setValue(e.target.value)}
            disabled={disabled}
          />
        )}
      </Field>
      {!disabled && (
        <Button
          type="submit"
          variant="secondary"
          disabled={!value.trim() || value.trim() === name}
          loading={saving}
        >
          Save
        </Button>
      )}
    </form>
  );
}

function Pages({
  pages,
  address,
  write,
  sitePublished,
}: {
  pages: PageRow[];
  address: string;
  write: boolean;
  sitePublished: boolean;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const setPages = (next: PageRow[]) =>
    qc.setQueryData<WebsiteView>(['website'], (old) => old && { ...old, pages: next });

  const order = useMutation({
    mutationFn: (next: PageRow[]) => api.post('/website/pages/order', { ids: next.map((p) => p.id) }),
    onError: (e) => {
      toast(errorMessage(e), 'error');
      qc.invalidateQueries({ queryKey: ['website'] });
    },
  });
  const remove = useMutation({
    mutationFn: (page: PageRow) => api.delete(`/website/pages/${page.id}`),
    onSuccess: (_, page) => {
      toast(`Page "${page.title}" removed`);
      qc.invalidateQueries({ queryKey: ['website'] });
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const from = pages.findIndex((p) => p.id === active.id);
    const to = pages.findIndex((p) => p.id === over?.id);
    if (from < 0 || to < 0 || from === to) return;
    const next = arrayMove(pages, from, to);
    setPages(next);
    order.mutate(next);
  };

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-lg font-semibold tracking-tight">Pages</h2>
      <p className="mb-4 text-sm text-neutral-600">
        {write ? 'Drag to change the order of the menu. Open a page to build it.' : 'The pages of the site.'}
      </p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={pages.map((p) => p.id)} strategy={verticalListSortingStrategy}>
          <ul className="wb-pages">
            {pages.map((page) => (
              <PageItem
                key={page.id}
                page={page}
                address={address}
                write={write}
                live={sitePublished && page.published}
                onRemove={() => {
                  if (window.confirm(`Remove the page "${page.title}"? Its blocks go with it.`))
                    remove.mutate(page);
                }}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      {write && (
        <NewPage taken={pages.map((p) => p.slug)} onMade={(id) => navigate(`/website/pages/${id}`)} />
      )}
    </Card>
  );
}

function PageItem({
  page,
  address,
  write,
  live,
  onRemove,
}: {
  page: PageRow;
  address: string;
  write: boolean;
  live: boolean;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: page.id,
    disabled: !write,
  });
  return (
    <li
      ref={setNodeRef}
      className="wb-page"
      data-dragging={isDragging || undefined}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      {write && (
        <button
          type="button"
          className="wb-grip"
          aria-label={`Move ${page.title}`}
          {...attributes}
          {...listeners}
          aria-roledescription="page"
        >
          <GripVertical className="size-5" />
        </button>
      )}
      <div className="wb-page-name">
        <strong>{page.title}</strong>
        <span>{siteUrl(address, page)}</span>
      </div>
      {page.isHome && <Badge tone="info">Home</Badge>}
      {!page.published && <Badge tone="warning">Hidden</Badge>}
      <div className="flex gap-2">
        {live && (
          <a href={siteUrl(address, page)} target="_blank" rel="noreferrer" aria-label={`View ${page.title}`}>
            <Button variant="ghost" size="sm">
              <ExternalLink className="size-4" />
            </Button>
          </a>
        )}
        {write && !page.isHome && (
          <Button variant="ghost" size="sm" onClick={onRemove} aria-label={`Remove ${page.title}`}>
            <Trash2 className="size-4" />
          </Button>
        )}
        <Link to={`/website/pages/${page.id}`}>
          <Button variant="secondary" size="sm">
            <Pencil className="size-4" /> {write ? 'Build' : 'Open'}
          </Button>
        </Link>
      </div>
    </li>
  );
}

function NewPage({ taken, onMade }: { taken: string[]; onMade: (id: string) => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [own, setOwn] = useState(false);
  const address = own ? slug : slugify(title);
  const make = useMutation({
    mutationFn: () => api.post<PageRow>('/website/pages', { title: title.trim(), slug: address }),
    onSuccess: (page) => {
      qc.invalidateQueries({ queryKey: ['website'] });
      toast(`Page "${page.title}" added. Build it now.`);
      onMade(page.id);
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const clash = taken.includes(address);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim() && address && !clash) make.mutate();
  };
  return (
    <form
      className="mt-5 grid gap-3 rounded-2xl bg-orange-50/70 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      onSubmit={submit}
    >
      <Field label="New page name">
        {(id) => (
          <Input
            id={id}
            value={title}
            maxLength={60}
            placeholder="Our services"
            onChange={(e) => setTitle(e.target.value)}
          />
        )}
      </Field>
      <Field label="Address" error={clash ? 'Another page has this address' : undefined}>
        {(id) => (
          <Input
            id={id}
            value={address}
            maxLength={40}
            placeholder="our-services"
            onChange={(e) => {
              setOwn(true);
              setSlug(slugify(e.target.value));
            }}
          />
        )}
      </Field>
      <Button type="submit" disabled={!title.trim() || !address || clash} loading={make.isPending}>
        <Plus className="size-4" /> Add page
      </Button>
    </form>
  );
}
