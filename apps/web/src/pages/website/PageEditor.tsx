/**
 * The page builder: drag blocks from the shelf onto the page, drag them into order, click one to change its
 * words. The canvas is the real site, in the site's colours, at computer or phone width.
 */
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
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
import {
  BLOCK_INFO,
  BLOCK_TYPES,
  HERO_ART,
  MAX_BLOCKS,
  newBlock,
  sitePageSchema,
  type SiteBlock,
  type SiteBlockType,
} from '@oboo/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  ExternalLink,
  GripVertical,
  Image,
  LayoutTemplate,
  Mail,
  Monitor,
  Package,
  Plus,
  Quote,
  Smartphone,
  Sparkles,
  Trash2,
  Type,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { BackLink, Failed } from '../../components/screens/RecordPage';
import { useToast } from '../../components/toast';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Field,
  Input,
  PageLoader,
  Select,
  Textarea,
} from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useSession } from '../../lib/session';
import { SiteBlockView, SiteFrame, type SiteProduct } from './SiteView';
import { siteUrl, slugify, type WebsiteView } from './Website';
import './site.css';

interface PageDoc {
  id: string;
  title: string;
  slug: string;
  isHome: boolean;
  published: boolean;
  blocks: SiteBlock[];
  updatedAt: string;
}
type Draft = Pick<PageDoc, 'title' | 'slug' | 'published' | 'blocks'>;

const SHELF = 'shelf:';
const PAGE = 'page';

const ICONS: Record<SiteBlockType, LucideIcon> = {
  hero: LayoutTemplate,
  text: Type,
  features: Sparkles,
  products: Package,
  image: Image,
  quote: Quote,
  contact: Mail,
};
const CHIP: Record<SiteBlockType, string> = {
  hero: '#ffe2d0',
  text: '#dceafa',
  features: '#fff0c4',
  products: '#d2eee9',
  image: '#fbe0ea',
  quote: '#e4eff9',
  contact: '#d6f0e1',
};

const ART_NAMES: Record<(typeof HERO_ART)[number], string> = {
  shop: 'Shop',
  factory: 'Factory',
  kitchen: 'Kitchen',
  office: 'Office',
  none: 'No picture',
};

const freshId = () => Math.random().toString(36).slice(2, 10);

export function PageEditor() {
  const { id = '' } = useParams();
  const { can, has, currency } = useSession();
  const write = can('website.write');
  const toast = useToast();
  const qc = useQueryClient();

  const site = useQuery({ queryKey: ['website'], queryFn: () => api.get<WebsiteView>('/website') });
  const page = useQuery({
    queryKey: ['website', 'page', id],
    queryFn: () => api.get<PageDoc>(`/website/pages/${id}`),
  });
  const products = useQuery({
    queryKey: ['products', 'for-site'],
    queryFn: () =>
      api.get<{ items: { id: string; name: string; salePrice: string; uom: string | null }[] }>(
        '/products?limit=12',
      ),
    enabled: has('products'),
  });

  const [draft, setDraft] = useState<Draft | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [device, setDevice] = useState<'computer' | 'phone'>('computer');
  const [lifted, setLifted] = useState<string | null>(null);

  useEffect(() => {
    if (page.data && !draft)
      setDraft({
        title: page.data.title,
        slug: page.data.slug,
        published: page.data.published,
        blocks: page.data.blocks,
      });
  }, [page.data, draft]);

  const dirty = useMemo(() => {
    if (!draft || !page.data) return false;
    const saved = page.data;
    return (
      draft.title !== saved.title ||
      draft.slug !== saved.slug ||
      draft.published !== saved.published ||
      JSON.stringify(draft.blocks) !== JSON.stringify(saved.blocks)
    );
  }, [draft, page.data]);

  // Closing the tab with changes not saved asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = useMutation({
    mutationFn: (body: Draft) => api.patch<PageDoc>(`/website/pages/${id}`, body),
    onSuccess: (saved) => {
      qc.setQueryData(['website', 'page', id], saved);
      // The database may store the words of a block in another order, so the draft starts again from what it kept.
      setDraft({ title: saved.title, slug: saved.slug, published: saved.published, blocks: saved.blocks });
      qc.invalidateQueries({ queryKey: ['website'], exact: true });
      toast('Page saved');
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  if ((page.isError && !page.data) || (site.isError && !site.data))
    return (
      <Failed
        back="/website"
        backText="Website"
        error={page.error ?? site.error}
        retry={() => {
          page.refetch();
          site.refetch();
        }}
      />
    );
  if (!page.data || !site.data || !draft) return <PageLoader />;

  const { blocks } = draft;
  const setBlocks = (next: SiteBlock[]) => setDraft({ ...draft, blocks: next });
  const full = blocks.length >= MAX_BLOCKS;
  const hasForm = blocks.some((b) => b.type === 'contact');
  const canAdd = (type: SiteBlockType) => write && !full && !(type === 'contact' && hasForm);

  const add = (type: SiteBlockType, at = blocks.length) => {
    if (!canAdd(type)) {
      toast(full ? `${MAX_BLOCKS} blocks at most on one page` : 'One contact form per page', 'error');
      return;
    }
    const block = newBlock(type, freshId());
    const next = [...blocks];
    next.splice(at, 0, block);
    setBlocks(next);
    setSelected(block.id);
  };
  const update = (blockId: string, patch: Partial<SiteBlock>) =>
    setBlocks(blocks.map((b) => (b.id === blockId ? ({ ...b, ...patch } as SiteBlock) : b)));
  const move = (i: number, by: number) => setBlocks(arrayMove(blocks, i, i + by));
  const copy = (i: number) => {
    const b = blocks[i];
    if (!canAdd(b.type)) return add(b.type);
    const twin = { ...structuredClone(b), id: freshId() };
    const next = [...blocks];
    next.splice(i + 1, 0, twin);
    setBlocks(next);
    setSelected(twin.id);
  };
  const remove = (blockId: string) => {
    setBlocks(blocks.filter((b) => b.id !== blockId));
    if (selected === blockId) setSelected(null);
  };

  // A block from the shelf lands where it is dropped. A block on the page moves within it.
  const collide: CollisionDetection = (args) =>
    String(args.active.id).startsWith(SHELF) ? pointerWithin(args) : closestCenter(args);
  const onDragEnd = (e: DragEndEvent) => {
    setLifted(null);
    const active = String(e.active.id);
    if (active.startsWith(SHELF)) {
      if (!e.over) return;
      const at = blocks.findIndex((b) => b.id === e.over!.id);
      return add(active.slice(SHELF.length) as SiteBlockType, at < 0 ? blocks.length : at);
    }
    const from = blocks.findIndex((b) => b.id === active);
    const to = blocks.findIndex((b) => b.id === e.over?.id);
    if (from >= 0 && to >= 0 && from !== to) setBlocks(arrayMove(blocks, from, to));
  };

  const trySave = () => {
    const checked = sitePageSchema.safeParse(draft);
    if (!checked.success) {
      const issue = checked.error.issues[0];
      const at = issue.path[0] === 'blocks' && typeof issue.path[1] === 'number' ? issue.path[1] : null;
      if (at !== null && blocks[at]) setSelected(blocks[at].id);
      toast(at !== null ? `${BLOCK_INFO[blocks[at].type].name}: ${issue.message}` : issue.message, 'error');
      return;
    }
    save.mutate(checked.data);
  };

  const { address, site: look, pages } = site.data;
  const menu = pages.map((p) => (p.id === id ? { ...p, title: draft.title || p.title } : p));
  const chosen = blocks.find((b) => b.id === selected) ?? null;
  const items: SiteProduct[] = (products.data?.items ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    price: p.salePrice,
    uom: p.uom,
  }));

  return (
    <>
      <BackLink to="/website">Website</BackLink>
      <Card className="mb-4 p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <Field label="Page name">
            {(fid) => (
              <Input
                id={fid}
                value={draft.title}
                maxLength={60}
                disabled={!write}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            )}
          </Field>
          <Field
            label="Address"
            hint={
              page.data.isHome
                ? 'The home page opens at the site address'
                : `${siteUrl(address)}/${draft.slug}`
            }
          >
            {(fid) => (
              <Input
                id={fid}
                value={draft.slug}
                maxLength={40}
                disabled={!write || page.data.isHome}
                onChange={(e) => setDraft({ ...draft, slug: slugify(e.target.value) })}
              />
            )}
          </Field>
          <div className="wb-save-bar">
            {page.data.isHome ? (
              <Badge tone="info">Home page</Badge>
            ) : (
              <Checkbox
                label="Show on the site"
                checked={draft.published}
                onChange={(published) => write && setDraft({ ...draft, published })}
              />
            )}
            {write && (
              <Button onClick={trySave} disabled={!dirty} loading={save.isPending}>
                {dirty ? 'Save page' : 'Saved'}
              </Button>
            )}
          </div>
        </div>
      </Card>

      <DndContext
        sensors={sensors}
        collisionDetection={collide}
        onDragStart={(e) => setLifted(String(e.active.id))}
        onDragCancel={() => setLifted(null)}
        onDragEnd={onDragEnd}
      >
        <div className="wb-editor">
          <Card className="wb-shelf p-4">
            <h2>Blocks</h2>
            <p className="wb-hint mb-3">
              {write
                ? 'Drag a block onto the page, or tap it to add it at the end.'
                : 'You can look, not change.'}
            </p>
            <div className="wb-shelf-list">
              {BLOCK_TYPES.map((type) => (
                <ShelfChip key={type} type={type} disabled={!canAdd(type)} onAdd={() => add(type)} />
              ))}
            </div>
          </Card>

          <div className="wb-stage">
            <div className="wb-stage-bar">
              <p className="wb-hint">
                {blocks.length} of {MAX_BLOCKS} blocks · {dirty ? 'Changes not saved yet' : 'All saved'}
              </p>
              <div className="flex items-center gap-2">
                <div className="wb-devices" role="group" aria-label="Show as">
                  <button
                    type="button"
                    aria-pressed={device === 'computer'}
                    onClick={() => setDevice('computer')}
                  >
                    <Monitor className="size-4" /> Computer
                  </button>
                  <button type="button" aria-pressed={device === 'phone'} onClick={() => setDevice('phone')}>
                    <Smartphone className="size-4" /> Phone
                  </button>
                </div>
                {look.published && page.data.published && (
                  <a href={siteUrl(address, page.data)} target="_blank" rel="noreferrer">
                    <Button variant="secondary" size="sm">
                      <ExternalLink className="size-4" /> Live page
                    </Button>
                  </a>
                )}
              </div>
            </div>
            <div className="wb-canvas" data-device={device}>
              <div className="wb-browser" aria-hidden>
                <i />
                <i />
                <i />
                <span>
                  {window.location.host}
                  {siteUrl(address, page.data)}
                </span>
              </div>
              <SiteFrame site={look} address={address} menu={menu} current={draft.slug} editing>
                <Canvas
                  blocks={blocks}
                  selected={selected}
                  write={write}
                  onSelect={setSelected}
                  onMove={move}
                  onCopy={copy}
                  onRemove={remove}
                  render={(b) => (
                    <SiteBlockView
                      block={b}
                      address={address}
                      currency={currency}
                      products={items}
                      page={draft.slug}
                      editing
                    />
                  )}
                />
              </SiteFrame>
            </div>
          </div>

          <Card className={chosen ? 'wb-inspect wb-open p-4' : 'wb-inspect p-4'}>
            {chosen ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2>{BLOCK_INFO[chosen.type].name}</h2>
                    <p className="wb-hint">{BLOCK_INFO[chosen.type].about}</p>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setSelected(null)} aria-label="Close">
                    <X className="size-4" />
                  </Button>
                </div>
                <fieldset disabled={!write} className="wb-fields">
                  <BlockFields block={chosen} onChange={(patch) => update(chosen.id, patch)} pages={pages} />
                </fieldset>
              </>
            ) : (
              <>
                <h2>Change a block</h2>
                <p className="wb-hint">Click a block on the page to change its words, picture or button.</p>
              </>
            )}
          </Card>
        </div>
        <DragOverlay>
          {lifted?.startsWith(SHELF) && (
            <ChipFace type={lifted.slice(SHELF.length) as SiteBlockType} lifted />
          )}
        </DragOverlay>
      </DndContext>
    </>
  );
}

function ChipFace({ type, lifted }: { type: SiteBlockType; lifted?: boolean }) {
  const Icon = ICONS[type];
  return (
    <span className={lifted ? 'wb-chip wb-lifted' : undefined} style={{ ['--chip' as string]: CHIP[type] }}>
      <Icon aria-hidden />
      <span>
        <strong>{BLOCK_INFO[type].name}</strong>
        <span>{BLOCK_INFO[type].about}</span>
      </span>
    </span>
  );
}

function ShelfChip({ type, disabled, onAdd }: { type: SiteBlockType; disabled: boolean; onAdd: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: SHELF + type, disabled });
  const Icon = ICONS[type];
  return (
    <button
      ref={setNodeRef}
      type="button"
      className="wb-chip"
      style={{ ['--chip' as string]: CHIP[type], opacity: isDragging ? 0.4 : disabled ? 0.5 : 1 }}
      {...attributes}
      {...listeners}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onAdd();
        }
      }}
      onClick={onAdd}
      aria-label={`Add ${BLOCK_INFO[type].name}`}
      aria-disabled={disabled || undefined}
      aria-roledescription="block"
    >
      <Icon aria-hidden />
      <span>
        <strong>{BLOCK_INFO[type].name}</strong>
        <span>{BLOCK_INFO[type].about}</span>
      </span>
    </button>
  );
}

function Canvas({
  blocks,
  selected,
  write,
  onSelect,
  onMove,
  onCopy,
  onRemove,
  render,
}: {
  blocks: SiteBlock[];
  selected: string | null;
  write: boolean;
  onSelect: (id: string) => void;
  onMove: (i: number, by: number) => void;
  onCopy: (i: number) => void;
  onRemove: (id: string) => void;
  render: (b: SiteBlock) => ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: PAGE });
  return (
    <SortableContext items={blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
      <div ref={setNodeRef} className="wb-blocks" data-over={isOver || undefined}>
        {blocks.map((b, i) => (
          <CanvasBlock
            key={b.id}
            block={b}
            selected={selected === b.id}
            write={write}
            first={i === 0}
            last={i === blocks.length - 1}
            onSelect={() => onSelect(b.id)}
            onShift={(by) => onMove(i, by)}
            onCopy={() => onCopy(i)}
            onRemove={() => onRemove(b.id)}
          >
            {render(b)}
          </CanvasBlock>
        ))}
        {!blocks.length && (
          <div className="wb-drop-here">
            <span>
              <Plus className="mx-auto mb-1 size-6" aria-hidden />
              Drag blocks here to build the page
            </span>
          </div>
        )}
      </div>
    </SortableContext>
  );
}

function CanvasBlock({
  block,
  selected,
  write,
  first,
  last,
  onSelect,
  onShift,
  onCopy,
  onRemove,
  children,
}: {
  block: SiteBlock;
  selected: boolean;
  write: boolean;
  first: boolean;
  last: boolean;
  onSelect: () => void;
  onShift: (by: number) => void;
  onCopy: () => void;
  onRemove: () => void;
  children: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
    disabled: !write,
  });
  const name = BLOCK_INFO[block.type].name;
  return (
    <div
      ref={setNodeRef}
      className="wb-block"
      data-selected={selected || undefined}
      data-dragging={isDragging || undefined}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      onClick={onSelect}
    >
      <span className="wb-tag">{name}</span>
      <div className="wb-tools" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onSelect} aria-label={`Change ${name}`} className="sr-only">
          Change
        </button>
        {write && (
          <>
            <button
              type="button"
              className="wb-grip"
              aria-label={`Drag ${name}`}
              {...attributes}
              {...listeners}
              aria-roledescription="block"
            >
              <GripVertical className="size-4" />
            </button>
            <button type="button" onClick={() => onShift(-1)} disabled={first} aria-label={`Move ${name} up`}>
              <ArrowUp className="size-4" />
            </button>
            <button type="button" onClick={() => onShift(1)} disabled={last} aria-label={`Move ${name} down`}>
              <ArrowDown className="size-4" />
            </button>
            <button type="button" onClick={onCopy} aria-label={`Copy ${name}`}>
              <Copy className="size-4" />
            </button>
            <button type="button" onClick={onRemove} aria-label={`Remove ${name}`}>
              <Trash2 className="size-4" />
            </button>
          </>
        )}
      </div>
      {children}
    </div>
  );
}

function LinkField({
  value,
  onChange,
  pages,
}: {
  value: string;
  onChange: (v: string) => void;
  pages: WebsiteView['pages'];
}) {
  const known = ['', '#contact', ...pages.map((p) => p.slug)];
  const own = !known.includes(value);
  const [typing, setTyping] = useState(own);
  return (
    <Field label="Button goes to" hint={typing ? 'A full https:// address, mailto: or tel:' : undefined}>
      {(id) => (
        <div className="grid gap-2">
          <Select
            id={id}
            value={typing ? 'own' : value}
            onChange={(e) => {
              if (e.target.value === 'own') return setTyping(true);
              setTyping(false);
              onChange(e.target.value);
            }}
          >
            <option value="">Nowhere</option>
            <option value="#contact">The contact form on this page</option>
            {pages.map((p) => (
              <option key={p.id} value={p.slug}>
                Page: {p.title}
              </option>
            ))}
            <option value="own">Another address…</option>
          </Select>
          {typing && (
            <Input
              value={value}
              maxLength={300}
              placeholder="https://wa.me/923001234567"
              onChange={(e) => onChange(e.target.value.trim())}
            />
          )}
        </div>
      )}
    </Field>
  );
}

function BlockFields({
  block,
  onChange,
  pages,
}: {
  block: SiteBlock;
  onChange: (patch: Partial<SiteBlock>) => void;
  pages: WebsiteView['pages'];
}) {
  const text = (label: string, key: string, max: number, long = false) => (
    <Field label={label}>
      {(id) =>
        long ? (
          <Textarea
            id={id}
            value={(block as unknown as Record<string, string>)[key]}
            maxLength={max}
            rows={5}
            onChange={(e) => onChange({ [key]: e.target.value } as Partial<SiteBlock>)}
          />
        ) : (
          <Input
            id={id}
            value={(block as unknown as Record<string, string>)[key]}
            maxLength={max}
            onChange={(e) => onChange({ [key]: e.target.value } as Partial<SiteBlock>)}
          />
        )
      }
    </Field>
  );
  switch (block.type) {
    case 'hero':
      return (
        <>
          {text('Title', 'title', 120)}
          {text('Line under the title', 'text', 400, true)}
          {text('Button words', 'button', 40)}
          <LinkField value={block.link} pages={pages} onChange={(link) => onChange({ link })} />
          <Field label="Picture">
            {(id) => (
              <Select
                id={id}
                value={block.art}
                onChange={(e) => onChange({ art: e.target.value as typeof block.art })}
              >
                {HERO_ART.map((a) => (
                  <option key={a} value={a}>
                    {ART_NAMES[a]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </>
      );
    case 'text':
      return (
        <>
          {text('Heading', 'heading', 120)}
          {text('Text', 'body', 3000, true)}
          <p className="wb-hint">An empty line starts a new paragraph.</p>
        </>
      );
    case 'features':
      return (
        <>
          {text('Heading', 'heading', 120)}
          {block.items.map((item, i) => (
            <div key={i} className="wb-item">
              <div className="flex items-center justify-between">
                <strong className="text-sm">Point {i + 1}</strong>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={block.items.length <= 1}
                  aria-label={`Remove point ${i + 1}`}
                  onClick={() => onChange({ items: block.items.filter((_, j) => j !== i) })}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
              <Input
                aria-label={`Point ${i + 1} title`}
                value={item.title}
                maxLength={60}
                onChange={(e) =>
                  onChange({
                    items: block.items.map((it, j) => (j === i ? { ...it, title: e.target.value } : it)),
                  })
                }
              />
              <Textarea
                aria-label={`Point ${i + 1} text`}
                value={item.text}
                maxLength={240}
                rows={2}
                onChange={(e) =>
                  onChange({
                    items: block.items.map((it, j) => (j === i ? { ...it, text: e.target.value } : it)),
                  })
                }
              />
            </div>
          ))}
          {block.items.length < 6 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onChange({ items: [...block.items, { title: 'Another reason', text: '' }] })}
            >
              <Plus className="size-4" /> Add a point
            </Button>
          )}
        </>
      );
    case 'products':
      return (
        <>
          {text('Heading', 'heading', 120)}
          <Field label="How many products" hint="The first ones by name, with their sale price.">
            {(id) => (
              <Select
                id={id}
                value={block.count}
                onChange={(e) => onChange({ count: Number(e.target.value) })}
              >
                {[3, 4, 6, 8, 9, 12].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </>
      );
    case 'image':
      return (
        <>
          <Field
            label="Picture address"
            hint="Paste the address of a photo on the web. It starts with https://"
          >
            {(id) => (
              <Input
                id={id}
                value={block.url}
                maxLength={500}
                onChange={(e) => onChange({ url: e.target.value.trim() })}
              />
            )}
          </Field>
          {text('What the picture shows (for people who cannot see it)', 'alt', 160)}
          {text('Caption', 'caption', 200)}
        </>
      );
    case 'quote':
      return (
        <>
          {text('What they said', 'quote', 400, true)}
          {text('Who said it', 'author', 80)}
        </>
      );
    case 'contact':
      return (
        <>
          {text('Heading', 'heading', 120)}
          {text('Line above the form', 'text', 400, true)}
          {text('Button words', 'button', 40)}
          <p className="wb-hint">
            Visitors write their name, email, phone and message. Each message becomes a new deal in your CRM,
            or a contact when you have no CRM.
          </p>
        </>
      );
  }
}
